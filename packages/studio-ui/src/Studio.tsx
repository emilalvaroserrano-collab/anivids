import {useEffect} from 'preact/hooks';
import {DopeSheet} from './components/DopeSheet';
import {Hierarchy} from './components/Hierarchy';
import {ToolRail} from './components/ToolRail';
import {ToolsPanel} from './components/ToolsPanel';
import {TopBar} from './components/TopBar';
import {Viewport} from './components/Viewport';
import {useStudio} from './state';

export function Studio() {
  const studio = useStudio();
  useShortcuts();

  return (
    <div
      class={`studio ${studio.dopeSheetOpen.value ? '' : 'dope-sheet-closed'}`}
    >
      <TopBar />
      <ToolRail />
      <Hierarchy />
      <div class="stage-row">
        <Viewport />
        <ToolsPanel />
      </div>
      {studio.dopeSheetOpen.value ? (
        <DopeSheet />
      ) : (
        <button
          type="button"
          class="dope-reopen"
          onClick={() => (studio.dopeSheetOpen.value = true)}
        >
          Show dope sheet
        </button>
      )}
    </div>
  );
}

function useShortcuts() {
  const studio = useStudio();
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, select, textarea')) return;
      const {player} = studio;
      switch (event.key) {
        case ' ':
          event.preventDefault();
          player.togglePlayback();
          break;
        case 'ArrowLeft':
          player.requestPreviousFrame();
          break;
        case 'ArrowRight':
          player.requestNextFrame();
          break;
        case 'k':
        case 'K':
          insertPoseKey(studio);
          break;
        case 'Delete':
        case 'Backspace':
          deleteSelectedKey(studio);
          break;
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [studio]);
}

/** Add a pose key for the first cast member at the playhead. */
export function insertPoseKey(studio: ReturnType<typeof useStudio>) {
  const timeline = studio.timeline.value;
  if (!timeline) return;
  const time = studio.time.value;
  const scene =
    timeline.scenes.find(s => time >= s.start && time < s.end) ??
    timeline.scenes.at(-1);
  if (!scene) return;
  const who = timeline.cast[0]?.id ?? 'host';
  studio.editActions(actions => [
    ...actions.filter(a => !(a.who === who && Math.abs(a.time - time) < 1e-3)),
    {time, scene: scene.id, who, pose: studio.pose.value},
  ]);
}

export function deleteSelectedKey(studio: ReturnType<typeof useStudio>) {
  const index = studio.selectedAction.value;
  const timeline = studio.timeline.value;
  if (index === null || !timeline) return;
  const target = timeline.actions[index];
  studio.selectedAction.value = null;
  studio.editActions(actions => actions.filter(a => a !== target));
}
