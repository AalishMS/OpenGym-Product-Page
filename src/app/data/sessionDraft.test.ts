import { describe, expect, it } from 'vitest';
import { Catalog } from './catalog';
import {
  firstMissingWeight,
  loggedExercises,
  needsWeight,
  previousSets,
  savedDuration,
  shownMinutes,
  withAddedSet,
  type DraftExercise,
  type DraftSet,
} from './sessionDraft';
import type { LoggedExercise, SessionRow } from './types';

const set = (reps: number, weight: number, done?: boolean) => ({
  reps, weight, rpe: null, note: null, ...(done === undefined ? {} : { done }),
});
const bench = (more: Partial<LoggedExercise> = {}): LoggedExercise => ({
  name: 'Bench Press', exerciseId: 'builtin:bench-press', note: null, sets: [set(5, 75, true)], ...more,
});

describe('a set added to a finished workout', () => {
  it('starts from the last set when nothing was left for next time', () => {
    expect(withAddedSet(bench(), 8, true)).toEqual(bench({ sets: [set(5, 75, true), set(5, 75)] }));
    expect(withAddedSet(bench({ sets: [] }), 8, false).sets).toEqual([set(8, 0)]);
  });

  it('is the first of the sets left for next time, which then keep one fewer', () => {
    const logged = bench({
      unperformed: [set(4, 72.5, false), set(3, 70, false)],
      adjustments: { omittedRows: [0, 2], deferredFrom: 1 },
      supersetGroup: 'A',
    });
    const once = withAddedSet(logged, 8, true);
    expect(once).toEqual(bench({
      sets: [set(5, 75, true), set(4, 72.5)],
      unperformed: [set(3, 70, false)],
      adjustments: { omittedRows: [2], deferredFrom: 1 },
      supersetGroup: 'A',
    }));
    expect(withAddedSet(once, 8, true)).toEqual(bench({
      sets: [set(5, 75, true), set(4, 72.5), set(3, 70)],
      adjustments: { deferredFrom: 1 },
      supersetGroup: 'A',
    }));
  });

  it('leaves nothing behind once the last one is done', () => {
    const logged = bench({ unperformed: [set(0, 0, false)], adjustments: { omittedRows: [0] } });
    expect(withAddedSet(logged, 8, true)).toEqual(bench({ sets: [set(5, 75, true), set(5, 75)] }));
  });
});

/** The same cases as the Android app's `test/workout_today_test.dart`. */
describe('a set with no weight yet', () => {
  const catalog = new Catalog([]);
  const none = (reps = 8): DraftSet => ({ reps, weight: null, rpe: null, note: null });
  const lift = (name: string, sets: DraftSet[] = [none()], loadMode?: string): DraftExercise => ({
    name, exerciseId: null, note: null, sets, ...(loadMode ? { loadMode } : {}),
  });
  const asks = (exercise: DraftExercise) => needsWeight(catalog, exercise, []);

  it('is asked for its weight in weighted exercises only', () => {
    expect(asks(lift('Bench Press'))).toBe(true);
    expect(asks(lift('My own lift'))).toBe(true);
    expect(asks(lift('Bench Press', []))).toBe(true);
    // 0 already reads as bodyweight in these.
    expect(asks(lift('Pull-ups'))).toBe(false);
    expect(asks(lift('My own lift', [none()], 'added'))).toBe(false);
    expect(asks(lift('My own lift', [none()], 'assisted'))).toBe(false);
    expect(asks(lift('Assisted Dip'))).toBe(false);
    expect(asks(lift('Plank'))).toBe(false);
  });

  it('is not asked for one when the person logs the exercise at 0', () => {
    const own = lift('My own lift');
    expect(needsWeight(catalog, own, [set(12, 0)])).toBe(false);
    // A row left empty last time is not a log at 0.
    expect(needsWeight(catalog, own, [set(0, 0)])).toBe(true);
    expect(asks(lift('My own lift', [set(8, 0), none()]))).toBe(false);
  });

  it('is what an added set starts as, unless there is one to copy', () => {
    expect(withAddedSet(lift('Squat', []), 8, true).sets).toEqual([none()]);
    expect(withAddedSet(lift('Squat', [none(5)]), 8, true).sets).toEqual([none(5), none(5)]);
    expect(withAddedSet(lift('Squat', [set(5, 80)]), 8, true).sets[1].weight).toBe(80);
    expect(withAddedSet(lift('Squat', [set(5, 80), set(0, 0)]), 8, true).sets[2].weight).toBeNull();
    // One left for next time that never got a weight.
    const left = { ...lift('Squat', [set(5, 80)]), unperformed: [set(5, 0, false)] };
    expect(withAddedSet(left, 8, true).sets[1].weight).toBeNull();
    expect(withAddedSet(lift('Pull-ups', []), 8, false).sets[0].weight).toBe(0);
  });

  it('is found before saving, and a typed 0 is a weight', () => {
    const squat = (...sets: DraftSet[]) => [lift('Pull-ups', [set(8, 0)]), lift('Squat', sets)];
    expect(firstMissingWeight(squat(set(5, 80), none()), asks)).toEqual({ exercise: 1, set: 1 });
    expect(firstMissingWeight(squat(set(5, 80), set(5, 0)), asks)).toBeNull();
    expect(firstMissingWeight(squat(set(5, 0), none()), asks)).toBeNull();
    // A set with no reps was not done.
    expect(firstMissingWeight(squat(set(5, 80), none(0)), asks)).toBeNull();
  });

  it('is never stored without a number', () => {
    const [saved] = loggedExercises([{ ...lift('Squat', [set(5, 80), none(0)]), supersetGroup: 'A' }]);
    expect(saved).toMatchObject({ supersetGroup: 'A', sets: [set(5, 80), set(0, 0)] });
  });

  it('reads the last log of the same plan before the workout', () => {
    const session = (id: string, day: number, sets: DraftSet[], more: object = {}) =>
      ({
        id, split_id: 'split', plan_id: 'plan', plan_name: 'Legs', deleted_at: null, date: '',
        data: { date: `2026-12-0${day}T18:00:00.000`, exercises: [{ name: 'Squat', exerciseId: 'builtin:squat', note: null, sets }] },
        ...more,
      }) as unknown as SessionRow;
    const opened = session('opened', 5, []);
    const before = (...sessions: SessionRow[]) => previousSets(catalog, [opened, ...sessions], opened, lift('Squat'));
    expect(before(session('a', 1, [set(5, 60)]), session('b', 3, [set(5, 0)]), session('c', 7, [set(5, 90)]))).toEqual([set(5, 0)]);
    expect(before(session('a', 1, [set(5, 60)]), session('b', 3, [set(0, 0)]))).toEqual([set(5, 60)]);
    expect(before(session('a', 1, [set(5, 60)], { plan_id: 'other' }), session('b', 3, [set(5, 60)], { deleted_at: 'x' }))).toEqual([]);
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
