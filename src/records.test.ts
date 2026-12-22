import { describe, expect, it } from 'vitest';
import { estimatedOneRepMax } from './app/data/stats';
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

  it('needs more weight, not more reps', () => {
    expect(recordAt([set(70, 12)], before)).toBe(-1);
    expect(recordAt([set(60, 20)], before)).toBe(-1);
  });

  it('is given once, to the heaviest set, and the first wins a tie', () => {
    expect(recordAt([set(72.5, 8), set(75, 6), set(72.5, 8)], before)).toBe(1);
    expect(recordAt([set(75, 5), set(75, 8)], before)).toBe(0);
  });

  it('is not there before a set is logged', () => {
    expect(recordAt([], before)).toBe(-1);
  });
});

describe('the top set', () => {
  it('has the most weight, then the most reps', () => {
    expect(topSet([set(70, 12), set(75, 3), set(75, 5), set(75, 5)])).toEqual(set(75, 5));
    expect(topSet([])).toBeNull();
  });
});
