import { describe, expect, it } from 'vitest';
import { savedDuration, shownMinutes, withAddedSet } from './sessionDraft';
import type { LoggedExercise } from './types';

const set = (reps: number, weight: number, done?: boolean) => ({
  reps, weight, rpe: null, note: null, ...(done === undefined ? {} : { done }),
});
const bench = (more: Partial<LoggedExercise> = {}): LoggedExercise => ({
  name: 'Bench Press', exerciseId: 'builtin:bench-press', note: null, sets: [set(5, 75, true)], ...more,
});

describe('a set added to a finished workout', () => {
  it('starts from the last set when nothing was left for next time', () => {
    expect(withAddedSet(bench(), 8)).toEqual(bench({ sets: [set(5, 75, true), set(5, 75)] }));
    expect(withAddedSet(bench({ sets: [] }), 8).sets).toEqual([set(8, 0)]);
  });

  it('is the first of the sets left for next time, which then keep one fewer', () => {
    const logged = bench({
      unperformed: [set(4, 72.5, false), set(3, 70, false)],
      adjustments: { omittedRows: [0, 2], deferredFrom: 1 },
      supersetGroup: 'A',
    });
    const once = withAddedSet(logged, 8);
    expect(once).toEqual(bench({
      sets: [set(5, 75, true), set(4, 72.5)],
      unperformed: [set(3, 70, false)],
      adjustments: { omittedRows: [2], deferredFrom: 1 },
      supersetGroup: 'A',
    }));
    expect(withAddedSet(once, 8)).toEqual(bench({
      sets: [set(5, 75, true), set(4, 72.5), set(3, 70)],
      adjustments: { deferredFrom: 1 },
      supersetGroup: 'A',
    }));
  });

  it('leaves nothing behind once the last one is done', () => {
    const logged = bench({ unperformed: [set(0, 0, false)], adjustments: { omittedRows: [0] } });
    expect(withAddedSet(logged, 8)).toEqual(bench({ sets: [set(5, 75, true), set(5, 75)] }));
  });
});

describe('the duration of a corrected workout', () => {
  it('stays unknown for a workout finished without its timer', () => {
    expect(shownMinutes(null)).toBeNull();
    expect(savedDuration(shownMinutes(null), null)).toBeNull();
    // Neither a typed 0 nor a cleared field is a duration of 0.
    expect(savedDuration(0, null)).toBeNull();
    expect(savedDuration(0, 2700)).toBeNull();
    expect(savedDuration(null, 2700)).toBeNull();
  });

  it('keeps its seconds until another is typed', () => {
    expect(savedDuration(shownMinutes(2712), 2712)).toBe(2712);
    expect(savedDuration(shownMinutes(20), 20)).toBe(20);
    expect(savedDuration(50, 2712)).toBe(3000);
    expect(savedDuration(30, null)).toBe(1800);
  });
});
