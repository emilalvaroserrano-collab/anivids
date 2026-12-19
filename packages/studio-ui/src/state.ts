import type {Player, Project, Renderer} from '@motion-canvas/core';
import {computed, effect, signal} from '@preact/signals';
import {createContext} from 'preact';
import {useContext} from 'preact/hooks';
import type {PoseName} from './rig/poses';
import {CaptionStyle, Timeline, TimelineAction, paginate} from './timeline';

export type Workspace =
  | 'workspace'
  | 'script'
  | 'rigging'
  | 'animation'
  | 'audio'
  | 'render';

export type ToolSection =
  | 'rig'
  | 'curves'
  | 'face'
  | 'captions'
  | 'audio'
  | 'output';

export type Easing = 'easeInOut' | 'linear' | 'step';

/** Editor controls that reach the scene as project variables. */
export interface SceneControls {
  captionStyle: CaptionStyle;
  captionMaxWords: number;
  blendTime: number;
  easing: Easing;
  mirror: boolean;
  exprOverride: string;
  lipSync: boolean;
}

export type Selection =
  | {kind: 'episode'}
  | {kind: 'cast'; id: string}
  | {kind: 'scene'; id: string}
  | {kind: 'narration'}
  | {kind: 'music'};

export function createStudioState(
  project: Project,
  player: Player,
  renderer: Renderer,
) {
  const original =
    (project.variables?.timeline as Timeline | undefined) ?? null;

  const timeline = signal<Timeline | null>(original);
  const controls = signal<SceneControls>({
    captionStyle: original?.captions.style ?? 'karaoke-pop',
    captionMaxWords: original?.captions.maxWords ?? 3,
    blendTime: 0.35,
    easing: 'easeInOut',
    mirror: false,
    exprOverride: '',
    lipSync: true,
  });

  const frame = signal(0);
  const durationFrames = signal(0);
  const paused = signal(true);
  const loop = signal(true);
  const fps = signal(player.status.fps);

  const workspace = signal<Workspace>('workspace');
  const section = signal<ToolSection>('rig');
  const selection = signal<Selection>({kind: 'episode'});
  const selectedAction = signal<number | null>(null);
  const pose = signal<PoseName>('point');
  const safeZone = signal(true);
  const grid = signal(false);
  const dopeSheetOpen = signal(true);
  const pxPerSecond = signal(96);

  const rendering = signal(false);
  const renderProgress = signal(0);
  const renderMessage = signal<string | null>(null);

  const time = computed(() => frame.value / fps.value);
  const duration = computed(() =>
    timeline.value ? timeline.value.duration : durationFrames.value / fps.value,
  );
  const pages = computed(() =>
    timeline.value
      ? paginate(timeline.value.words, controls.value.captionMaxWords)
      : [],
  );
  /** Actions changed in the editor and not yet written to episode.yaml. */
  const unsavedEdits = signal(0);

  player.onFrameChanged.subscribe(value => (frame.value = value));
  player.onDurationChanged.subscribe(value => (durationFrames.value = value));
  player.onStateChanged.subscribe(state => {
    paused.value = state.paused;
    loop.value = state.loop;
  });
  renderer.onStateChanged.subscribe(state => {
    rendering.value = state !== 0;
  });
  renderer.estimator.onCompletionChanged.subscribe(
    value => (renderProgress.value = value),
  );

  // Push controls and edited timelines into the scene, then re-run it from
  // the start up to the current frame so timing changes take effect.
  let first = true;
  effect(() => {
    const variables = {
      ...project.variables,
      ...controls.value,
      timeline: timeline.value,
    };
    if (first) {
      first = false;
      player.setVariables(variables);
      return;
    }
    player.setVariables(variables);
    player.requestSeek(player.playback.frame);
  });

  const seekSeconds = (seconds: number) => {
    const clamped = Math.min(Math.max(seconds, 0), duration.value);
    player.requestSeek(Math.round(clamped * fps.value));
  };

  const editActions = (
    change: (actions: TimelineAction[]) => TimelineAction[],
  ) => {
    if (!timeline.value) return;
    const actions = change([...timeline.value.actions]).sort(
      (a, b) => a.time - b.time,
    );
    timeline.value = {...timeline.value, actions};
    unsavedEdits.value++;
  };

  return {
    project,
    player,
    renderer,
    original,
    timeline,
    controls,
    frame,
    fps,
    time,
    duration,
    durationFrames,
    paused,
    loop,
    workspace,
    section,
    selection,
    selectedAction,
    pose,
    safeZone,
    grid,
    dopeSheetOpen,
    pxPerSecond,
    rendering,
    renderProgress,
    renderMessage,
    pages,
    unsavedEdits,
    seekSeconds,
    editActions,
    setControl<TKey extends keyof SceneControls>(
      key: TKey,
      value: SceneControls[TKey],
    ) {
      controls.value = {...controls.value, [key]: value};
    },
  };
}

export type StudioState = ReturnType<typeof createStudioState>;

export const StudioContext = createContext<StudioState | null>(null);

export function useStudio(): StudioState {
  const state = useContext(StudioContext);
  if (!state) throw new Error('useStudio() needs a StudioContext provider.');
  return state;
}
