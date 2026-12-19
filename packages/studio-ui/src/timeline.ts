// The timeline the editor shows. `studio align` writes this as timeline.json;
// Phase 2 moves the types into studio-schema with Zod validation. Times are
// seconds as floats, turned into frames only at render time.

export type Format = 'short' | 'reel' | 'long';
export type CaptionStyle = 'karaoke-pop' | 'boxed' | 'classic';

export interface TimelineScene {
  id: string;
  template: string;
  title?: string;
  start: number;
  end: number;
  narration: string;
}

export interface TimelineWord {
  text: string;
  start: number;
  end: number;
  scene: string;
}

export interface TimelineCue {
  id: string;
  time: number;
  scene: string;
}

export interface TimelineSfx {
  file: string;
  time: number;
  gainDb: number;
  scene: string;
}

export interface TimelineAction {
  time: number;
  scene: string;
  who: string;
  pose?: string;
  expr?: string;
}

export interface CastMember {
  id: string;
  rig: 'stickman';
  top?: string;
  head?: string;
  expr?: string;
}

export interface Timeline {
  version: 1;
  title: string;
  /** Where the timings came from, shown in the editor. */
  source: string;
  format: Format;
  fps: number;
  size: [number, number];
  duration: number;
  voice: {engine: string; model: string; voice: string; style: string};
  music?: {file: string; gainDb: number; duck: boolean};
  captions: {style: CaptionStyle; maxWords: number};
  cast: CastMember[];
  scenes: TimelineScene[];
  words: TimelineWord[];
  cues: TimelineCue[];
  sfx: TimelineSfx[];
  actions: TimelineAction[];
}

/** A group of words on screen at one time. Pages never cross scenes. */
export interface CaptionPage {
  scene: string;
  /** Indices into `Timeline.words`. */
  words: number[];
  start: number;
  end: number;
}

export const PAGE_LEAD = 0.08;
export const PAGE_TAIL = 0.15;
export const PAGE_PAUSE = 0.3;

const SENTENCE_END = /[.?!,;:]["')\]]?$/;

/**
 * Split words into caption pages: at most `maxWords` per page, breaking after
 * punctuation, at pauses over 300 ms and at every scene boundary. A page shows
 * from its first word's start minus 80 ms until its last word's end plus
 * 150 ms, or until the next page appears if that comes first.
 */
export function paginate(
  words: readonly TimelineWord[],
  maxWords: number,
): CaptionPage[] {
  if (maxWords < 1) throw new RangeError('maxWords must be at least 1');
  const groups: number[][] = [];
  let current: number[] = [];

  words.forEach((word, index) => {
    const previous = words[index - 1];
    const breakBefore =
      current.length > 0 &&
      (current.length >= maxWords ||
        previous.scene !== word.scene ||
        SENTENCE_END.test(previous.text) ||
        word.start - previous.end > PAGE_PAUSE);
    if (breakBefore) {
      groups.push(current);
      current = [];
    }
    current.push(index);
  });
  if (current.length > 0) groups.push(current);

  return groups.map((group, index) => {
    const first = words[group[0]];
    const last = words[group.at(-1)!];
    const next = groups[index + 1];
    const nextStart = next ? words[next[0]].start - PAGE_LEAD : Infinity;
    return {
      scene: first.scene,
      words: group,
      start: Math.max(0, first.start - PAGE_LEAD),
      end: Math.min(last.end + PAGE_TAIL, nextStart),
    };
  });
}

/** The page on screen at `time`, if any. */
export function pageAt(pages: readonly CaptionPage[], time: number) {
  return pages.find(page => time >= page.start && time < page.end) ?? null;
}

/** Index of the word being spoken at `time`, or -1 in a gap. */
export function wordAt(words: readonly TimelineWord[], time: number) {
  return words.findIndex(word => time >= word.start && time < word.end);
}

function srtTime(seconds: number) {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor(ms / 60_000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`;
}

/** One SRT cue per caption page, so the sidecar matches the burned-in text. */
export function toSrt(
  words: readonly TimelineWord[],
  pages: readonly CaptionPage[],
) {
  return pages
    .map(
      (page, index) =>
        `${index + 1}\n${srtTime(page.start)} --> ${srtTime(page.end)}\n` +
        page.words.map(i => words[i].text).join(' ') +
        '\n',
    )
    .join('\n');
}

/** `mm:ss`, or `mm:ss:ff` with frames when `fps` is given. */
export function formatTime(seconds: number, fps?: number) {
  const total = Math.max(0, seconds);
  const m = Math.floor(total / 60);
  const s = Math.floor(total) % 60;
  const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (fps === undefined) return base;
  const f = Math.floor((total - Math.floor(total)) * fps + 1e-6);
  return `${base}:${String(f).padStart(2, '0')}`;
}

const TICK_STEPS = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];

/**
 * Labelled ruler ticks for a time span: the smallest step that keeps labels
 * at least `minGapPx` apart.
 */
export function rulerTicks(
  duration: number,
  pxPerSecond: number,
  minGapPx = 96,
) {
  const step =
    TICK_STEPS.find(candidate => candidate * pxPerSecond >= minGapPx) ??
    TICK_STEPS.at(-1)!;
  const ticks: number[] = [];
  for (let t = 0; t <= duration + 1e-9; t += step) {
    ticks.push(Number(t.toFixed(6)));
  }
  return {step, ticks};
}

export function sceneAt(timeline: Timeline, time: number) {
  return (
    timeline.scenes.find(scene => time >= scene.start && time < scene.end) ??
    null
  );
}

/** Actions for one cast member, in time order. */
export function actionsFor(timeline: Timeline, who: string) {
  return timeline.actions
    .filter(action => action.who === who)
    .sort((a, b) => a.time - b.time);
}
