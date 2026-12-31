import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { authMessage, MIN_PASSWORD } from '../auth/form';
import { defaultSplitId, initialRevision, lazyWeekId, legacyBlockId, legacyWeekId, progressId } from '../lib/ids';
import { SCHEMA_HEADER, supabase } from '../lib/supabase';
import {
  ChangedElsewhere,
  createBlock,
  createCustomExercise,
  createPlan,
  createSplit,
  deleteBlock,
  deletePlan,
  deleteSession,
  deleteSplit,
  duplicatePlan,
  mergeExercise,
  messageOf,
  renameExercise,
  renameSplit,
  reorderBlocks,
  reorderPlans,
  setActiveSplit,
  updateBlock,
  updatePlan,
  updateSession,
  UserError,
  WorkoutChanged,
} from './mutations';
import { draftOf, templatesOf } from './planDraft';
import {
  activeSplitId,
  blocksOf,
  catalogOf,
  completedSessions,
  liveSplits,
  openDrafts,
  plansOf,
  progressOf,
  setsDone,
  unfinishedWorkouts,
  weeksOf,
} from './selectors';
import { durationOf } from '../screens/describe';
import { firstMissingWeight, loggedExercises, needsWeight, savedDuration, shownMinutes, withAddedSet, type DraftExercise } from './sessionDraft';
import { getState, openAccount, refresh, type AccountData } from './store';
import type { BlockRow, ExerciseDefinitionRow, PlanRow, SessionRow, SplitRow, TableName } from './types';

/**
 * Runs every write against a real server: a local Supabase stack built from
 * the app's migrations (`scripts/local-supabase.sh`). Skipped unless the
 * client is pointed at one, so it can never touch the production project.
 *
 * `.env.local` holds its URL and key; `npm test` then includes this file.
 */
const url: string = import.meta.env.VITE_SUPABASE_URL ?? '';
const local = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);
// A local URL with nothing listening (the stack is stopped) skips too.
const reachable =
  local &&
  (await fetch(`${url}/auth/v1/health`, { signal: AbortSignal.timeout(2000) }).then(
    (response) => response.status < 500,
    () => false,
  ));

const PASSWORD = 'correct-horse-battery';
const data = () => getState().data;
const live = <R extends { deleted_at: string | null }>(rows: Record<string, R>) =>
  Object.values(rows).filter((row) => row.deleted_at === null);

/** The rules the app checks before it accepts an account's rows (`TrainingBlockGraph.validate`). */
function expectValidGraph(account: AccountData) {
  for (const split of live(account.splits)) {
    expect(blocksOf(account, split.id).length, `split ${split.name} has a block`).toBeGreaterThan(0);
  }
  for (const block of live(account.blocks)) {
    const weeks = weeksOf(account, block.id);
    expect(weeks.length, `block ${block.name} has a week`).toBeGreaterThan(0);
    expect(new Set(weeks.map((week) => week.number)).size).toBe(weeks.length);
    expect(account.splits[block.split_id]?.deleted_at).toBeNull();
  }
  for (const plan of live(account.plans)) {
    const progress = progressOf(account, plan.id);
    expect(progress, `plan ${plan.name} has progress`).toBeDefined();
    expect(progress!.id).toBe(progressId(plan.split_id, plan.id));
    expect(progress!.available_week_ids).toContain(progress!.active_week_id);
    for (const id of progress!.available_week_ids ?? []) {
      expect(account.weeks[id]?.deleted_at).toBeNull();
      expect(account.weeks[id]?.split_id).toBe(plan.split_id);
    }
    for (const exercise of plan.data.exercises) {
      expect(Number.isInteger(exercise.sets)).toBe(true);
      expect(typeof exercise.exerciseId).toBe('string');
      for (const target of exercise.setTargets ?? []) {
        expect(Number.isInteger(target.reps)).toBe(true);
        expect(target.rpe === null || Number.isInteger(target.rpe)).toBe(true);
      }
    }
  }
  for (const session of live(account.sessions)) {
    expect(session.data.trainingSchemaVersion).toBe(1);
    expect(session.data.weekNumber).toBe(session.week_number);
    if (session.training_week_id) expect(account.weeks[session.training_week_id]?.number).toBe(session.week_number);
    for (const exercise of session.data.exercises) {
      for (const set of exercise.sets) expect(Number.isInteger(set.reps)).toBe(true);
    }
  }
}

describe.skipIf(!reachable)('an account on a real server', () => {
  let userId = '';
  const email = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;

  beforeAll(async () => {
    const { data: signUp, error } = await supabase.auth.signUp({ email, password: PASSWORD });
    if (error || !signUp.session) throw error ?? new Error('Sign-up needs email confirmation turned off locally.');
    userId = signUp.session.user.id;
    await openAccount(userId, email);
  });

  it('gives a new account the workspace the app would', () => {
    expect(getState().phase).toBe('ready');
    const splits = liveSplits(data());
    expect(splits.map((split) => [split.id, split.name])).toEqual([[defaultSplitId(userId), 'My Split']]);
    const [block] = blocksOf(data(), splits[0].id);
    expect(block.id).toBe(legacyBlockId(splits[0].id));
    expect(block.planned_week_count).toBe(1);
    expect(block.planned_week_count_updated_at).toBeNull();
    expect(weeksOf(data(), block.id).map((week) => week.id)).toEqual([legacyWeekId(splits[0].id, 1)]);
    expect(activeSplitId(data())).toBe(splits[0].id);
    expectValidGraph(data());
  });

  it('asks for the password length the server does, and says so when it refuses one', async () => {
    const { error } = await supabase.auth.updateUser({ password: 'a1-'.padEnd(MIN_PASSWORD - 1, 'x') });
    expect(authMessage(error)).toBe(`Use at least ${MIN_PASSWORD} characters.`);
    const { error: longer } = await supabase.auth.updateUser({ password: 'a1-'.padEnd(MIN_PASSWORD, 'x') });
    expect(longer).toBeNull();
    await supabase.auth.updateUser({ password: PASSWORD });
  });

  it('opens the same account again without changing it', async () => {
    const before = JSON.stringify(data());
    await openAccount(userId, email);
    expect(getState().phase).toBe('ready');
    expect(JSON.stringify(data())).toBe(before);
  });

  it('creates plans, raising the first block to its default length', async () => {
    const splitId = activeSplitId(data())!;
    const id = await createPlan(splitId, {
      name: ' Push ',
      color: 0xffe2828b,
      exercises: [
        {
          name: 'Bench Press',
          exerciseId: 'builtin:bench-press',
          sets: 3,
          setTargets: [
            { reps: 8, weight: 60, rpe: null },
            { reps: 8, weight: 62.5, rpe: 8 },
            { reps: 6, weight: 65, rpe: 9 },
          ],
          note: '  pause on the chest ',
        },
        { name: 'Landmine Twist', exerciseId: null, sets: 2, setTargets: [{ reps: 12, weight: 0, rpe: null }, { reps: 12, weight: 0, rpe: null }], note: null },
      ],
    });
    const plan = data().plans[id];
    expect(plan.name).toBe('Push');
    expect(plan.data.exercises[0].note).toBe('pause on the chest');
    expect(plan.data.position).toBeNull();
    const [block] = blocksOf(data(), splitId);
    expect(block.planned_week_count).toBe(4);
    expect(block.planned_week_count_updated_at).not.toBeNull();
    const progress = progressOf(data(), id)!;
    expect(progress.active_week_id).toBe(legacyWeekId(splitId, 1));
    expect(progress.revision).not.toBe(initialRevision(splitId, id));
    // A movement the catalog did not know is recorded under the identity its name gives.
    const unknown = plan.data.exercises[1].exerciseId!;
    expect(data().exercises[unknown]?.data.name).toBe('Landmine Twist');
    expect(catalogOf(data()).label('whatever', unknown)).toBe('Landmine Twist');

    const second = await createPlan(splitId, { name: 'Pull', color: null, exercises: plan.data.exercises }, { blockId: block.id, number: 3 });
    expect(progressOf(data(), second)!.active_week_id).toBe(lazyWeekId(splitId, block.id, 3));
    expect(weeksOf(data(), block.id).map((week) => week.number)).toEqual([1, 3]);
    expectValidGraph(data());
  });

  it('edits, duplicates and reorders plans', async () => {
    const splitId = activeSplitId(data())!;
    const [push, pull] = plansOf(data(), splitId);
    await updatePlan(push.id, {
      name: 'Push A',
      color: null,
      exercises: [{ ...push.data.exercises[0], setTargets: [{ reps: 5, weight: 70, rpe: null }], sets: 1 }],
    });
    expect(data().plans[push.id].name).toBe('Push A');
    expect(data().plans[push.id].data.exercises).toHaveLength(1);
    expect(data().plans[push.id].data.exercises[0].sets).toBe(1);
    expect(data().plans[push.id].plan_color).toBeNull();

    const copy = await duplicatePlan(pull.id);
    expect(data().plans[copy].name).toBe('Pull copy');
    await reorderPlans(splitId, [copy, push.id, pull.id]);
    expect(plansOf(data(), splitId).map((plan) => plan.id)).toEqual([copy, push.id, pull.id]);
    expect(plansOf(data(), splitId).map((plan) => plan.data.position)).toEqual([0, 1, 2]);

    await deletePlan(copy);
    expect(plansOf(data(), splitId).map((plan) => plan.id)).toEqual([push.id, pull.id]);
    expect(Object.values(data().progress).find((row) => row.plan_id === copy)?.deleted_at).not.toBeNull();
    expectValidGraph(data());
  });

  it('keeps the settings the app stores inside exercises when a plan is saved here', async () => {
    const splitId = activeSplitId(data())!;
    const [push] = plansOf(data(), splitId);
    const before = push.data;
    const [bench] = before.exercises;
    const fromPhone = {
      ...before,
      exercises: [
        {
          ...bench,
          sets: 2,
          setTargets: [
            { reps: 8, weight: 60, rpe: null, repsMin: 8, repsMax: 12 },
            { reps: 8, weight: 60, rpe: null, repsMin: 8, repsMax: 12, somethingNewer: true },
          ],
          prescription: '2 x 8-12',
          effort: 'RIR 2',
          rest: '2-3 min',
          supersetGroup: 'A',
          progression: { model: 'double', increment: 2.5, repsMin: 8, repsMax: 12, backoffPercent: 10 },
          loadMode: 'added',
          somethingNewer: { kept: true },
        },
      ],
      blockPrograms: { 'some-block': { weeks: { 1: { load: 0.9 } } } },
    };
    const { error } = await supabase
      .from('workout_plans')
      .update({ data: fromPhone, updated_at: new Date().toISOString() })
      .eq('id', push.id);
    expect(error).toBeNull();
    await refresh();

    // Renamed the way the editor saves it.
    const draft = draftOf(data().plans[push.id]);
    await updatePlan(push.id, { name: 'Push B', color: null, exercises: templatesOf(draft) });
    const saved = data().plans[push.id];
    expect(saved.name).toBe('Push B');
    expect(saved.data.exercises).toEqual(fromPhone.exercises);
    expect(saved.data.blockPrograms).toEqual(fromPhone.blockPrograms);

    const copy = await duplicatePlan(push.id);
    expect(data().plans[copy].data.exercises).toEqual(fromPhone.exercises);
    expect(data().plans[copy].data.blockPrograms).toEqual(fromPhone.blockPrograms);
    await deletePlan(copy);

    await updatePlan(push.id, { name: push.name, color: null, exercises: before.exercises });
    expectValidGraph(data());
  });

  it('says plainly when a plan is larger than the server stores, and leaves the stored one alone', async () => {
    const [push] = plansOf(data(), activeSplitId(data())!);
    const [bench] = push.data.exercises;
    const error = await updatePlan(push.id, { name: push.name, color: null, exercises: [{ ...bench, note: 'x'.repeat(1_100_000) }] }).then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(messageOf(error)).toMatch(/^This was not saved: it is larger than the 1 MB/);
    await refresh();
    expect(data().plans[push.id].data).toEqual(push.data);
  });

  it('manages blocks within the rules the server enforces', async () => {
    const splitId = activeSplitId(data())!;
    const [first] = blocksOf(data(), splitId);
    const id = await createBlock(splitId, 'Deload', 2);
    expect(blocksOf(data(), splitId).map((block) => block.name)).toEqual(['Block 1', 'Deload']);
    expect(weeksOf(data(), id).map((week) => week.id)).toEqual([lazyWeekId(splitId, id, 1)]);

    await updateBlock(id, 'Deload week', 2);
    expect(data().blocks[id].name).toBe('Deload week');
    await updateBlock(id, 'Deload week', 6);
    expect(data().blocks[id].planned_week_count).toBe(6);
    // Week 3 of the first block is in use by a plan.
    await expect(updateBlock(first.id, first.name, 2)).rejects.toBeInstanceOf(UserError);
    await updateBlock(first.id, first.name, 3);
    expect(data().blocks[first.id].planned_week_count).toBe(3);

    await reorderBlocks(splitId, [id, first.id]);
    expect(blocksOf(data(), splitId).map((block) => block.id)).toEqual([id, first.id]);
    await expect(deleteBlock(first.id)).rejects.toBeInstanceOf(UserError);
    await deleteBlock(id);
    expect(blocksOf(data(), splitId).map((block) => block.id)).toEqual([first.id]);
    expect(weeksOf(data(), id)).toEqual([]);
    expectValidGraph(data());
  });

  it('corrects and deletes a workout logged by the app', async () => {
    const splitId = activeSplitId(data())!;
    const [push] = plansOf(data(), splitId);
    const weekId = progressOf(data(), push.id)!.active_week_id;
    const id = crypto.randomUUID();
    const row = {
      id,
      user_id: userId,
      split_id: splitId,
      plan_id: push.id,
      training_week_id: weekId,
      plan_name: 'Push A',
      week_number: 1,
      date: '2026-12-01T17:30:00.000Z',
      data: {
        trainingSchemaVersion: 1,
        trainingWeekId: weekId,
        completionTransition: null,
        id,
        date: '2026-12-01T18:30:00.000',
        planName: 'Push A',
        planId: push.id,
        weekNumber: 1,
        exercises: [
          {
            name: 'Bench Press',
            exerciseId: 'builtin:bench-press',
            sets: [{ reps: 5, weight: 70, rpe: null, note: null, done: true }],
            note: null,
            unperformed: [{ reps: 5, weight: 70, rpe: null, note: null, done: false }],
            supersetGroup: 'A',
          },
        ],
        updatedAt: '2026-12-01T18:20:00.000Z',
        deletedAt: null,
        splitId,
        isCompleted: true,
        startedAt: '2026-12-01T18:30:00.000',
        timerStartedAt: null,
        durationSeconds: 2700,
        planExerciseIds: ['builtin:bench-press'],
        somethingNewer: { kept: true },
      },
      updated_at: '2026-12-01T18:20:00.000Z',
      deleted_at: null,
    };
    const { error } = await supabase.from('workout_sessions').insert(row);
    expect(error).toBeNull();
    await refresh();
    expect(completedSessions(data(), splitId).map((session) => session.id)).toEqual([id]);

    const session = data().sessions[id];
    await updateSession(id, {
      exercises: [{ ...session.data.exercises[0], sets: [{ reps: 6, weight: 72.5, rpe: 8, note: ' felt easy ' }] }],
      date: new Date(2026, 11, 2, 7, 15, 0),
      durationSeconds: 3000,
    });
    const saved = data().sessions[id];
    expect(saved.data.exercises[0].sets).toEqual([{ reps: 6, weight: 72.5, rpe: 8, note: 'felt easy' }]);
    expect(saved.data.date).toBe('2026-12-02T07:15:00.000');
    expect(saved.data.startedAt).toBe('2026-12-02T07:15:00.000');
    expect(new Date(saved.date).getTime()).toBe(new Date(2026, 11, 2, 7, 15, 0).getTime());
    expect(saved.data.durationSeconds).toBe(3000);
    // What this client does not know about stays as the app stored it.
    expect(saved.data.somethingNewer).toEqual({ kept: true });
    expect(saved.data.planExerciseIds).toEqual(['builtin:bench-press']);
    expect(saved.data.exercises[0].unperformed).toEqual([{ reps: 5, weight: 70, rpe: null, note: null, done: false }]);
    expect(saved.data.exercises[0].supersetGroup).toBe('A');
    expect(saved.training_week_id).toBe(weekId);

    // A set added later is the one left for next time, which must not stay stored as well.
    await updateSession(id, {
      exercises: loggedExercises([withAddedSet(saved.data.exercises[0], 8, false)]),
      date: new Date(2026, 11, 2, 7, 15, 0),
      durationSeconds: 3000,
    });
    const [added] = data().sessions[id].data.exercises;
    expect(added.sets.map((set) => [set.reps, set.weight])).toEqual([[6, 72.5], [5, 70]]);
    expect(added.unperformed).toBeUndefined();
    expect(added.supersetGroup).toBe('A');
    expectValidGraph(data());

    await deleteSession(id);
    expect(completedSessions(data(), splitId)).toEqual([]);
    expect(data().sessions[id].deleted_at).not.toBeNull();
  });

  it('corrects a workout finished without its timer, which still has no start and no duration', async () => {
    const splitId = activeSplitId(data())!;
    const [push] = plansOf(data(), splitId);
    const weekId = progressOf(data(), push.id)!.active_week_id;
    const id = crypto.randomUUID();
    const row = (isCompleted: boolean, done: boolean) => ({
      id, user_id: userId, split_id: splitId, plan_id: push.id, training_week_id: weekId, plan_name: push.name, week_number: 1,
      date: '2026-12-01T17:30:00.000Z',
      data: {
        trainingSchemaVersion: 1, trainingWeekId: weekId, completionTransition: null, id, date: '2026-12-01T18:30:00.000',
        planName: push.name, planId: push.id, weekNumber: 1,
        exercises: [{ name: 'Bench Press', exerciseId: 'builtin:bench-press', sets: [{ reps: 5, weight: 70, rpe: null, note: null, done }], note: null }],
        updatedAt: null, deletedAt: null, splitId, isCompleted, startedAt: null, timerStartedAt: null, durationSeconds: null, planExerciseIds: null,
      },
      updated_at: new Date().toISOString(), deleted_at: null,
    });
    const sync = async (...state: [isCompleted: boolean, done: boolean]) => {
      expect((await supabase.from('workout_sessions').upsert(row(...state))).error).toBeNull();
      await refresh();
    };
    await sync(false, false);
    expect(openDrafts(data(), splitId)).toEqual([]);
    await sync(false, true);
    expect(openDrafts(data(), splitId).map((session) => session.id)).toEqual([id]);
    await sync(true, true);
    expect(openDrafts(data(), splitId)).toEqual([]);

    const opened = data().sessions[id];
    await updateSession(id, {
      exercises: opened.data.exercises,
      date: new Date(2026, 11, 2, 7, 15, 0),
      durationSeconds: savedDuration(shownMinutes(durationOf(opened)), durationOf(opened)),
    });
    const { data: saved } = await supabase.from('workout_sessions').select('data').eq('user_id', userId).eq('id', id).single();
    expect(saved!.data).toMatchObject({ date: '2026-12-02T07:15:00.000', startedAt: null, durationSeconds: null });
    await deleteSession(id);
  });

  it('saves an exercise added to a workout with a number for every weight', async () => {
    const splitId = activeSplitId(data())!;
    const id = crypto.randomUUID();
    const row = {
      id, user_id: userId, split_id: splitId, plan_id: null, training_week_id: null, plan_name: 'Push A', week_number: 1,
      date: '2026-12-01T17:30:00.000Z',
      data: {
        trainingSchemaVersion: 1, trainingWeekId: null, completionTransition: null, id, date: '2026-12-01T18:30:00.000', planName: 'Push A',
        planId: null, weekNumber: 1,
        exercises: [{ name: 'Bench Press', exerciseId: 'builtin:bench-press', sets: [{ reps: 5, weight: 70, rpe: null, note: null }], note: null }],
        updatedAt: null, deletedAt: null, splitId, isCompleted: true, startedAt: null, timerStartedAt: null, durationSeconds: null, planExerciseIds: null,
      },
      updated_at: '2026-12-01T18:30:00.000Z', deleted_at: null,
    };
    expect((await supabase.from('workout_sessions').insert(row)).error).toBeNull();
    await refresh();

    const opened = data().sessions[id];
    const catalog = catalogOf(data());
    const asks = (exercise: DraftExercise) => needsWeight(catalog, exercise, []);
    const add = (name: string, exerciseId: string) => {
      const added: DraftExercise = { name, exerciseId, note: null, sets: [] };
      return withAddedSet(added, 8, asks(added));
    };
    const squat = add('Squat', 'builtin:squat');
    const pullUps = add('Pull-ups', 'builtin:pull-ups');
    const draft = [...opened.data.exercises, squat, pullUps];
    expect(squat.sets[0].weight).toBeNull();
    expect(firstMissingWeight(draft, asks)).toEqual({ exercise: 1, set: 0 });
    squat.sets = [{ ...squat.sets[0], weight: 62.5 }, { ...squat.sets[0], reps: 0 }];
    expect(firstMissingWeight(draft, asks)).toBeNull();
    await updateSession(id, { exercises: loggedExercises(draft), date: new Date(2026, 11, 1, 18, 30), durationSeconds: null });

    const { data: saved } = await supabase.from('workout_sessions').select('data').eq('user_id', userId).eq('id', id).single();
    const weights = (saved!.data as SessionRow['data']).exercises.map((exercise) => exercise.sets.map((set) => set.weight));
    expect(weights).toEqual([[70], [62.5, 0], [0]]);
    await deleteSession(id);
  });

  it('keeps a newer edit from another device', async () => {
    const splitId = activeSplitId(data())!;
    const [push] = plansOf(data(), splitId);
    // A phone renames the plan now; this tab's edit carries an earlier time.
    const { error } = await supabase
      .from('workout_plans')
      .update({ name: 'Phone name', data: { ...push.data, name: 'Phone name' }, updated_at: new Date().toISOString() })
      .eq('id', push.id);
    expect(error).toBeNull();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() - 60000);
    try {
      await expect(
        updatePlan(push.id, { name: 'Web name', color: null, exercises: push.data.exercises }),
      ).rejects.toBeInstanceOf(UserError);
    } finally {
      clock.mockRestore();
    }
    expect(data().plans[push.id].name).toBe('Phone name');
  });

  describe('an editor that another device got ahead of', () => {
    /** Another device's edit: it reaches the server, and this tab has not read it. */
    const fromPhone = async (table: TableName, id: string, patch: Record<string, unknown>) => {
      const { data: rows, error } = await supabase
        .from(table)
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('id', id)
        .select();
      expect(error).toBeNull();
      expect(rows).toHaveLength(1);
    };
    const storedRow = async (table: TableName, id: string) =>
      (await supabase.from(table).select('*').eq('user_id', userId).eq('id', id).single()).data;
    const refused = async (save: Promise<unknown>): Promise<ChangedElsewhere> => {
      const error = await save.then(
        () => null,
        (reason: unknown) => reason,
      );
      expect(error).toBeInstanceOf(ChangedElsewhere);
      return error as ChangedElsewhere;
    };
    const sets = (weight: number) => [{ name: 'Bench Press', exerciseId: 'builtin:bench-press', sets: 1, setTargets: [{ reps: 5, weight, rpe: null }], note: null }];
    let splitId = '';
    let plan: PlanRow;

    beforeEach(async () => {
      splitId = activeSplitId(data())!;
      const id = await createPlan(splitId, { name: 'Mine', color: null, exercises: sets(50) });
      plan = data().plans[id];
    });
    afterEach(() => deletePlan(plan.id));

    it('asks before it replaces a plan, and again about a later version', async () => {
      await fromPhone('workout_plans', plan.id, { name: 'Theirs', data: { ...plan.data, name: 'Theirs', exercises: sets(60) } });
      const draft = { name: 'Mine too', color: null, exercises: sets(70) };
      const { stored } = await refused(updatePlan(plan.id, draft, plan));
      expect((stored as PlanRow).name).toBe('Theirs');
      expect((await storedRow('workout_plans', plan.id)).name).toBe('Theirs');

      await fromPhone('workout_plans', plan.id, { name: 'Theirs again' });
      const later = await refused(updatePlan(plan.id, draft, stored as PlanRow));
      const saved = await updatePlan(plan.id, draft, later.stored as PlanRow);
      expect(saved.name).toBe('Mine too');
      expect(saved.data.exercises).toEqual(sets(70));
      // The next save starts from the one just made.
      expect((await updatePlan(plan.id, { ...draft, name: 'Mine three' }, saved)).name).toBe('Mine three');
    });

    it('keeps what a phone changed outside the edit, without a question', async () => {
      const programs = { [blocksOf(data(), splitId)[0].id]: { weeks: { 1: { load: 0.9 } } } };
      await fromPhone('workout_plans', plan.id, { data: { ...plan.data, position: 7, blockPrograms: programs } });
      const saved = await updatePlan(plan.id, { name: 'Mine too', color: null, exercises: sets(70) }, plan);
      expect(saved).toMatchObject({ name: 'Mine too', data: { position: 7, blockPrograms: programs } });
    });

    it('leaves a plan’s exercises alone when it only moves the plan', async () => {
      await fromPhone('workout_plans', plan.id, { data: { ...plan.data, exercises: sets(60) } });
      const order = plansOf(data(), splitId).map((entry) => entry.id);
      await reorderPlans(splitId, [plan.id, ...order.filter((id) => id !== plan.id)]);
      expect(data().plans[plan.id].data).toMatchObject({ position: 0, exercises: sets(60) });
    });

    it('says a plan was deleted, and saves it as one new plan however often it is tried', async () => {
      const now = new Date().toISOString();
      await fromPhone('workout_plans', plan.id, { deleted_at: now, data: { ...plan.data, deletedAt: now } });
      const draft = { name: 'Kept', color: null, exercises: sets(70) };
      expect((await refused(updatePlan(plan.id, draft, plan))).stored).toBeNull();
      const id = crypto.randomUUID();
      await createPlan(splitId, draft, null, null, id);
      await createPlan(splitId, draft, null, null, id);
      expect(plansOf(data(), splitId).filter((entry) => entry.name === 'Kept')).toHaveLength(1);
      expectValidGraph(data());
      await deletePlan(id);
    });

    it('does not take its own save for another device’s when the answer was lost', async () => {
      const real = globalThis.fetch;
      const lost = vi.fn(async (...args: Parameters<typeof fetch>) => {
        await real(...args);
        throw new TypeError('Failed to fetch');
      });
      vi.stubGlobal('fetch', lost);
      try {
        await expect(updatePlan(plan.id, { name: 'Sent', color: null, exercises: sets(70) }, plan)).rejects.toThrow();
      } finally {
        vi.stubGlobal('fetch', real);
      }
      expect((await storedRow('workout_plans', plan.id)).name).toBe('Sent');
      const saved = await updatePlan(plan.id, { name: 'Sent, then changed', color: null, exercises: sets(70) }, plan);
      expect(saved.name).toBe('Sent, then changed');
    });

    it('wins with a computer clock that is behind, once the person agreed', async () => {
      const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() - 3600000);
      try {
        await fromPhone('workout_plans', plan.id, { name: 'Theirs' });
        const { stored } = await refused(updatePlan(plan.id, { name: 'Mine too', color: null, exercises: sets(70) }, plan));
        const saved = await updatePlan(plan.id, { name: 'Mine too', color: null, exercises: sets(70) }, stored as PlanRow);
        expect(saved.name).toBe('Mine too');
      } finally {
        clock.mockRestore();
      }
    });

    it('asks before it replaces a workout, and says when one was deleted', async () => {
      const id = crypto.randomUUID();
      const weekId = progressOf(data(), plan.id)!.active_week_id;
      const logged = (weight: number) => [{ name: 'Bench Press', exerciseId: 'builtin:bench-press', sets: [{ reps: 5, weight, rpe: null, note: null }], note: null }];
      const body = {
        trainingSchemaVersion: 1, trainingWeekId: weekId, completionTransition: null, id, date: '2026-12-01T18:30:00.000', planName: 'Mine', planId: plan.id,
        weekNumber: 1, exercises: logged(50), updatedAt: null, deletedAt: null, splitId, isCompleted: true, startedAt: null, timerStartedAt: null,
        durationSeconds: 60, planExerciseIds: null,
      };
      const { error } = await supabase.from('workout_sessions').insert({
        id, user_id: userId, split_id: splitId, plan_id: plan.id, training_week_id: weekId, plan_name: 'Mine', week_number: 1,
        date: '2026-12-01T17:30:00.000Z', data: body, updated_at: new Date().toISOString(), deleted_at: null,
      });
      expect(error).toBeNull();
      await refresh();
      const opened = data().sessions[id];
      const edit = { exercises: logged(70), date: new Date(2026, 11, 1, 18, 30), durationSeconds: 60 };

      await fromPhone('workout_sessions', id, { data: { ...body, exercises: logged(60) } });
      const { stored } = await refused(updateSession(id, edit, opened));
      expect((stored as SessionRow).data.exercises[0].sets[0].weight).toBe(60);
      expect((await storedRow('workout_sessions', id)).data.exercises[0].sets[0].weight).toBe(60);
      const saved = await updateSession(id, edit, stored as SessionRow);
      expect(saved.data.exercises[0].sets[0].weight).toBe(70);

      const now = new Date().toISOString();
      await fromPhone('workout_sessions', id, { deleted_at: now });
      expect((await refused(updateSession(id, { ...edit, durationSeconds: 90 }, saved))).stored).toBeNull();
    });

    it('asks before it replaces a split’s name', async () => {
      const opened = data().splits[splitId];
      await fromPhone('splits', splitId, { name: 'Theirs' });
      const { stored } = await refused(renameSplit(splitId, 'Mine', opened));
      expect((await storedRow('splits', splitId)).name).toBe('Theirs');
      await renameSplit(splitId, opened.name, stored as SplitRow);
      expect(data().splits[splitId].name).toBe(opened.name);
    });

    it('asks about a block only when both changed the same thing', async () => {
      const id = await createBlock(splitId, 'Build', 4);
      const opened = data().blocks[id];
      const now = new Date().toISOString();
      await fromPhone('training_blocks', id, { planned_week_count: 6, planned_week_count_updated_at: now });
      // Only the name was changed here: the phone's length stays.
      await updateBlock(id, 'Build up', 4, opened);
      expect(data().blocks[id]).toMatchObject({ name: 'Build up', planned_week_count: 6 });

      const second = data().blocks[id];
      await fromPhone('training_blocks', id, { name: 'Theirs', planned_week_count: 7, planned_week_count_updated_at: new Date().toISOString() });
      const { stored } = await refused(updateBlock(id, 'Mine', 6, second));
      await updateBlock(id, 'Mine', 6, second, stored as BlockRow);
      expect(data().blocks[id]).toMatchObject({ name: 'Mine', planned_week_count: 7 });
      await deleteBlock(id);
    });

    it('asks before it replaces an exercise’s name, stored before or not', async () => {
      const [entry] = catalogOf(data()).active.filter((known) => known.builtIn && !known.stored);
      const row = { id: entry.id, user_id: userId, data: { id: entry.id, name: 'Theirs', aliases: [], category: entry.category, builtIn: true, mergedIntoId: null } };
      await supabase.from('exercise_definitions').insert({ ...row, updated_at: new Date().toISOString() });
      const { stored } = await refused(renameExercise(entry.id, 'Mine', null));
      await renameExercise(entry.id, 'Mine', stored as ExerciseDefinitionRow);
      const mine = data().exercises[entry.id];
      expect(mine.data.name).toBe('Mine');
      expect(mine.data.aliases).toContain('Theirs');

      await fromPhone('exercise_definitions', entry.id, { data: { ...mine.data, name: 'Theirs again' } });
      await refused(renameExercise(entry.id, 'Mine once more', mine));
      expect((await storedRow('exercise_definitions', entry.id)).data.name).toBe('Theirs again');
      // One merged elsewhere is gone, not renamed.
      await fromPhone('exercise_definitions', entry.id, { data: { ...mine.data, mergedIntoId: 'builtin:bench-press' } });
      await expect(renameExercise(entry.id, 'Mine once more', mine)).rejects.toThrow('merged into another');
    });

    it('merges a movement under the name a phone just gave it', async () => {
      const custom = await createCustomExercise('Sled Drag');
      await fromPhone('exercise_definitions', custom.id, { data: { ...data().exercises[custom.id].data, name: 'Sled Pull' } });
      await mergeExercise(custom.id, 'builtin:bench-press');
      expect(data().exercises[custom.id].data).toMatchObject({ name: 'Sled Pull', mergedIntoId: 'builtin:bench-press' });
    });
  });

  describe('deleting a plan with a workout begun in it', () => {
    let splitId = '';
    let plan: PlanRow;
    const row = (done: number, { completed = false, started = true } = {}) => {
      const id = crypto.randomUUID();
      const weekId = progressOf(data(), plan.id)!.active_week_id;
      return {
        id,
        user_id: userId,
        split_id: splitId,
        plan_id: plan.id,
        training_week_id: weekId,
        plan_name: plan.name,
        week_number: 1,
        date: '2026-12-01T17:30:00.000Z',
        data: {
          trainingSchemaVersion: 1,
          trainingWeekId: weekId,
          completionTransition: null,
          id,
          date: '2026-12-01T18:30:00.000',
          planName: plan.name,
          planId: plan.id,
          weekNumber: 1,
          exercises: [
            {
              name: 'Bench Press',
              exerciseId: 'builtin:bench-press',
              sets: [0, 1, 2].map((at) => ({ reps: 5, weight: 70, rpe: null, note: null, done: at < done })),
              note: null,
            },
          ],
          updatedAt: '2026-12-01T18:30:00.000',
          deletedAt: null,
          splitId,
          isCompleted: completed,
          startedAt: started ? '2026-12-01T18:30:00.000' : null,
          timerStartedAt: null,
          durationSeconds: null,
          planExerciseIds: ['builtin:bench-press'],
        },
        updated_at: '2026-12-01T17:30:00.000Z',
        deleted_at: null,
      };
    };
    const onPhone = async (...rows: ReturnType<typeof row>[]) => {
      for (const one of rows) expect((await supabase.from('workout_sessions').upsert(one)).error).toBeNull();
    };
    const stored = async (id: string) =>
      (await supabase.from('workout_sessions').select('*').eq('user_id', userId).eq('id', id).single()).data as SessionRow;

    beforeEach(async () => {
      splitId = activeSplitId(data())!;
      const id = await createPlan(splitId, {
        name: 'Doomed',
        color: null,
        exercises: [{ name: 'Bench Press', exerciseId: 'builtin:bench-press', sets: 3, setTargets: null, note: null }],
      });
      plan = data().plans[id];
    });
    afterEach(async () => {
      await deletePlan(plan.id, unfinishedWorkouts(data(), plan.id));
    });

    it('discards the ones the person agreed to, and keeps what was logged', async () => {
      const [open, logged, onlyOpened] = [row(2), row(3, { completed: true }), row(0, { started: false })];
      await onPhone(open, logged, onlyOpened);
      await refresh();
      const asked = unfinishedWorkouts(data(), plan.id);
      expect(asked.map((session) => session.id)).toEqual([open.id]);
      expect(setsDone(asked[0])).toBe(2);

      await deletePlan(plan.id, asked);
      expect(data().plans[plan.id].deleted_at).not.toBeNull();
      expect((await stored(open.id)).deleted_at).not.toBeNull();
      expect((await stored(logged.id)).deleted_at).toBeNull();
      expect((await stored(onlyOpened.id)).deleted_at).toBeNull();
    });

    it('stops when a workout was begun or logged further since the question', async () => {
      const open = row(1);
      await onPhone(open);
      // Begun on the phone, and not read here yet.
      await expect(deletePlan(plan.id, unfinishedWorkouts(data(), plan.id))).rejects.toBeInstanceOf(WorkoutChanged);
      const asked = unfinishedWorkouts(data(), plan.id);
      expect(asked).toHaveLength(1);

      await onPhone({ ...open, data: { ...open.data, exercises: row(2).data.exercises }, updated_at: new Date().toISOString() });
      await expect(deletePlan(plan.id, asked)).rejects.toBeInstanceOf(WorkoutChanged);
      expect((await stored(open.id)).deleted_at).toBeNull();
      expect(data().plans[plan.id].deleted_at).toBeNull();
      expect(setsDone(unfinishedWorkouts(data(), plan.id)[0])).toBe(2);
    });

    it('keeps a workout the phone finished while the question was open', async () => {
      const open = row(2);
      await onPhone(open);
      await refresh();
      const asked = unfinishedWorkouts(data(), plan.id);
      await onPhone({ ...open, data: { ...open.data, isCompleted: true }, updated_at: new Date().toISOString() });
      await deletePlan(plan.id, asked);
      expect(data().plans[plan.id].deleted_at).not.toBeNull();
      expect((await stored(open.id)).deleted_at).toBeNull();
      await refresh();
      await deleteSession(open.id);
    });
  });

  it('renames and merges exercises with one row each', async () => {
    const custom = await createCustomExercise('  Cable   Y Raise ');
    expect(custom.name).toBe('Cable Y Raise');
    expect((await createCustomExercise('cable y raise')).id).toBe(custom.id);

    await renameExercise(custom.id, 'Y Raise');
    const catalog = catalogOf(data());
    expect(catalog.get(custom.id)?.name).toBe('Y Raise');
    expect(catalog.findByName('Cable Y Raise')?.id).toBe(custom.id);
    await expect(renameExercise(custom.id, 'Bench Press')).rejects.toBeInstanceOf(UserError);

    await renameExercise('builtin:bench-press', 'Barbell Bench');
    expect(data().exercises['builtin:bench-press'].data.builtIn).toBe(true);
    expect(catalogOf(data()).label('Bench Press', 'builtin:bench-press')).toBe('Barbell Bench');

    await mergeExercise(custom.id, 'builtin:lateral-raise');
    expect(catalogOf(data()).canonicalId(custom.id)).toBe('builtin:lateral-raise');
    expect(data().exercises[custom.id].data.name).toBe('Y Raise');
    await expect(mergeExercise('builtin:plank', 'builtin:bench-press')).rejects.toBeInstanceOf(UserError);
  });

  it('creates, renames, switches and deletes splits', async () => {
    const first = activeSplitId(data())!;
    const id = await createSplit('Upper Lower');
    expect(activeSplitId(data())).toBe(id);
    const [block] = blocksOf(data(), id);
    expect(block.planned_week_count).toBe(4);
    expect(weeksOf(data(), block.id)).toHaveLength(1);
    await expect(createSplit('upper lower')).rejects.toBeInstanceOf(UserError);

    await renameSplit(id, 'Upper / Lower');
    expect(data().splits[id].name).toBe('Upper / Lower');
    const plan = await createPlan(id, {
      name: 'Upper',
      color: null,
      exercises: [{ name: 'Pull-ups', exerciseId: 'builtin:pull-ups', sets: 1, setTargets: [{ reps: 8, weight: 0, rpe: null }], note: null }],
    });
    await setActiveSplit(first);
    expect(activeSplitId(data())).toBe(first);
    await setActiveSplit(id);

    // Deleting the active split moves the account to another one first.
    await deleteSplit(id);
    expect(liveSplits(data()).map((split) => split.id)).toEqual([first]);
    expect(activeSplitId(data())).toBe(first);
    expect(data().plans[plan].deleted_at).not.toBeNull();
    expect(data().blocks[block.id].deleted_at).not.toBeNull();
    await expect(deleteSplit(first)).rejects.toBeInstanceOf(UserError);
    expectValidGraph(data());
  });

  it('keeps working once a phone raises the account to level 5', async (context) => {
    const { error } = await supabase.rpc('activate_training_schema');
    // A server without the app's level 5 migration has nothing to raise to.
    if (error?.code === 'PT426') return context.skip();
    expect(error).toBeNull();
    const fenced = await supabase.from('splits').select('id').setHeader(SCHEMA_HEADER, '4');
    expect(fenced.error?.code).toBe('PT426');

    await openAccount(userId, email);
    expect(getState().phase).toBe('ready');
    const [plan] = plansOf(data(), activeSplitId(data())!);
    await updatePlan(plan.id, { name: 'Level 5', color: null, exercises: plan.data.exercises });
    expect(data().plans[plan.id].name).toBe('Level 5');
  });

  it('reads the same account from a fresh sign-in', async () => {
    const before = data();
    await openAccount(userId, email);
    expect(getState().phase).toBe('ready');
    expect(Object.keys(data().plans).sort()).toEqual(Object.keys(before.plans).sort());
    expect(liveSplits(data()).map((split) => split.name)).toEqual(['My Split']);
    expectValidGraph(data());
  });
});
