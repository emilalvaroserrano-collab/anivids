import {POSES, isPoseName} from './rig/poses';
import type {TimelineAction} from './timeline';

export type EasingName = 'easeInOut' | 'linear' | 'step';

export const EASING_FUNCTIONS: Record<EasingName, (t: number) => number> = {
  // Same curve as Motion Canvas's easeInOutCubic.
  easeInOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  linear: t => t,
  step: t => (t < 1 ? 0 : 1),
};

/** Height of the near hand above the feet, in rig units (up is positive). */
export function handHeight(pose: string) {
  return isPoseName(pose) ? -POSES[pose].hF[1] : null;
}

export const HAND_HEIGHT_RANGE = (() => {
  const values = Object.keys(POSES).map(name => handHeight(name)!);
  return [Math.min(...values), Math.max(...values)] as const;
})();

export interface Key<T> {
  time: number;
  value: T;
}

/**
 * Evaluate keyed values the way the rig animates them: each key starts a tween
 * from the current value to the key's value over `blend` seconds, replacing
 * any tween still running. The returned function must be called with times
 * that never decrease.
 */
export function keyedTween<T>(
  keys: readonly Key<T>[],
  {
    blend,
    ease,
    start,
    lerp,
  }: {
    blend: number;
    ease: (t: number) => number;
    start: T;
    lerp: (from: T, to: T, k: number) => T;
  },
) {
  const sorted = [...keys].sort((a, b) => a.time - b.time);
  let from = start;
  let to = start;
  let since = -Infinity;
  let next = 0;
  let last = -Infinity;
  const current = (t: number) => {
    if (blend <= 0 || t - since >= blend) return to;
    return lerp(from, to, ease(Math.max(0, (t - since) / blend)));
  };
  return (t: number) => {
    if (t < last) throw new RangeError('keyedTween times must not decrease');
    last = t;
    while (next < sorted.length && sorted[next].time <= t) {
      from = current(sorted[next].time);
      to = sorted[next].value;
      since = sorted[next].time;
      next++;
    }
    return current(t);
  };
}

/** Sample the near hand's height over time, as the scene animates it. */
export function sampleHandHeight(
  actions: readonly TimelineAction[],
  {
    blend,
    easing,
    duration,
    step,
    start = handHeight('stand')!,
  }: {
    blend: number;
    easing: EasingName;
    duration: number;
    step: number;
    start?: number;
  },
) {
  const keys = actions
    .map(action => ({
      time: action.time,
      value: action.pose ? handHeight(action.pose) : null,
    }))
    .filter((key): key is Key<number> => key.value !== null);
  const valueAt = keyedTween(keys, {
    blend,
    ease: EASING_FUNCTIONS[easing],
    start,
    lerp: (a, b, k) => a + (b - a) * k,
  });
  const samples: [number, number][] = [];
  for (let t = 0; t <= duration + 1e-9; t += step) {
    samples.push([t, valueAt(t)]);
  }
  return samples;
}
