import { lazyWeekId, legacyExerciseId, newId, progressId } from '../lib/ids';
import { supabase } from '../lib/supabase';
import { EPOCH, localIso, parseAppDate, serverNow, stamp } from '../lib/time';
import {
  activeSplitId,
  blockDeletionBlocker,
  blockLength,
  blocksOf,
  catalogOf,
  liveSplits,
  minimumBlockLength,
  plannedWeeks,
  plansOf,
  progressOf,
} from './selectors';
import { applyRows, getState, refresh, RequestError, unwrap, type AccountData } from './store';
import {
  kBlockNameMax,
  kDefaultBlockWeeks,
  kExerciseNameMax,
  kMaxBlockWeeks,
  kMaxSplits,
  kSplitNameMax,
  type BlockRow,
  type ExerciseDefinitionData,
  type ExerciseDefinitionRow,
  type ExerciseTemplate,
  type LoggedExercise,
  type PlanRow,
  type ProgressRow,
  type SessionRow,
  type SplitPreferenceRow,
  type SplitRow,
  type TableName,
  type WeekRow,
} from './types';

/**
 * Every write the web client makes. Each one sends the same row the Android
 * app would upload for that edit, stamped on the server's clock, and puts the
 * row the server answers with into the store. The server decides conflicts
 * (the newest edit of a row wins), so a write can lose: then the stored row
 * comes back instead and the caller is told.
 */

/** Something the person can fix or should know: shown as written. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

/** What to show for a failed write. */
export function messageOf(error: unknown): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof RequestError) {
    if (error.code === 'PT426') return 'Update OpenGym to keep using this account here.';
    if (error.code === '23505') return 'That name is already in use.';
    if (error.code === '23514' || error.code === 'P0001' || error.code === 'PT409') return error.message;
    return 'The change could not be saved. Check your connection and try again.';
  }
  if (error instanceof TypeError) return 'You appear to be offline. The change was not saved.';
  return error instanceof Error && error.message ? error.message : 'Something went wrong.';
}

function account(): { userId: string; data: AccountData } {
  const { userId, data, phase } = getState();
  if (!userId || phase !== 'ready') throw new UserError('Sign in again to make changes.');
  return { userId, data };
}

const sameInstant = (a: string | null | undefined, b: string | null | undefined) =>
  (parseAppDate(a)?.getTime() ?? null) === (parseAppDate(b)?.getTime() ?? null);

type Stamped = { updated_at: string; deleted_at?: string | null };

/**
 * The server answers every write with the row it now holds. When that is not
 * the edit just sent, a newer one from another device won; it is already in
 * the store, so the screen shows it.
 */
function mustHaveWon(row: Stamped | undefined, sentAt: string, deleting = false) {
  if (!row) throw new UserError('This was changed on another device. Check it and try again.');
  if (!deleting && row.deleted_at) throw new UserError('This was deleted on another device.');
  if (!sameInstant(row.updated_at, sentAt)) {
    throw new UserError('This was changed on another device just now. Check it and try again.');
  }
}

async function insertRow<R>(table: TableName, row: Record<string, unknown>, onConflict = 'id'): Promise<R | undefined> {
  const rows = unwrap<R[]>(await supabase.from(table).upsert(row, { onConflict }).select());
  applyRows(table, rows);
  return rows[0];
}

/** Inserts only when no row has the key yet; an existing row is left exactly as it is. */
async function insertIfAbsent(table: TableName, row: Record<string, unknown>, onConflict = 'id') {
  const rows = unwrap<unknown[]>(
    await supabase.from(table).upsert(row, { onConflict, ignoreDuplicates: true }).select(),
  );
  applyRows(table, rows);
}

async function updateRow<R>(table: TableName, id: string, patch: Record<string, unknown>): Promise<R | undefined> {
  const rows = unwrap<R[]>(await supabase.from(table).update(patch).eq('id', id).select());
  applyRows(table, rows);
  return rows[0];
}

const integer = (value: number, fallback = 0) => (Number.isFinite(value) ? Math.round(value) : fallback);
const cleanName = (value: string) => value.trim().replace(/\s+/g, ' ');
const cleanNote = (value: string | null | undefined) => {
  const note = value?.trim();
  return note ? note : null;
};

// ---------------------------------------------------------------------------
// Splits
// ---------------------------------------------------------------------------

/** Null when [name] can be a split's name. */
export function splitNameError(data: AccountData, name: string, exceptId?: string): string | null {
  const value = name.trim();
  if (!value) return 'Enter a split name.';
  if (value.length > kSplitNameMax) return `Use ${kSplitNameMax} characters or fewer.`;
  const key = value.toLowerCase();
  if (liveSplits(data).some((split) => split.id !== exceptId && split.name.trim().toLowerCase() === key)) {
    return 'A split with that name already exists.';
  }
  return null;
}

async function setPreference(userId: string, splitId: string) {
  const now = stamp(serverNow());
  const row = await insertRow<SplitPreferenceRow>(
    'split_preferences',
    { user_id: userId, active_split_id: splitId, updated_at: now },
    'user_id',
  );
  if (row && row.active_split_id !== splitId) {
    throw new UserError('The active split was changed on another device just now.');
  }
}

export async function setActiveSplit(splitId: string) {
  const { userId, data } = account();
  if (data.splits[splitId]?.deleted_at !== null) throw new UserError('That split is no longer available.');
  if (activeSplitId(data) === splitId && data.preference?.active_split_id === splitId) return;
  await setPreference(userId, splitId);
}

/** A new split with its own `Block 1`, made active, as the app creates one. */
export async function createSplit(name: string): Promise<string> {
  const { userId, data } = account();
  const problem = splitNameError(data, name);
  if (problem) throw new UserError(problem);
  if (liveSplits(data).length >= kMaxSplits) throw new UserError(`You can have up to ${kMaxSplits} splits.`);
  const now = stamp(serverNow());
  const splitId = newId();
  const blockId = newId();
  await insertRow<SplitRow>('splits', {
    id: splitId,
    user_id: userId,
    name: name.trim(),
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });
  await insertRow<BlockRow>('training_blocks', {
    id: blockId,
    user_id: userId,
    split_id: splitId,
    name: 'Block 1',
    position: 0,
    planned_week_count: kDefaultBlockWeeks,
    planned_week_count_updated_at: now,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });
  await insertRow<WeekRow>('training_weeks', {
    id: newId(),
    user_id: userId,
    split_id: splitId,
    block_id: blockId,
    number: 1,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });
  await setPreference(userId, splitId);
  return splitId;
}

export async function renameSplit(splitId: string, name: string) {
  const { data } = account();
  const split = data.splits[splitId];
  if (!split || split.deleted_at !== null) throw new UserError('That split is no longer available.');
  const problem = splitNameError(data, name, splitId);
  if (problem) throw new UserError(problem);
  if (name.trim() === split.name) return;
  const now = stamp(serverNow());
  mustHaveWon(await updateRow<SplitRow>('splits', splitId, { name: name.trim(), updated_at: now }), now);
}

/**
 * Deletes a split with its plans, blocks and logged workouts. The server
 * refuses to delete the active split, so another one is made active first.
 */
export async function deleteSplit(splitId: string) {
  const { userId, data } = account();
  const split = data.splits[splitId];
  if (!split || split.deleted_at !== null) return;
  const others = liveSplits(data).filter((other) => other.id !== splitId);
  if (others.length === 0) throw new UserError('Keep at least one split.');
  if (data.preference?.active_split_id === splitId || activeSplitId(data) === splitId) {
    await setPreference(userId, others[0].id);
  }
  const now = stamp(serverNow());
  await updateRow<SplitRow>('splits', splitId, { deleted_at: now, updated_at: now });
  // The server tombstones everything inside the split; read those rows back.
  await refresh();
}

// ---------------------------------------------------------------------------
// Training blocks
// ---------------------------------------------------------------------------

export function blockNameError(name: string): string | null {
  const value = name.trim();
  if (!value) return 'Enter a block name.';
  if (value.length > kBlockNameMax) return `Use ${kBlockNameMax} characters or fewer.`;
  return null;
}

const weekCountOf = (value: number) => Math.min(kMaxBlockWeeks, Math.max(1, integer(value, kDefaultBlockWeeks)));

/** Stores a planned week the first time something points at it. */
async function allocateWeek(userId: string, block: BlockRow, number: number, now: string): Promise<string> {
  const id = lazyWeekId(block.split_id, block.id, number);
  await insertIfAbsent('training_weeks', {
    id,
    user_id: userId,
    split_id: block.split_id,
    block_id: block.id,
    number,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });
  return id;
}

export async function createBlock(splitId: string, name: string, weekCount: number): Promise<string> {
  const { userId, data } = account();
  if (data.splits[splitId]?.deleted_at !== null) throw new UserError('That split is no longer available.');
  const problem = blockNameError(name);
  if (problem) throw new UserError(problem);
  const now = stamp(serverNow());
  const id = newId();
  const position = blocksOf(data, splitId).reduce((highest, block) => Math.max(highest, block.position), -1) + 1;
  const block = await insertRow<BlockRow>('training_blocks', {
    id,
    user_id: userId,
    split_id: splitId,
    name: name.trim(),
    position,
    planned_week_count: weekCountOf(weekCount),
    planned_week_count_updated_at: now,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });
  if (block) await allocateWeek(userId, block, 1, now);
  return id;
}

/**
 * Renames a block and, when [weekCount] differs, changes its length. The
 * length has its own clock on the server, so it is sent only when it changed:
 * a rename here never undoes a length chosen on a phone.
 */
export async function updateBlock(blockId: string, name: string, weekCount: number) {
  const { data } = account();
  const block = data.blocks[blockId];
  if (!block || block.deleted_at !== null) throw new UserError('That block is no longer available.');
  const problem = blockNameError(name);
  if (problem) throw new UserError(problem);
  const length = weekCountOf(weekCount);
  const floor = minimumBlockLength(data, block);
  if (length < floor) {
    throw new UserError(`Week ${floor} is already in use, so this block needs at least ${floor} weeks.`);
  }
  const lengthChanged = length !== blockLength(data, block);
  if (!lengthChanged && name.trim() === block.name) return;
  const now = stamp(serverNow());
  const patch: Record<string, unknown> = { name: name.trim(), updated_at: now };
  if (lengthChanged) {
    patch.planned_week_count = length;
    patch.planned_week_count_updated_at = now;
  }
  mustHaveWon(await updateRow<BlockRow>('training_blocks', blockId, patch), now);
}

export async function reorderBlocks(splitId: string, orderedIds: readonly string[]) {
  const { data } = account();
  const now = stamp(serverNow());
  const current = blocksOf(data, splitId);
  if (current.length !== orderedIds.length || current.some((block) => !orderedIds.includes(block.id))) {
    throw new UserError('The blocks changed on another device. Try again.');
  }
  for (let position = 0; position < orderedIds.length; position++) {
    const block = data.blocks[orderedIds[position]];
    if (block.position === position) continue;
    await updateRow<BlockRow>('training_blocks', block.id, { position, updated_at: now });
  }
}

const BLOCKED: Record<string, string> = {
  last_block: 'Keep at least one block in a split.',
  in_use: 'This block has logged workouts or a plan that is on one of its weeks, so it cannot be deleted.',
  split_deleted: 'That split is no longer available.',
};

export function blockDeletionMessage(data: AccountData, block: BlockRow): string | null {
  switch (blockDeletionBlocker(data, block)) {
    case 'lastBlock':
      return 'Keep at least one block in a split.';
    case 'hasWorkouts':
      return 'This block has logged workouts. Delete those first to delete the block.';
    case 'workoutInBlock':
      return 'A plan is on one of this block’s weeks. Move it on in the app first.';
    default:
      return null;
  }
}

/** The server deletes a block and its weeks in one step, and checks nothing uses them. */
export async function deleteBlock(blockId: string) {
  const { data } = account();
  const block = data.blocks[blockId];
  if (!block || block.deleted_at !== null) return;
  const blocker = blockDeletionMessage(data, block);
  if (blocker) throw new UserError(blocker);
  try {
    const result = unwrap<{ block: BlockRow | null; weeks: WeekRow[] | null } | null>(
      await supabase.rpc('delete_training_block', { target: blockId }),
    );
    if (result?.block) applyRows('training_blocks', [result.block]);
    if (result?.weeks?.length) applyRows('training_weeks', result.weeks);
  } catch (error) {
    if (error instanceof RequestError && error.code === 'PT409') {
      await refresh();
      throw new UserError(BLOCKED[error.details ?? ''] ?? 'This block cannot be deleted right now.');
    }
    throw error;
  }
  await refresh();
}

// ---------------------------------------------------------------------------
// Exercises
// ---------------------------------------------------------------------------

export function exerciseNameError(name: string): string | null {
  const value = cleanName(name);
  if (!value) return 'Enter an exercise name.';
  if (value.length > kExerciseNameMax) return `Use ${kExerciseNameMax} characters or fewer.`;
  return null;
}

async function putDefinition(userId: string, data: ExerciseDefinitionData, updatedAt: string, onlyIfAbsent = false) {
  const row = {
    id: data.id,
    user_id: userId,
    updated_at: updatedAt,
    data: {
      id: data.id,
      name: data.name,
      aliases: data.aliases,
      category: data.category,
      builtIn: data.builtIn,
      mergedIntoId: data.mergedIntoId,
    },
  };
  if (onlyIfAbsent) await insertIfAbsent('exercise_definitions', row, 'user_id,id');
  else await insertRow<ExerciseDefinitionRow>('exercise_definitions', row, 'user_id,id');
}

/**
 * Gives every occurrence an identity the catalog knows, as the app does when
 * it saves a plan or workout: an occurrence without an ID gets the movement
 * its name finds, and an unknown movement is recorded untouched (epoch
 * stamp), so a real edit from any device wins over it.
 */
async function ensureIdentities<T extends { name: string; exerciseId: string | null }>(
  userId: string,
  exercises: readonly T[],
): Promise<T[]> {
  const catalog = catalogOf(getState().data);
  const recorded = new Set<string>();
  const result: T[] = [];
  for (const exercise of exercises) {
    const id = exercise.exerciseId ?? catalog.findByName(exercise.name)?.id ?? legacyExerciseId(exercise.name);
    if (!catalog.get(id) && !recorded.has(id)) {
      recorded.add(id);
      await putDefinition(
        userId,
        { id, name: exercise.name.trim(), aliases: [], category: 'Custom', builtIn: false, mergedIntoId: null },
        EPOCH,
        true,
      );
    }
    result.push({ ...exercise, exerciseId: id });
  }
  return result;
}

/** A movement of the person's own. A name the catalog already knows returns that movement. */
export async function createCustomExercise(name: string): Promise<{ id: string; name: string }> {
  const { userId, data } = account();
  const problem = exerciseNameError(name);
  if (problem) throw new UserError(problem);
  const value = cleanName(name);
  const existing = catalogOf(data).findByName(value);
  if (existing) return { id: existing.id, name: existing.name };
  const id = newId();
  await putDefinition(
    userId,
    { id, name: value, aliases: [], category: 'Custom', builtIn: false, mergedIntoId: null },
    stamp(serverNow()),
  );
  return { id, name: value };
}

/**
 * Renames a movement everywhere: plans, workouts, history and stats show the
 * catalog's name, so this writes one row. The previous name stays an alias.
 */
export async function renameExercise(exerciseId: string, name: string) {
  const { userId, data } = account();
  const catalog = catalogOf(data);
  const current = catalog.get(exerciseId);
  if (!current || catalog.canonicalId(exerciseId) !== exerciseId) {
    throw new UserError('This exercise was merged into another meanwhile.');
  }
  const problem = exerciseNameError(name);
  if (problem) throw new UserError(problem);
  const value = cleanName(name);
  if (value === current.name) return;
  if (catalog.nameOwner(exerciseId, value)) throw new UserError('This exercise already exists. Use Merge instead.');
  const key = value.toLowerCase();
  const aliases = [...new Set([...current.aliases, current.name])].filter(
    (alias) => cleanName(alias).toLowerCase() !== key,
  );
  await putDefinition(
    userId,
    { id: current.id, name: value, aliases, category: current.category, builtIn: current.builtIn, mergedIntoId: null },
    stamp(serverNow()),
  );
}

/** Merges one movement into another for good: both then share a name and one history. */
export async function mergeExercise(sourceId: string, targetId: string) {
  const { userId, data } = account();
  const catalog = catalogOf(data);
  const source = catalog.get(sourceId);
  const target = catalog.get(targetId);
  if (
    !source ||
    !target ||
    catalog.canonicalId(sourceId) !== sourceId ||
    catalog.canonicalId(targetId) !== targetId
  ) {
    throw new UserError('This exercise was merged into another meanwhile.');
  }
  if (source.id === target.id) throw new UserError('Choose two different exercises to merge.');
  if (!catalog.canMerge(source.id, target.id)) {
    throw new UserError('A timed exercise and one counted in reps can’t be merged.');
  }
  // The stored aliases, not the library's: the app adds those back when it reads the row.
  const stored = data.exercises[source.id]?.data.aliases;
  await putDefinition(
    userId,
    {
      id: source.id,
      name: source.name,
      aliases: Array.isArray(stored) ? stored : source.builtIn ? [] : source.aliases,
      category: source.category,
      builtIn: source.builtIn,
      mergedIntoId: target.id,
    },
    stamp(serverNow()),
  );
}

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------

export interface PlanDraft {
  name: string;
  /** The stored colour (ARGB integer), or null for the default. */
  color: number | null;
  exercises: ExerciseTemplate[];
}

/** Exercises ready to store: the figures cleaned, everything else in them kept (see `ExerciseTemplate`). */
function templatesOf(exercises: readonly ExerciseTemplate[]): ExerciseTemplate[] {
  return exercises.map((exercise) => {
    const targets = (exercise.setTargets ?? []).map((target) => ({
      ...target,
      reps: Math.max(0, integer(target.reps)),
      weight: Number.isFinite(target.weight) ? target.weight : 0,
      rpe: target.rpe == null ? null : integer(target.rpe),
    }));
    return {
      ...exercise,
      name: exercise.name,
      exerciseId: exercise.exerciseId,
      sets: exercise.setTargets ? targets.length : Math.max(0, integer(exercise.sets)),
      setTargets: exercise.setTargets ? targets : null,
      note: cleanNote(exercise.note),
    };
  });
}

export function planError(draft: PlanDraft): string | null {
  if (!draft.name.trim()) return 'Give the plan a name.';
  if (draft.exercises.length === 0) return 'Add at least one exercise.';
  if (draft.exercises.some((exercise) => (exercise.setTargets?.length ?? exercise.sets) < 1)) {
    return 'Every exercise needs at least one set.';
  }
  return null;
}

/** Whether a split is still as its first setup left it: one block of unchosen length and nothing else. */
function hasUntouchedBootstrapBlock(data: AccountData, splitId: string): boolean {
  const inSplit = (row: { split_id: string }) => row.split_id === splitId;
  if (
    Object.values(data.plans).some(inSplit) ||
    Object.values(data.sessions).some(inSplit) ||
    Object.values(data.progress).some(inSplit)
  ) {
    return false;
  }
  const own = Object.values(data.blocks).filter(inSplit);
  return (
    own.length === 1 &&
    own[0].deleted_at === null &&
    own[0].planned_week_count_updated_at === null &&
    (parseAppDate(own[0].updated_at)?.getTime() ?? 0) === 0
  );
}

/** The week a new plan starts on unless another is chosen: the first week of the first block. */
export function defaultStartingWeek(data: AccountData, splitId: string): { blockId: string; number: number } | null {
  const block = blocksOf(data, splitId)[0];
  if (!block) return null;
  return { blockId: block.id, number: plannedWeeks(data, block)[0]?.number ?? 1 };
}

export async function createPlan(
  splitId: string,
  draft: PlanDraft,
  start?: { blockId: string; number: number } | null,
  blockPrograms: unknown = null,
): Promise<string> {
  const { userId, data } = account();
  if (data.splits[splitId]?.deleted_at !== null) throw new UserError('That split is no longer available.');
  const problem = planError(draft);
  if (problem) throw new UserError(problem);
  const chosen = start ?? defaultStartingWeek(data, splitId);
  let block = chosen ? data.blocks[chosen.blockId] : undefined;
  if (!chosen || !block || block.deleted_at !== null || block.split_id !== splitId) {
    throw new UserError('The starting week is unavailable. Choose another.');
  }
  const exercises = await ensureIdentities(userId, templatesOf(draft.exercises));
  const now = stamp(serverNow());

  // A split's first plan turns its one-week first block into one of the default length.
  if (hasUntouchedBootstrapBlock(data, splitId) && (block.planned_week_count ?? 1) < kDefaultBlockWeeks) {
    block =
      (await updateRow<BlockRow>('training_blocks', block.id, {
        planned_week_count: kDefaultBlockWeeks,
        planned_week_count_updated_at: now,
        updated_at: now,
      })) ?? block;
  }
  const week = plannedWeeks(getState().data, block).find((entry) => entry.number === chosen.number);
  if (!week) throw new UserError('The starting week is unavailable. Choose another.');
  const weekId = week.stored ? week.id : await allocateWeek(userId, block, week.number, now);

  const existing = plansOf(data, splitId);
  const position =
    existing.length === 0 || existing.some((plan) => plan.data.position == null)
      ? null
      : existing.reduce((highest, plan) => Math.max(highest, plan.data.position ?? 0), 0) + 1;
  const id = newId();
  const name = draft.name.trim();
  await insertRow<PlanRow>('workout_plans', {
    id,
    user_id: userId,
    split_id: splitId,
    name,
    plan_color: draft.color,
    data: {
      id,
      name,
      exercises,
      planColor: draft.color,
      updatedAt: now,
      deletedAt: null,
      splitId,
      position,
      blockPrograms,
    },
    updated_at: now,
    deleted_at: null,
  });
  await insertRow<ProgressRow>('workout_progress', {
    id: progressId(splitId, id),
    user_id: userId,
    split_id: splitId,
    plan_id: id,
    active_week_id: weekId,
    available_week_ids: [weekId],
    state: 'ready',
    revision: newId(),
    updated_at: now,
    deleted_at: null,
  });
  return id;
}

export async function updatePlan(planId: string, draft: PlanDraft) {
  const { userId, data } = account();
  const plan = data.plans[planId];
  if (!plan || plan.deleted_at !== null) throw new UserError('This plan was deleted on another device.');
  const problem = planError(draft);
  if (problem) throw new UserError(problem);
  const exercises = await ensureIdentities(userId, templatesOf(draft.exercises));
  const now = stamp(serverNow());
  const name = draft.name.trim();
  mustHaveWon(
    await updateRow<PlanRow>('workout_plans', planId, {
      name,
      plan_color: draft.color,
      data: { ...plan.data, id: planId, name, exercises, planColor: draft.color, updatedAt: now, deletedAt: null },
      updated_at: now,
    }),
    now,
  );
}

/** Saves a split's plan order: every plan gets its place in [orderedIds]. */
export async function reorderPlans(splitId: string, orderedIds: readonly string[]) {
  const { data } = account();
  const current = plansOf(data, splitId);
  if (current.length !== orderedIds.length || current.some((plan) => !orderedIds.includes(plan.id))) {
    throw new UserError('The plans changed on another device. Try again.');
  }
  const now = stamp(serverNow());
  for (let position = 0; position < orderedIds.length; position++) {
    const plan = data.plans[orderedIds[position]];
    if (plan.data.position === position) continue;
    await updateRow<PlanRow>('workout_plans', plan.id, {
      data: { ...plan.data, position, updatedAt: now },
      updated_at: now,
    });
  }
}

/** A copy of a plan in the same split, starting where a new plan would, with its own copy of each block's program. */
export async function duplicatePlan(planId: string): Promise<string> {
  const { data } = account();
  const plan = data.plans[planId];
  if (!plan || plan.deleted_at !== null) throw new UserError('This plan was deleted on another device.');
  const taken = new Set(plansOf(data, plan.split_id).map((other) => other.name.trim().toLowerCase()));
  let name = `${plan.name} copy`;
  for (let index = 2; taken.has(name.toLowerCase()); index++) name = `${plan.name} copy ${index}`;
  return createPlan(
    plan.split_id,
    { name, color: plan.plan_color, exercises: plan.data.exercises ?? [] },
    null,
    plan.data.blockPrograms ?? null,
  );
}

/** Deletes a plan. Its logged workouts stay in History. */
export async function deletePlan(planId: string) {
  const { data } = account();
  const plan = data.plans[planId];
  if (!plan || plan.deleted_at !== null) return;
  const now = stamp(serverNow());
  await updateRow<PlanRow>('workout_plans', planId, {
    data: { ...plan.data, deletedAt: now, updatedAt: now },
    deleted_at: now,
    updated_at: now,
  });
  const progress = progressOf(data, planId);
  if (progress) {
    await updateRow<ProgressRow>('workout_progress', progress.id, { deleted_at: now, updated_at: now });
  }
}

// ---------------------------------------------------------------------------
// Logged workouts
// ---------------------------------------------------------------------------

export interface SessionEdit {
  exercises: LoggedExercise[];
  /** When the workout started, as wall-clock time. */
  date: Date;
  durationSeconds: number | null;
}

function loggedOf(exercises: readonly LoggedExercise[]): LoggedExercise[] {
  return exercises.map((exercise) => ({
    ...exercise,
    name: exercise.name,
    exerciseId: exercise.exerciseId,
    note: cleanNote(exercise.note),
    sets: exercise.sets.map((set) => ({
      ...set,
      reps: Math.max(0, integer(set.reps)),
      weight: Number.isFinite(set.weight) ? set.weight : 0,
      rpe: set.rpe == null ? null : integer(set.rpe),
      note: cleanNote(set.note),
    })),
  }));
}

/**
 * Corrects a logged workout: its sets, notes, start time and duration. What
 * it was logged for (plan, week, block) and everything else the app keeps in
 * the workout is left as stored.
 */
export async function updateSession(sessionId: string, edit: SessionEdit) {
  const { userId, data } = account();
  const session = data.sessions[sessionId];
  if (!session || session.deleted_at !== null) throw new UserError('This workout was deleted on another device.');
  if (session.data.isCompleted === false) {
    throw new UserError('This workout is still being logged on your phone.');
  }
  const exercises = await ensureIdentities(userId, loggedOf(edit.exercises));
  const now = stamp(serverNow());
  const moved = Math.abs(edit.date.getTime() - (parseAppDate(session.data.date)?.getTime() ?? 0)) >= 1000;
  const patch: Record<string, unknown> = {
    data: {
      ...session.data,
      exercises,
      updatedAt: now,
      durationSeconds: edit.durationSeconds == null ? null : Math.max(0, integer(edit.durationSeconds)),
      ...(moved
        ? {
            date: localIso(edit.date),
            // A workout that recorded its start keeps one; it moves with the corrected time.
            startedAt: session.data.startedAt == null ? null : localIso(edit.date),
          }
        : {}),
    },
    updated_at: now,
  };
  if (moved) patch.date = stamp(edit.date);
  mustHaveWon(await updateRow<SessionRow>('workout_sessions', sessionId, patch), now);
}

export async function deleteSession(sessionId: string) {
  const { data } = account();
  const session = data.sessions[sessionId];
  if (!session || session.deleted_at !== null) return;
  const now = stamp(serverNow());
  await updateRow<SessionRow>('workout_sessions', sessionId, {
    data: { ...session.data, deletedAt: now, updatedAt: now },
    deleted_at: now,
    updated_at: now,
  });
}
