import {
  ChevronDown,
  ChevronRight,
  Download,
  Maximize2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-preact';
import type {ComponentChildren, JSX} from 'preact';
import {useEffect, useLayoutEffect, useRef, useState} from 'preact/hooks';
import {HAND_HEIGHT_RANGE, sampleHandHeight} from '../curves';
import {useStudio, type StudioState} from '../state';
import {
  Timeline,
  TimelineAction,
  formatTime,
  rulerTicks,
  toSrt,
} from '../timeline';
import {IconButton} from './controls';

const PAD = 14;
const ROW = 34;
const LABEL_WIDTH = 232;
const MIN_PPS = 20;
const MAX_PPS = 600;

const COLORS = {
  grey: '#9aa3b5',
  orange: '#f5a524',
  green: '#22c55e',
  purple: '#8b7bff',
  blue: '#38bdf8',
  pink: '#f472b6',
};

interface RowSpec {
  id: string;
  label: string;
  depth: number;
  group?: string;
  lane: ComponentChildren;
}

export function DopeSheet() {
  const studio = useStudio();
  const timeline = studio.timeline.value;
  const scroller = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({rig: true});
  const pps = studio.pxPerSecond.value;
  const duration = studio.duration.value;
  const width = Math.ceil(duration * pps + PAD * 2);
  const x = (t: number) => PAD + t * pps;

  const fit = () => {
    const element = scroller.current;
    if (!element || duration <= 0) return;
    const available = element.clientWidth - LABEL_WIDTH - PAD * 2 - 8;
    studio.pxPerSecond.value = clamp(available / duration, MIN_PPS, MAX_PPS);
  };
  useLayoutEffect(fit, [duration]);

  const zoom = (factor: number, anchorClientX?: number) => {
    const element = scroller.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const anchor =
      anchorClientX === undefined
        ? studio.time.value
        : (anchorClientX - rect.left - LABEL_WIDTH + element.scrollLeft - PAD) /
          pps;
    const next = clamp(pps * factor, MIN_PPS, MAX_PPS);
    const offset = anchor * pps - element.scrollLeft;
    studio.pxPerSecond.value = next;
    requestAnimationFrame(() => {
      element.scrollLeft = anchor * next - offset;
    });
  };

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoom(event.deltaY < 0 ? 1.15 : 1 / 1.15, event.clientX);
    };
    element.addEventListener('wheel', onWheel, {passive: false});
    return () => element.removeEventListener('wheel', onWheel);
  });

  // Keep the playhead in view while playing.
  useEffect(() => {
    const element = scroller.current;
    if (!element || studio.paused.value) return;
    const px = x(studio.time.value);
    const visible = element.clientWidth - LABEL_WIDTH;
    if (px < element.scrollLeft || px > element.scrollLeft + visible - 40) {
      element.scrollLeft = Math.max(0, px - 40);
    }
  }, [studio.frame.value]);

  const scrubFrom = (event: JSX.TargetedPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const lane = event.currentTarget;
    lane.setPointerCapture(event.pointerId);
    const seek = (clientX: number) => {
      const rect = lane.getBoundingClientRect();
      studio.seekSeconds((clientX - rect.left - PAD) / pps);
    };
    seek(event.clientX);
    const move = (e: PointerEvent) => seek(e.clientX);
    const up = () => {
      lane.removeEventListener('pointermove', move);
      lane.removeEventListener('pointerup', up);
    };
    lane.addEventListener('pointermove', move);
    lane.addEventListener('pointerup', up);
  };

  const downloadSrt = () => {
    if (!timeline) return;
    const blob = new Blob([toSrt(timeline.words, studio.pages.value)], {
      type: 'application/x-subrip',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${timeline.title.replace(/\W+/g, '-').toLowerCase()}.srt`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const drag = useKeyDrag(studio, x);
  const rows = timeline ? buildRows(studio, timeline, x, width, drag) : [];
  const visibleRows = rows.filter(row => !row.group || open[row.group]);
  const groups = new Set(rows.map(row => row.group).filter(Boolean));

  return (
    <section class="dope-sheet panel" aria-label="Dope sheet">
      <header class="dope-header">
        <h2>Dope Sheet &amp; Graph Editor</h2>
        <span class="mono timecode">
          {formatTime(studio.time.value, studio.fps.value)} /{' '}
          {formatTime(duration, studio.fps.value)} · frame {studio.frame.value}
        </span>
        <div class="dope-header-actions">
          <IconButton title="Download captions (.srt)" onClick={downloadSrt}>
            <Download size={18} />
          </IconButton>
          <IconButton title="Fit to width" onClick={fit}>
            <Maximize2 size={18} />
          </IconButton>
          <IconButton
            title="Close the dope sheet"
            onClick={() => (studio.dopeSheetOpen.value = false)}
          >
            <X size={18} />
          </IconButton>
        </div>
      </header>
      <div class="dope-body">
        <div class="dope-tools">
          <IconButton
            title={studio.paused.value ? 'Play (Space)' : 'Pause (Space)'}
            onClick={() => studio.player.togglePlayback()}
          >
            {studio.paused.value ? <Play size={18} /> : <Pause size={18} />}
          </IconButton>
          <IconButton
            title="Previous frame (←)"
            onClick={() => studio.player.requestPreviousFrame()}
          >
            <SkipBack size={18} />
          </IconButton>
          <IconButton
            title="Next frame (→)"
            onClick={() => studio.player.requestNextFrame()}
          >
            <SkipForward size={18} />
          </IconButton>
          <IconButton
            title="Loop"
            active={studio.loop.value}
            onClick={() => studio.player.toggleLoop()}
          >
            <Repeat size={18} />
          </IconButton>
          <IconButton title="Zoom in (Ctrl + wheel)" onClick={() => zoom(1.25)}>
            <ZoomIn size={18} />
          </IconButton>
          <IconButton title="Zoom out (Ctrl + wheel)" onClick={() => zoom(0.8)}>
            <ZoomOut size={18} />
          </IconButton>
        </div>
        <div class="dope-scroll" ref={scroller}>
          <div class="dope-grid" style={{width: `${LABEL_WIDTH + width}px`}}>
            <div class="dope-row dope-ruler-row">
              <div class="dope-label" />
              <div
                class="dope-lane ruler"
                style={{width: `${width}px`}}
                onPointerDown={scrubFrom}
              >
                <Ruler
                  duration={duration}
                  pps={pps}
                  x={x}
                  fps={studio.fps.value}
                />
                <PlayheadHandle x={x} />
              </div>
            </div>
            {!timeline && (
              <p class="empty">Load a timeline to see its tracks.</p>
            )}
            {visibleRows.map(row => (
              <div
                class={`dope-row ${row.group ? 'is-child' : ''}`}
                key={row.id}
              >
                <div
                  class="dope-label"
                  style={{paddingLeft: `${12 + row.depth * 18}px`}}
                >
                  {groups.has(row.id) ? (
                    <button
                      type="button"
                      class="tree-toggle"
                      aria-label={open[row.id] ? 'Collapse' : 'Expand'}
                      onClick={() =>
                        setOpen({...open, [row.id]: !open[row.id]})
                      }
                    >
                      {open[row.id] ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                    </button>
                  ) : (
                    <span class="tree-toggle" />
                  )}
                  <span class="dope-label-text">{row.label}</span>
                </div>
                <div
                  class="dope-lane"
                  style={{width: `${width}px`}}
                  onPointerDown={scrubFrom}
                >
                  <svg width={width} height={ROW} class="lane-svg">
                    {row.lane}
                  </svg>
                </div>
              </div>
            ))}
            <Playhead x={x} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Ruler({
  duration,
  pps,
  x,
  fps,
}: {
  duration: number;
  pps: number;
  x: (t: number) => number;
  fps: number;
}) {
  const {step, ticks} = rulerTicks(duration, pps);
  const minor = step / 4;
  const minorTicks: number[] = [];
  for (let t = 0; t <= duration + 1e-9; t += minor) minorTicks.push(t);
  return (
    <svg width={x(duration) + PAD} height={ROW + 6} class="ruler-svg">
      {minorTicks.map(t => (
        <line
          x1={x(t)}
          x2={x(t)}
          y1={ROW - 2}
          y2={ROW + 6}
          class="tick-minor"
        />
      ))}
      {ticks.map(t => (
        <>
          <line
            x1={x(t)}
            x2={x(t)}
            y1={ROW - 10}
            y2={ROW + 6}
            class="tick-major"
          />
          <text x={x(t) + 4} y={18}>
            {t === 0 && step * pps >= 140
              ? '00:00 (Frame 0)'
              : step < 1
                ? formatTime(t, fps)
                : formatTime(t)}
          </text>
        </>
      ))}
    </svg>
  );
}

function Playhead({x}: {x: (t: number) => number}) {
  const studio = useStudio();
  const left = LABEL_WIDTH + x(studio.time.value);
  return (
    <div
      class="playhead"
      style={{transform: `translateX(${left}px)`}}
      aria-hidden
    />
  );
}

function PlayheadHandle({x}: {x: (t: number) => number}) {
  const studio = useStudio();
  return (
    <div
      class="playhead-handle"
      style={{transform: `translateX(${x(studio.time.value)}px)`}}
      aria-hidden
    />
  );
}

function Diamond({
  cx,
  color,
  size = 7,
  selected,
  label,
  onPointerDown,
  title,
}: {
  cx: number;
  color: string;
  size?: number;
  selected?: boolean;
  label?: string;
  title?: string;
  onPointerDown?: (event: JSX.TargetedPointerEvent<SVGGElement>) => void;
}) {
  const cy = ROW / 2;
  return (
    <g
      class={`key ${onPointerDown ? 'is-draggable' : ''} ${selected ? 'is-selected' : ''}`}
      onPointerDown={onPointerDown}
    >
      {title && <title>{title}</title>}
      <path
        d={`M${cx} ${cy - size}L${cx + size} ${cy}L${cx} ${cy + size}L${cx - size} ${cy}Z`}
        fill={color}
        stroke={selected ? '#ffffff' : '#0b0e16'}
        stroke-width={selected ? 2 : 1.5}
      />
      {label && (
        <text x={cx + size + 5} y={cy + 4} class="key-label">
          {label}
        </text>
      )}
    </g>
  );
}

function Block({
  x0,
  x1,
  color,
  label,
  opacity = 0.28,
  inset = 7,
}: {
  x0: number;
  x1: number;
  color: string;
  label?: string;
  opacity?: number;
  inset?: number;
}) {
  const w = Math.max(2, x1 - x0);
  return (
    <g>
      <rect
        x={x0}
        y={inset}
        width={w}
        height={ROW - inset * 2}
        rx={5}
        fill={color}
        fill-opacity={opacity}
        stroke={color}
        stroke-opacity={0.8}
      />
      {label && w > 28 && (
        <text x={x0 + 6} y={ROW / 2 + 4} class="block-label">
          <tspan>{fitText(label, w - 10)}</tspan>
        </text>
      )}
    </g>
  );
}

function fitText(text: string, width: number) {
  const max = Math.floor(width / 6.4);
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`;
}

/**
 * Drag a pose key along time. The edit is committed on release, which pushes
 * the changed timeline into the scene.
 */
function useKeyDrag(studio: StudioState, x: (t: number) => number) {
  const [drag, setDrag] = useState<{
    action: TimelineAction;
    time: number;
  } | null>(null);
  const pps = studio.pxPerSecond.value;
  const fps = studio.fps.value;

  const start = (
    action: TimelineAction,
    index: number,
    event: JSX.TargetedPointerEvent<SVGGElement>,
  ) => {
    event.stopPropagation();
    if (event.button !== 0) return;
    studio.selectedAction.value = index;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const originX = event.clientX;
    let time = action.time;
    const move = (e: PointerEvent) => {
      const raw = action.time + (e.clientX - originX) / pps;
      time = clamp(Math.round(raw * fps) / fps, 0, studio.duration.value);
      setDrag({action, time});
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      setDrag(null);
      if (Math.abs(time - action.time) < 1e-6) return;
      const moved = {...action, time};
      studio.editActions(actions =>
        actions.map(a => (a === action ? moved : a)),
      );
      studio.selectedAction.value =
        studio.timeline.value?.actions.indexOf(moved) ?? null;
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  };

  const timeOf = (action: TimelineAction) =>
    drag && drag.action === action ? drag.time : action.time;

  return {start, timeOf, cx: (action: TimelineAction) => x(timeOf(action))};
}

function buildRows(
  studio: StudioState,
  timeline: Timeline,
  x: (t: number) => number,
  width: number,
  drag: ReturnType<typeof useKeyDrag>,
): RowSpec[] {
  const controls = studio.controls.value;
  const selected = studio.selectedAction.value;
  const rows: RowSpec[] = [];
  const cy = ROW / 2;

  for (const member of timeline.cast) {
    const group =
      member.id === timeline.cast[0].id ? 'rig' : `rig-${member.id}`;
    const keyed = timeline.actions
      .map((action, index) => ({action, index}))
      .filter(({action}) => action.who === member.id);

    rows.push({
      id: group,
      label: `${member.id} (Stickman rig)`,
      depth: 0,
      lane: (
        <>
          <line x1={PAD} x2={width - PAD} y1={cy} y2={cy} class="lane-rail" />
          {keyed.map(({action, index}) => (
            <Diamond
              cx={drag.cx(action)}
              color={COLORS.grey}
              selected={selected === index}
              title={`${action.pose ?? ''} ${action.expr ?? ''} at ${formatTime(action.time, timeline.fps)}`}
              onPointerDown={event => drag.start(action, index, event)}
            />
          ))}
        </>
      ),
    });

    const [low, high] = HAND_HEIGHT_RANGE;
    const y = (value: number) =>
      ROW - 5 - ((value - low) / (high - low)) * (ROW - 10);
    const samples = sampleHandHeight(
      keyed.map(({action}) => ({...action, time: drag.timeOf(action)})),
      {
        blend: controls.blendTime,
        easing: controls.easing,
        duration: timeline.duration,
        step: 1 / timeline.fps,
      },
    );
    rows.push({
      id: `${group}-pose`,
      group,
      label: 'Pose · hand height',
      depth: 1,
      lane: (
        <>
          <polyline
            points={samples.map(([t, v]) => `${x(t)},${y(v)}`).join(' ')}
            fill="none"
            stroke={COLORS.orange}
            stroke-width={2}
          />
          {keyed
            .filter(({action}) => action.pose)
            .map(({action, index}) => (
              <Diamond
                cx={drag.cx(action)}
                color={COLORS.orange}
                size={6}
                selected={selected === index}
                title={`${action.pose} at ${formatTime(action.time, timeline.fps)}`}
                onPointerDown={event => drag.start(action, index, event)}
              />
            ))}
        </>
      ),
    });

    rows.push({
      id: `${group}-expr`,
      group,
      label: 'Expression',
      depth: 1,
      lane: keyed
        .filter(({action}) => action.expr)
        .map(({action, index}) => (
          <Diamond
            cx={drag.cx(action)}
            color={COLORS.purple}
            size={6}
            label={controls.exprOverride ? undefined : action.expr}
            selected={selected === index}
            onPointerDown={event => drag.start(action, index, event)}
          />
        )),
    });

    rows.push({
      id: `${group}-mouth`,
      group,
      label: 'Mouth · lip sync',
      depth: 1,
      lane: controls.lipSync ? (
        timeline.words.map(word => (
          <Block
            x0={x(word.start)}
            x1={x(word.end)}
            color={COLORS.green}
            inset={11}
          />
        ))
      ) : (
        <text x={PAD} y={cy + 4} class="key-label">
          Off
        </text>
      ),
    });
  }

  rows.push({
    id: 'narration',
    label: `Narration · ${timeline.voice.voice}`,
    depth: 0,
    lane: timeline.words.map(word => (
      <Block
        x0={x(word.start)}
        x1={x(word.end)}
        color={COLORS.blue}
        label={word.text}
      />
    )),
  });

  rows.push({
    id: 'captions',
    label: `Captions · ${controls.captionStyle}`,
    depth: 0,
    lane: studio.pages.value.map(page => (
      <Block
        x0={x(page.start)}
        x1={x(page.end)}
        color={COLORS.pink}
        label={page.words.map(i => timeline.words[i].text).join(' ')}
      />
    )),
  });

  rows.push({
    id: 'cues',
    label: 'Cues',
    depth: 0,
    lane: timeline.cues.map(cue => (
      <Diamond
        cx={x(cue.time)}
        color={COLORS.purple}
        label={cue.id}
        title={`cue:${cue.id}`}
      />
    )),
  });

  rows.push({
    id: 'sfx',
    label: 'Sound effects',
    depth: 0,
    lane: timeline.sfx.map(sfx => (
      <Diamond
        cx={x(sfx.time)}
        color={COLORS.orange}
        label={sfx.file}
        title={`${sfx.file} · ${sfx.gainDb} dB`}
      />
    )),
  });

  rows.push({
    id: 'scenes',
    label: 'Scenes',
    depth: 0,
    lane: timeline.scenes.map(scene => (
      <Block
        x0={x(scene.start)}
        x1={x(scene.end)}
        color={COLORS.purple}
        label={`${scene.id} · ${scene.template}`}
        opacity={0.18}
      />
    )),
  });

  if (timeline.music) {
    const music = timeline.music;
    // Shape of the planned ducking: 20 ms attack, 300 ms release per word.
    const level = (t: number) =>
      music.duck &&
      timeline.words.some(w => t >= w.start - 0.02 && t <= w.end + 0.3)
        ? 0.72
        : 0.3;
    const step = 1 / timeline.fps;
    const points: string[] = [];
    for (let t = 0; t <= timeline.duration + 1e-9; t += step) {
      points.push(`${x(t)},${ROW * level(t)}`);
    }
    rows.push({
      id: 'music',
      label: `Music${music.duck ? ' · ducked' : ''}`,
      depth: 0,
      lane: (
        <polyline
          points={points.join(' ')}
          fill="none"
          stroke={COLORS.purple}
          stroke-width={2}
        />
      ),
    });
  }

  return rows;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
