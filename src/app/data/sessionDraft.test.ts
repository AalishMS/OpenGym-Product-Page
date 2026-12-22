import { describe, expect, it } from 'vitest';
import { withAddedSet } from './sessionDraft';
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
