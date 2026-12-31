import { describe, expect, it } from 'vitest';
import { unitToKilograms } from '../lib/format';
import { Catalog } from './catalog';
import { plannedWeeks } from './selectors';
import {
  blockStatistics,
  estimatedOneRepMax,
  exerciseProgress,
  liftSummaries,
  recordEvents,
  sessionStatistics,
  weeklyTraining,
  weekStreak,
} from './stats';
import type { AccountData } from './store';
import type { BlockRow, LoggedSet, SessionRow } from './types';

/**
 * The same cases as the Android app's `test/statistics_analytics_test.dart`
 * and `test/unified_records_test.dart`, so both read one history the same way.
 */

const catalog = new Catalog([]);
const bench = 'builtin:bench-press';
const set = (weight: number, reps: number): LoggedSet => ({ weight, reps, rpe: null, note: null });
const local = (year: number, month: number, day: number) => new Date(year, month - 1, day, 18);

function session(id: string, date: Date, sets: LoggedSet[], durationSeconds?: number): SessionRow {
  const iso = date.toISOString();
  return {
    id,
    user_id: 'user',
    split_id: 'active',
    plan_id: 'plan',
    training_week_id: null,
    plan_name: 'Push Day',
    week_number: 1,
    date: iso,
    created_at: iso,
    updated_at: iso,
    deleted_at: null,
    server_seq: '1',
    data: {
      trainingSchemaVersion: 1,
      trainingWeekId: null,
      completionTransition: null,
      id,
      date: iso.replace('Z', ''),
      planName: 'Push Day',
      planId: 'plan',
      weekNumber: 1,
      exercises: [{ name: 'Bench Press', exerciseId: bench, sets, note: null }],
      updatedAt: null,
      deletedAt: null,
      ...(durationSeconds === undefined ? {} : { durationSeconds }),
    } as SessionRow['data'],
  };
}

const types = (events: ReturnType<typeof recordEvents>) => events.flatMap((event) => event.achievements.map((item) => item.type));

describe('session calculations', () => {
  it('counts volume, performed sets and reps, and estimates a 1RM', () => {
    const workout = session('one', local(2026, 9, 1), [set(100, 5), set(0, 12), set(200, 0)], 3600);
    const result = sessionStatistics(catalog, workout);
    expect(result.volume).toBe(500);
    expect(result.sets).toBe(2);
    expect(result.reps).toBe(17);
    expect(estimatedOneRepMax(set(100, 5))).toBeCloseTo(116.67, 2);
    expect(estimatedOneRepMax(set(100, 13))).toBeCloseTo(140, 2);
    expect(estimatedOneRepMax(set(100, 21))).toBe(0);
    expect(estimatedOneRepMax(set(0, 5))).toBe(0);
  });
});

describe('record events', () => {
  it('the first workout with a lift sets baselines and no records', () => {
    expect(recordEvents(catalog, [session('first', local(2026, 8, 1), [set(60, 5), set(70, 5), set(80, 8)])])).toEqual([]);
  });

  it('a heavier second workout is a record against the first', () => {
    const events = recordEvents(catalog, [
      session('first', local(2026, 8, 1), [set(80, 5)]),
      session('second', local(2026, 8, 8), [set(60, 5), set(85, 5), set(85, 5)]),
    ]);
    expect(events).toHaveLength(1);
    expect(events[0].session.id).toBe('second');
    const heaviest = events[0].achievements.find((item) => item.type === 'heaviestWeight')!;
    expect(heaviest.value).toBe(85);
    expect(heaviest.previousValue).toBe(80);
    expect(heaviest.exerciseIndex).toBe(0);
    // The first of two equal best sets broke the record.
    expect(heaviest.setIndex).toBe(1);
    // Each record is broken at most once per workout.
    // The first is what the record is known by.
    expect(types(events)).toEqual(['heaviestWeight', 'estimatedOneRepMax', 'repBest']);
  });

  it('a rep best must beat every set of as many reps or more before it', () => {
    const base = session('base', local(2026, 8, 1), [set(70, 8)]);
    const repBests = (next: LoggedSet) =>
      recordEvents(catalog, [base, session('next', local(2026, 8, 8), [next])])
        .flatMap((event) => event.achievements)
        .filter((item) => item.type === 'repBest');
    expect(repBests(set(70, 5))).toEqual([]);
    const best = repBests(set(75, 5));
    expect(best).toHaveLength(1);
    expect(best[0]).toMatchObject({ reps: 5, value: 75, previousValue: 70 });
    // Nothing earlier was lifted for 10 or more reps, so there is no 10-rep best to beat yet.
    expect(repBests(set(60, 10))).toEqual([]);
  });

  it('a set matched in the same workout is not a rep best', () => {
    const events = recordEvents(catalog, [
      session('base', local(2026, 8, 1), [set(70, 8)]),
      session('next', local(2026, 8, 8), [set(75, 5), set(75, 8)]),
    ]);
    const repBests = events[0].achievements.filter((item) => item.type === 'repBest');
    expect(repBests.map((item) => [item.reps, item.setIndex])).toEqual([[8, 1]]);
  });

  it('a heavy set with no reps is never a record', () => {
    const events = recordEvents(catalog, [
      session('first', local(2026, 8, 1), [set(80, 5)]),
      session('second', local(2026, 8, 8), [set(200, 0), set(80, 5)]),
    ]);
    expect(events).toEqual([]);
    // Nor does a workout of only unperformed sets become the baseline.
    expect(
      recordEvents(catalog, [session('skipped', local(2026, 7, 1), [set(200, 0)]), session('first', local(2026, 8, 1), [set(80, 5)])]),
    ).toEqual([]);
  });

  it('a lift logged twice in one workout is one record', () => {
    const next = session('next', local(2026, 8, 8), []);
    next.data.exercises = [
      { name: 'Bench Press', exerciseId: bench, sets: [set(80, 5)], note: null },
      { name: 'Squat', exerciseId: 'builtin:squat', sets: [set(100, 5)], note: null },
      { name: ' bench press', exerciseId: null, sets: [set(90, 3)], note: null },
    ];
    const events = recordEvents(catalog, [session('base', local(2026, 8, 1), [set(80, 5)]), next]);
    expect(events).toHaveLength(1);
    expect(events[0].exerciseName).toBe('Bench Press');
    expect(events[0].achievements[0]).toMatchObject({ type: 'heaviestWeight', exerciseIndex: 2, setIndex: 0 });
  });

  it('an estimated 1RM needs an earlier one to beat', () => {
    const events = recordEvents(catalog, [
      session('high-reps', local(2026, 8, 1), [set(40, 15)]),
      session('first-estimate', local(2026, 8, 8), [set(45, 10)]),
    ]);
    expect(events).toHaveLength(1);
    expect(types(events)).not.toContain('estimatedOneRepMax');
  });

  it('lists the newest workout first', () => {
    const events = recordEvents(catalog, [
      session('first', local(2026, 8, 1), [set(80, 8)]),
      session('second', local(2026, 8, 8), [set(85, 8)]),
      session('third', local(2026, 8, 15), [set(90, 8)]),
    ]);
    expect(events.map((event) => event.session.id)).toEqual(['third', 'second']);
  });
});

describe('the best a record is known by', () => {
  const plank = 'builtin:plank';
  const pullUps = 'builtin:pull-ups';
  /** The first best of what `next` earns after `before`, as [type, exercise, set]. */
  const known = (exerciseId: string, before: LoggedSet[], next: LoggedSet[]) => {
    const rows = [before, next].map((sets, index) => {
      const row = session(`w${index}`, local(2026, 8, index + 1), []);
      row.data.exercises = [{ name: exerciseId, exerciseId, sets, note: null }];
      return row;
    });
    const events = recordEvents(catalog, rows);
    expect(events.length).toBeLessThanOrEqual(1);
    return events.map(({ achievements: [first] }) => [first.type, first.exerciseIndex, first.setIndex]);
  };

  it('is on one set per lift, whatever was beaten', () => {
    expect(known(bench, [set(100, 5)], [set(90, 5), set(110, 5)])).toEqual([['heaviestWeight', 0, 1]]);
    // One more rep at the same weight, and a longer hold.
    expect(known(bench, [set(100, 5)], [set(100, 5), set(100, 6)])).toEqual([['estimatedOneRepMax', 0, 1]]);
    expect(known(plank, [set(0, 45)], [set(0, 40), set(0, 60)])).toEqual([['longestHold', 0, 1]]);
    // The heaviest set carries the lift's mark once there is one.
    expect(known(bench, [set(100, 5)], [set(100, 6), set(105, 3)])).toEqual([['heaviestWeight', 0, 1]]);
  });

  it('is the added load before the reps without it', () => {
    expect(known(pullUps, [set(0, 10)], [set(0, 12), set(10, 6)])).toEqual([['heaviestWeight', 0, 1]]);
    expect(known(pullUps, [set(0, 10)], [set(0, 12)])).toEqual([['mostReps', 0, 0]]);
  });

  it('is the most reps before going without help', () => {
    expect(known(pullUps, [set(0, 5), set(-20, 8)], [set(0, 8)])).toEqual([['mostReps', 0, 0]]);
  });
});

describe('no record without a real gain', () => {
  const after = (sets: LoggedSet[], name = 'Bench Press', exerciseId = bench) =>
    recordEvents(
      catalog,
      sets.map((logged, index) => {
        const row = session(`w${index}`, local(2026, 8, index + 1), [logged]);
        row.data.exercises = [{ name, exerciseId, sets: [logged], note: null }];
        return row;
      }),
    ).flatMap((event) => event.achievements);

  it('the same weight typed and worked out', () => {
    const typed = unitToKilograms(225, 'lbs');
    const suggested = unitToKilograms(220, 'lbs') + unitToKilograms(5, 'lbs');
    expect(typed).not.toBe(suggested);
    expect(after([set(typed, 5), set(suggested, 5)])).toEqual([]);
    expect(after([set(suggested, 5), set(typed, 5)])).toEqual([]);
  });

  it('more weight × reps without a best', () => {
    expect(after([set(100, 5), set(70, 8)])).toEqual([]);
    // One more rep at the same weight raises the estimated max.
    expect(after([set(100, 5), set(100, 6)]).map((record) => record.type)).toEqual(['estimatedOneRepMax']);
  });

  it('two sets with the same estimated max', () => {
    const types = after([set(80, 10), set(100, 2)]).map((record) => record.type);
    expect(types).not.toContain('estimatedOneRepMax');
    expect(types).toContain('heaviestWeight');
  });

  it('unassisted reps done before any assistance', () => {
    const pullUps = (...sets: LoggedSet[]) => after(sets, 'Pull-ups', 'builtin:pull-ups');
    expect(pullUps(set(0, 5), set(-20, 8), set(0, 5))).toEqual([]);
    expect(pullUps(set(10, 5), set(-20, 8), set(0, 5))).toEqual([]);
    // Reps never done without help before are still one.
    expect(pullUps(set(0, 5), set(-20, 8), set(0, 8))).toContainEqual(
      expect.objectContaining({ type: 'repBest', value: 0, previousValue: -20 }),
    );
  });
});

describe('a damaged row', () => {
  it('dated in the wrong century does not draw a bar for every week since', () => {
    const now = local(2026, 12, 10);
    const weeks = weeklyTraining(catalog, [session('old', local(26 + 1000, 1, 5), [set(60, 5)]), session('new', local(2026, 12, 1), [set(60, 5)])], 1, { now });
    expect(weeks).toHaveLength(2);
    expect(weeks[0].workouts).toBe(1);
  });

  it('with an endless block stops at the longest block the app reads', () => {
    const block = { id: 'block', split_id: 'active', planned_week_count: 5_000_000, deleted_at: null } as BlockRow;
    const data = { weeks: {} } as unknown as AccountData;
    expect(plannedWeeks(data, block)).toHaveLength(520);
    const [stats] = blockStatistics(catalog, data, [], [block], () => [], []);
    expect(stats.weeks).toHaveLength(520);
  });
});

describe('exercise progress', () => {
  it('returns one chronological point per matching workout', () => {
    const progress = exerciseProgress(
      catalog,
      [session('new', local(2026, 8, 8), [set(90, 5), set(0, 0)]), session('old', local(2026, 8, 1), [set(80, 5)])],
      bench,
      'bestWeight',
    );
    expect(progress.points.map((point) => point.session.id)).toEqual(['old', 'new']);
    expect(progress.currentValue).toBe(90);
    expect(progress.change).toBe(10);
  });

  it('handles empty and single-point trends without invented change', () => {
    const empty = exerciseProgress(catalog, [], bench, 'bestWeight');
    expect(empty.points).toEqual([]);
    expect(empty.change).toBeNull();
    const single = exerciseProgress(catalog, [session('only', local(2026, 8, 1), [set(80, 5)])], bench, 'bestWeight');
    expect(single.currentValue).toBe(80);
    expect(single.change).toBeNull();
  });

  it('omits estimated 1RM points when no set is valid for estimation', () => {
    const progress = exerciseProgress(catalog, [session('invalid', local(2026, 8, 1), [set(100, 25), set(0, 5)])], bench, 'estimatedOneRepMax');
    expect(progress.points).toEqual([]);
  });
});

describe('lift summaries', () => {
  const workout = (id: string, date: Date, lifts: [name: string, exerciseId: string][]) => {
    const row = session(id, date, []);
    row.data.exercises = lifts.map(([name, exerciseId]) => ({ name, exerciseId, sets: [set(60, 5)], note: null }));
    return row;
  };
  const squat: [string, string] = ['Squat', 'builtin:squat'];
  const calves: [string, string] = ['Calf Raise', 'builtin:calf-raise'];
  const press: [string, string] = ['Bench Press', bench];
  const curl: [string, string] = ['Bicep Curl', 'builtin:bicep-curl'];
  const names = (sessions: SessionRow[]) => liftSummaries(catalog, sessions, 'bestWeight').map((lift) => lift.exerciseName);

  it('list the last workout first, in the order it was done', () => {
    const legs = workout('legs', local(2026, 8, 5), [squat, calves]);
    const push = workout('push', local(2026, 8, 8), [press, curl]);
    expect(names([legs, push])).toEqual(['Bench Press', 'Bicep Curl', 'Squat', 'Calf Raise']);
    // A lift in both is placed by the later one.
    expect(names([legs, workout('push', local(2026, 8, 8), [press, calves])])).toEqual(['Bench Press', 'Calf Raise', 'Squat']);
  });

  it('keep two workouts of one day apart', () => {
    const morning = workout('a', new Date(2026, 7, 8, 7), [squat, calves]);
    const evening = workout('b', new Date(2026, 7, 8, 19), [press, curl]);
    expect(names([evening, morning])).toEqual(['Bench Press', 'Bicep Curl', 'Squat', 'Calf Raise']);
  });
});

describe('week streak', () => {
  it('counts back through weeks with a workout and stops at the first gap', () => {
    // Thursday 10 December 2026, weeks starting Monday.
    const now = new Date(2026, 11, 10, 12);
    const sessions = [local(2026, 12, 8), local(2026, 12, 1), local(2026, 11, 25), local(2026, 11, 10)].map((date, index) =>
      session(`s${index}`, date, [set(80, 5)]),
    );
    expect(weekStreak(sessions, 1, now)).toBe(3);
    expect(weekStreak([], 1, now)).toBe(0);
  });
});
