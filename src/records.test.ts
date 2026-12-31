import { describe, expect, it } from 'vitest';
import { Catalog } from './app/data/catalog';
import { estimatedOneRepMax, recordEvents } from './app/data/stats';
import type { SessionRow } from './app/data/types';
import { oneRepMax, recordAt, topSet } from './records';

const set = (weight: number, reps: number) => ({ weight, reps });
const before = [set(70, 8), set(70, 8), set(70, 7)];

describe('estimated one-rep max', () => {
  it('is the web app’s, at every rep count the demo can reach', () => {
    for (let reps = 1; reps <= 30; reps++) {
      expect(oneRepMax(set(72.5, reps)), `${reps} reps`).toBe(estimatedOneRepMax(set(72.5, reps)));
    }
  });
});

describe('the record mark', () => {
  it('goes to a set heavier than anything before it, however few its reps', () => {
    expect(recordAt([set(72.5, 8)], before)).toBe(0);
    expect(recordAt([set(70, 8), set(80, 1)], before)).toBe(1);
  });

  it('goes to one more rep at the same weight', () => {
    expect(recordAt([set(70, 9)], before)).toBe(0);
    expect(recordAt([set(70, 8), set(70, 9), set(70, 10)], before)).toBe(2);
    // However long the set is, or the one before it was.
    for (const reps of [12, 13, 21, 30]) expect(recordAt([set(70, reps)], before), `${reps} reps`).toBe(0);
    expect(recordAt([set(70, 13)], [set(70, 12)])).toBe(0);
    expect(recordAt([set(70, 13)], [set(70, 13)])).toBe(-1);
  });

  it('needs more than weight × reps', () => {
    expect(recordAt([set(70, 8), set(70, 7)], before)).toBe(-1);
    expect(recordAt([set(60, 12)], before)).toBe(-1);
    expect(recordAt([set(60, 20)], before)).toBe(-1);
    expect(recordAt([set(40, 14)], [set(70, 13), set(40, 10)])).toBe(-1);
  });

  it('is given once, to the heaviest set, and the most reps win a tie', () => {
    expect(recordAt([set(72.5, 8), set(75, 6), set(72.5, 8)], before)).toBe(1);
    expect(recordAt([set(75, 5), set(75, 8), set(75, 8)], before)).toBe(1);
    expect(recordAt([set(70, 12), set(70, 13)], before)).toBe(1);
    expect(recordAt([set(70, 10), set(72.5, 3)], before)).toBe(1);
  });

  it('is not there before a set is logged', () => {
    expect(recordAt([], before)).toBe(-1);
  });

  it('is on the set the web app marks, whatever the two workouts were', () => {
    const catalog = new Catalog([]);
    const workout = (day: number, sets: ReturnType<typeof set>[]) => ({
      id: `w${day}`,
      date: `2026-08-0${day}T18:00:00Z`,
      data: { exercises: [{ name: 'Bench Press', exerciseId: 'builtin:bench-press', sets }] },
    }) as unknown as SessionRow;
    // A fixed sequence, so a failure can be repeated.
    let seed = 7;
    const next = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
    const sets = () => Array.from({ length: 1 + next(3) }, () => set(60 + 2.5 * next(9), 1 + next(24)));
    const kinds = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const [first, second] = [sets(), sets()];
      const best = recordEvents(catalog, [workout(1, first), workout(2, second)])[0]?.achievements[0];
      kinds.add(best?.type ?? 'none');
      expect(recordAt(second, first), JSON.stringify([first, second])).toBe(best?.setIndex ?? -1);
    }
    expect([...kinds].sort()).toEqual(['estimatedOneRepMax', 'heaviestWeight', 'mostReps', 'none', 'repBest']);
  });
});

describe('the top set', () => {
  it('has the most weight, then the most reps', () => {
    expect(topSet([set(70, 12), set(75, 3), set(75, 5), set(75, 5)])).toEqual(set(75, 5));
    expect(topSet([])).toBeNull();
  });
});
