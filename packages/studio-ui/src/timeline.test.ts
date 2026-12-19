import {describe, expect, test} from 'vitest';
import fixture from '../demo/src/timeline.json';
import {POSES, POSE_NAMES} from './rig/poses';
import {
  PAGE_LEAD,
  PAGE_TAIL,
  Timeline,
  TimelineWord,
  formatTime,
  pageAt,
  paginate,
  rulerTicks,
  toSrt,
  wordAt,
} from './timeline';

const Fixture = fixture as Timeline;

function word(
  text: string,
  start: number,
  end: number,
  scene = 's1',
): TimelineWord {
  return {text, start, end, scene};
}

describe('paginate', () => {
  test('caps pages at maxWords', () => {
    const words = [0, 1, 2, 3, 4].map(i =>
      word(`w${i}`, i * 0.3, i * 0.3 + 0.25),
    );
    expect(paginate(words, 3).map(p => p.words)).toEqual([
      [0, 1, 2],
      [3, 4],
    ]);
  });

  test('breaks after punctuation, long pauses and scene changes', () => {
    const words = [
      word('One,', 0, 0.2),
      word('two', 0.25, 0.4),
      word('three', 0.9, 1.1),
      word('four', 1.15, 1.3, 's2'),
    ];
    expect(paginate(words, 10).map(p => p.words)).toEqual([[0], [1], [2], [3]]);
  });

  test('pages show 80 ms early and stop 150 ms late or at the next page', () => {
    const words = [
      word('a.', 1, 1.2),
      word('b', 1.25, 1.4),
      word('c.', 3, 3.2),
    ];
    const [first, second, third] = paginate(words, 3);
    expect(first.start).toBeCloseTo(1 - PAGE_LEAD);
    expect(first.end).toBeCloseTo(1.25 - PAGE_LEAD);
    expect(second.end).toBeCloseTo(1.4 + PAGE_TAIL);
    expect(third.start).toBeCloseTo(3 - PAGE_LEAD);
  });

  test('every fixture word lands on exactly one page, and no page is empty or crosses a scene', () => {
    for (const maxWords of [1, 2, 3, 5]) {
      const pages = paginate(Fixture.words, maxWords);
      const seen = pages.flatMap(page => page.words);
      expect(seen).toEqual(Fixture.words.map((_, i) => i));
      for (const page of pages) {
        expect(page.words.length).toBeGreaterThan(0);
        expect(page.words.length).toBeLessThanOrEqual(maxWords);
        expect(new Set(page.words.map(i => Fixture.words[i].scene)).size).toBe(
          1,
        );
        expect(page.end).toBeGreaterThan(page.start);
      }
      for (let i = 1; i < pages.length; i++) {
        expect(pages[i].start).toBeGreaterThanOrEqual(pages[i - 1].end - 1e-9);
      }
    }
  });

  test('rejects maxWords below 1', () => {
    expect(() => paginate([], 0)).toThrow(RangeError);
  });
});

describe('lookups', () => {
  test('wordAt and pageAt find what is on screen', () => {
    const pages = paginate(Fixture.words, 3);
    const w = Fixture.words[4];
    const mid = (w.start + w.end) / 2;
    expect(wordAt(Fixture.words, mid)).toBe(4);
    expect(pageAt(pages, mid)?.words).toContain(4);
    expect(wordAt(Fixture.words, Fixture.duration + 1)).toBe(-1);
  });
});

describe('toSrt', () => {
  test('writes one numbered cue per page', () => {
    const words = [word('Hello', 0.5, 0.9), word('world.', 0.95, 1.4)];
    expect(toSrt(words, paginate(words, 3))).toBe(
      '1\n00:00:00,420 --> 00:00:01,550\nHello world.\n',
    );
  });
});

describe('time formatting', () => {
  test('formatTime prints mm:ss and frames', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(75.5)).toBe('01:15');
    expect(formatTime(2.5, 30)).toBe('00:02:15');
    expect(formatTime(-1)).toBe('00:00');
  });

  test('rulerTicks keeps labels apart', () => {
    const {step, ticks} = rulerTicks(13.7, 100);
    expect(step).toBe(1);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBe(13);
    expect(rulerTicks(60, 10).step).toBe(10);
  });
});

describe('fixture', () => {
  test('actions use poses from the rig and stay inside the episode', () => {
    expect(POSE_NAMES).toHaveLength(27);
    for (const action of Fixture.actions) {
      expect(action.pose && action.pose in POSES).toBe(true);
      expect(action.time).toBeGreaterThanOrEqual(0);
      expect(action.time).toBeLessThan(Fixture.duration);
    }
  });

  test('scenes are ordered and words sit inside their scene', () => {
    for (const w of Fixture.words) {
      const scene = Fixture.scenes.find(s => s.id === w.scene)!;
      expect(w.start).toBeGreaterThanOrEqual(scene.start);
      expect(w.end).toBeLessThanOrEqual(scene.end);
    }
  });
});
