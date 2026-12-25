import { beforeAll, describe, expect, it, vi } from 'vitest';
import { authMessage, MIN_PASSWORD } from '../auth/form';
import { defaultSplitId, initialRevision, lazyWeekId, legacyBlockId, legacyWeekId, progressId } from '../lib/ids';
import { SCHEMA_HEADER, supabase } from '../lib/supabase';
import {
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
  renameExercise,
  renameSplit,
  reorderBlocks,
  reorderPlans,
  setActiveSplit,
  updateBlock,
  updatePlan,
  updateSession,
  UserError,
} from './mutations';
import { draftOf, templatesOf } from './planDraft';
import {
  activeSplitId,
  blocksOf,
  catalogOf,
  completedSessions,
  liveSplits,
  plansOf,
  progressOf,
  weeksOf,
} from './selectors';
import { withAddedSet } from './sessionDraft';
import { getState, openAccount, refresh, type AccountData } from './store';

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
      exercises: [withAddedSet(saved.data.exercises[0], 8)],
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
