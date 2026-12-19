import {describe, expect, test} from 'vitest';
import {
  EASING_FUNCTIONS,
  HAND_HEIGHT_RANGE,
  handHeight,
  keyedTween,
  sampleHandHeight,
} from './curves';

function key(time: number, pose: string) {
  return {time, pose, scene: 's1', who: 'host'};
}

describe('easing', () => {
  test('every easing runs from 0 to 1', () => {
    for (const ease of Object.values(EASING_FUNCTIONS)) {
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
    }
    expect(EASING_FUNCTIONS.easeInOut(0.5)).toBeCloseTo(0.5);
    expect(EASING_FUNCTIONS.step(0.99)).toBe(0);
  });
});

describe('hand height', () => {
  test('reads the near hand from the pose table', () => {
    expect(handHeight('stand')).toBe(101);
    expect(handHeight('wave')).toBe(236);
    expect(handHeight('nope')).toBeNull();
    expect(HAND_HEIGHT_RANGE[0]).toBeLessThan(HAND_HEIGHT_RANGE[1]);
  });

  test('tweens to each key over the blend time, then holds', () => {
    const samples = sampleHandHeight([key(1, 'wave')], {
      blend: 0.5,
      easing: 'linear',
      duration: 2,
      step: 0.25,
    });
    const at = (t: number) =>
      samples.find(([time]) => Math.abs(time - t) < 1e-9)![1];
    expect(at(0)).toBe(101);
    expect(at(1)).toBe(101);
    expect(at(1.25)).toBeCloseTo((101 + 236) / 2);
    expect(at(1.5)).toBe(236);
    expect(at(2)).toBe(236);
  });

  test('a key during a running tween starts from the current value', () => {
    const samples = sampleHandHeight([key(0, 'wave'), key(0.25, 'stand')], {
      blend: 0.5,
      easing: 'linear',
      duration: 1,
      step: 0.25,
    });
    const mid = (101 + 236) / 2;
    expect(samples[1][1]).toBeCloseTo(mid);
    expect(samples[2][1]).toBeCloseTo((mid + 101) / 2);
    expect(samples[3][1]).toBe(101);
  });

  test('step easing jumps at the end of the blend', () => {
    const samples = sampleHandHeight([key(0, 'wave')], {
      blend: 0.5,
      easing: 'step',
      duration: 1,
      step: 0.25,
    });
    expect(samples.map(([, v]) => v)).toEqual([101, 101, 236, 236, 236]);
  });
});

describe('keyedTween', () => {
  test('refuses times that go backwards', () => {
    const at = keyedTween([{time: 0, value: 1}], {
      blend: 0,
      ease: t => t,
      start: 0,
      lerp: (a, b, k) => a + (b - a) * k,
    });
    expect(at(1)).toBe(1);
    expect(() => at(0.5)).toThrow(RangeError);
  });
});
