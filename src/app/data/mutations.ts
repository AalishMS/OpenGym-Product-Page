import { lazyWeekId, legacyExerciseId, newId, progressId } from '../lib/ids';
import { supabase } from '../lib/supabase';
import { EPOCH, localIso, parseAppDate, serverNow, stamp } from '../lib/time';
import { canonical } from './planDraft';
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
  unfinishedWorkouts,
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
 *
 * Newest wins is not enough for an editor, whose edit is always the newest: it
 * would undo what another device saved while it was open. So an editor's save
 * names the row it was opened from (`updateOpened`), and is refused with
 * `ChangedElsewhere` when that row is no longer the one stored.
 */

/** Something the person can fix or should know: shown as written. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

/**
 * Another device changed or deleted the row since the editor read it. [stored]
 * is what it holds now, or null when it was deleted. Saving again from
 * [stored] puts the editor's version over it.
 */
export class ChangedElsewhere extends UserError {
  readonly stored: unknown;
  constructor(what: string, stored: unknown) {
    super(`This ${what} was ${stored ? 'changed' : 'deleted'} on another device.`);
    this.name = 'ChangedElsewhere';
    this.stored = stored;
  }
}

/** An unfinished workout is not the one the person was asked about: begun or logged further since. */
export class WorkoutChanged extends UserError {
  constructor() {
    super('This plan’s unfinished workout changed on your phone. Check it and try again.');
    this.name = 'WorkoutChanged';
  }
}

/** The server's limits on what an account stores, by what it says when a save goes over one. */
const STORAGE_LIMITS: Record<string, string> = {
  'This row is too large to sync':
    'This was not saved: it is larger than the 1 MB one plan or workout can hold. Shorten its notes or remove some sets, then save again.',
  'This account has no room for more training data':
    'This was not saved: your account has no room for more training data. What is there still opens, and can be edited, made shorter and exported.',
};

/** What to show for a failed write. */
export function messageOf(error: unknown): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof RequestError) {
    const limit = error.code === '23514' ? STORAGE_LIMITS[error.message] : undefined;
    if (limit) return limit;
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
async function insertIfAbsent(table: TableName, row: Record<string, unknown>, onConflict = 'id'): Promise<boolean> {
  const rows = unwrap<unknown[]>(
    await supabase.from(table).upsert(row, { onConflict, ignoreDuplicates: true }).select(),
  );
  applyRows(table, rows);
  return rows.length > 0;
}

async function updateRow<R>(table: TableName, id: string, patch: Record<string, unknown>): Promise<R | undefined> {
  const rows = unwrap<R[]>(await supabase.from(table).update(patch).eq('id', id).select());
  applyRows(table, rows);
  return rows[0];
}

type Guarded = Stamped & { id: string; server_seq: string };

/**
 * What this tab sent without hearing whether it was stored, by row. Finding it
 * there later is this tab's own save, not another device's.
 */
const unanswered = new Map<string, string>();

/**
 * Saves an editor's version of a row, if the row still says what [opened] did.
 * [written] picks what the save replaces: another device's change to anything
 * else is kept and is no reason to ask. [wanted] is that after the save.
 */
async function updateOpened<R extends Guarded>(
  table: TableName,
  what: string,
  opened: R,
  written: (row: R) => unknown,
  wanted: unknown,
  patch: (now: string, current: R) => Record<string, unknown>,
): Promise<R> {
  const { userId } = account();
  const mine = canonical(wanted);
  let current = opened;
  for (let tries = 0; tries < 5; tries++) {
    // Later than the version it replaces, whatever this computer's clock says.
    const known = (parseAppDate(current.server_seq)?.getTime() ?? 0) + 1;
    const now = stamp(new Date(Math.max(serverNow().getTime(), known)));
    const result = await supabase
      .from(table)
      .update(patch(now, current))
      .eq('user_id', userId)
      .eq('id', opened.id)
      .eq('server_seq', current.server_seq)
      .select();
    if (result.error && !result.error.code) unanswered.set(opened.id, mine);
    const [saved] = unwrap<R[]>(result);
    if (saved) {
      unanswered.delete(opened.id);
      applyRows(table, [saved]);
      mustHaveWon(saved, now);
      return saved;
    }
    const stored = unwrap<R | null>(
      await supabase.from(table).select('*').eq('user_id', userId).eq('id', opened.id).maybeSingle(),
    );
    if (stored) applyRows(table, [stored]);
    if (!stored || stored.deleted_at) throw new ChangedElsewhere(what, null);
    const theirs = canonical(written(stored));
    if (theirs === mine) return stored;
    if (theirs !== canonical(written(opened)) && theirs !== unanswered.get(opened.id)) {
      throw new ChangedElsewhere(what, stored);
    }
    current = stored;
  }
  throw new UserError('This is being changed on another device right now. Try again in a moment.');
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

/** Renames the split as it was in [opened], the row the form was opened from. */
export async function renameSplit(splitId: string, name: string, opened?: SplitRow) {
  const { data } = account();
  const split = data.splits[splitId];
  if (!split || split.deleted_at !== null) throw new UserError('That split is no longer available.');
  const problem = splitNameError(data, name, splitId);
  if (problem) throw new UserError(problem);
  const value = name.trim();
  if (value === (opened ?? split).name) return;
  await updateOpened<SplitRow>('splits', 'split', opened ?? split, (row) => row.name, value, (now) => ({
    name: value,
    updated_at: now,
  }));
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
 * Saves what a form changed in a block: its name, its length, or both. Only
 * what differs from [opened], the block the form showed, is sent, so a rename
 * here never undoes a length chosen on a phone. [over] is the version the
 * person agreed to replace, when that is a later one.
 */
export async function updateBlock(blockId: string, name: string, weekCount: number, opened?: BlockRow, over?: BlockRow) {
  const { data } = account();
  const block = data.blocks[blockId];
  if (!block || block.deleted_at !== null) throw new UserError('That block is no longer available.');
  const shown = opened ?? block;
  const problem = blockNameError(name);
  if (problem) throw new UserError(problem);
  const value = name.trim();
  const length = weekCountOf(weekCount);
  const lengthChanged = length !== blockLength(data, shown);
  const nameChanged = value !== shown.name;
  if (!lengthChanged && !nameChanged) return;
  const floor = minimumBlockLength(data, block);
  if (lengthChanged && length < floor) {
    throw new UserError(`Week ${floor} is already in use, so this block needs at least ${floor} weeks.`);
  }
  await updateOpened<BlockRow>(
    'training_blocks',
    'block',
    over ?? shown,
    (row) => [nameChanged && row.name, lengthChanged && row.planned_week_count],
    [nameChanged && value, lengthChanged && length],
    (now) => ({
      updated_at: now,
      ...(nameChanged ? { name: value } : {}),
      ...(lengthChanged ? { planned_week_count: length, planned_week_count_updated_at: now } : {}),
    }),
  );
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

/** Stores a movement nothing is stored for yet. False when a row is there already: it is left as it is. */
async function addDefinition(userId: string, data: ExerciseDefinitionData, updatedAt: string) {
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
  return insertIfAbsent('exercise_definitions', row, 'user_id,id');
}

/**
 * Saves [changes] to a movement's definition as [opened] had it. A movement of
 * the library has no row until it is first changed: [opened] is then null, and
 * [full] is what the library says of it.
 */
async function saveDefinition(
  userId: string,
  opened: ExerciseDefinitionRow | null,
  full: ExerciseDefinitionData,
  changes: Partial<ExerciseDefinitionData>,
) {
  const written = (row: { data: ExerciseDefinitionData }) => [row.data.name, row.data.mergedIntoId ?? null];
  if (!opened) {
    const edited = { ...full, ...changes };
    if (await addDefinition(userId, edited, stamp(serverNow()))) return;
    // Another device changed this movement since, or a first try got through.
    opened = unwrap<ExerciseDefinitionRow>(
      await supabase.from('exercise_definitions').select('*').eq('user_id', userId).eq('id', full.id).single(),
    );
    applyRows('exercise_definitions', [opened]);
    const theirs = canonical(written(opened));
    if (theirs === canonical(written({ data: edited }))) return;
    if (theirs !== canonical(written({ data: full }))) throw new ChangedElsewhere('exercise', opened);
  }
  await updateOpened<ExerciseDefinitionRow>(
    'exercise_definitions',
    'exercise',
    opened,
    written,
    written({ data: { ...opened.data, ...changes } }),
    (now) => ({ updated_at: now, data: { id: full.id, ...changes } }),
  );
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
      await addDefinition(
        userId,
        { id, name: exercise.name.trim(), aliases: [], category: 'Custom', builtIn: false, mergedIntoId: null },
        EPOCH,
      );
    }
    result.push({ ...exercise, exerciseId: id });
  }
  return result;
}

const MERGED = 'This exercise was merged into another meanwhile.';

/** A movement of the person's own. A name the catalog already knows returns that movement. */
export async function createCustomExercise(name: string): Promise<{ id: string; name: string }> {
  const { userId, data } = account();
  const problem = exerciseNameError(name);
  if (problem) throw new UserError(problem);
  const value = cleanName(name);
  const existing = catalogOf(data).findByName(value);
  if (existing) return { id: existing.id, name: existing.name };
  const id = newId();
  await addDefinition(
    userId,
    { id, name: value, aliases: [], category: 'Custom', builtIn: false, mergedIntoId: null },
    stamp(serverNow()),
  );
  return { id, name: value };
}

/**
 * Renames a movement everywhere: plans, workouts, history and stats show the
 * catalog's name, so this writes one row. The previous name stays an alias.
 * [opened] is the row the form was opened from, null when there was none.
 */
export async function renameExercise(exerciseId: string, name: string, opened?: ExerciseDefinitionRow | null) {
  const { userId, data } = account();
  const catalog = catalogOf(data);
  const current = catalog.get(exerciseId);
  if (!current || catalog.canonicalId(exerciseId) !== exerciseId) throw new UserError(MERGED);
  const problem = exerciseNameError(name);
  if (problem) throw new UserError(problem);
  const value = cleanName(name);
  if (value === current.name) return;
  if (catalog.nameOwner(exerciseId, value)) throw new UserError('This exercise already exists. Use Merge instead.');
  const key = value.toLowerCase();
  const aliases = [...new Set([...current.aliases, current.name])].filter(
    (alias) => cleanName(alias).toLowerCase() !== key,
  );
  try {
    await saveDefinition(
      userId,
      opened === undefined ? (data.exercises[current.id] ?? null) : opened,
      { id: current.id, name: current.name, aliases: [], category: current.category, builtIn: current.builtIn, mergedIntoId: null },
      { name: value, aliases },
    );
  } catch (error) {
    const stored = error instanceof ChangedElsewhere ? (error.stored as ExerciseDefinitionRow | null) : null;
    if (stored?.data.mergedIntoId) throw new UserError(MERGED);
    throw error;
  }
}

/** Merges one movement into another for good: both then share a name and one history. */
export async function mergeExercise(sourceId: string, targetId: string) {
  // A merge cannot be undone, so it is checked against what is stored now.
  await refresh();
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
    throw new UserError(MERGED);
  }
  if (source.id === target.id) throw new UserError('Choose two different exercises to merge.');
  if (!catalog.canMerge(source.id, target.id)) {
    throw new UserError('A timed exercise and one counted in reps can’t be merged.');
  }
  await saveDefinition(
    userId,
    data.exercises[source.id] ?? null,
    {
      id: source.id,
      name: source.name,
      // The library's own aliases are not stored: the app adds them when it reads the row.
      aliases: source.builtIn ? [] : source.aliases,
      category: source.category,
      builtIn: source.builtIn,
      mergedIntoId: null,
    },
    { mergedIntoId: target.id },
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

/**
 * Creates a plan with its first position in the split's blocks. A caller that
 * may try again passes the same [id] each time, so a first try that got
 * through, or half through, is completed instead of repeated.
 */
export async function createPlan(
  splitId: string,
  draft: PlanDraft,
  start?: { blockId: string; number: number } | null,
  blockPrograms: unknown = null,
  id: string = newId(),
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

  const existing = plansOf(data, splitId).filter((plan) => plan.id !== id);
  const position =
    existing.length === 0 || existing.some((plan) => plan.data.position == null)
      ? null
      : existing.reduce((highest, plan) => Math.max(highest, plan.data.position ?? 0), 0) + 1;
  const name = draft.name.trim();
  const stored = await insertRow<PlanRow>('workout_plans', {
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
  if (!stored || stored.deleted_at) throw new UserError('This plan was deleted on another device.');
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

/** What the plan editor saves of a plan. Its place in the split and its block programs are not part of it. */
export const editedPlan = (plan: PlanRow) => [plan.name, plan.plan_color, plan.data.exercises ?? []];

/** Saves an edit of the plan as [opened] had it, the row the editor was opened from. */
export async function updatePlan(planId: string, draft: PlanDraft, opened?: PlanRow): Promise<PlanRow> {
  const { userId, data } = account();
  const plan = data.plans[planId];
  if (!plan || plan.deleted_at !== null) throw new ChangedElsewhere('plan', null);
  const problem = planError(draft);
  if (problem) throw new UserError(problem);
  const exercises = await ensureIdentities(userId, templatesOf(draft.exercises));
  const name = draft.name.trim();
  // The server keeps every key of `data` that is not sent: the place in the split, the programs.
  return updateOpened<PlanRow>('workout_plans', 'plan', opened ?? plan, editedPlan, [name, draft.color, exercises], (now) => ({
    name,
    plan_color: draft.color,
    data: { id: planId, name, exercises, planColor: draft.color, updatedAt: now, deletedAt: null },
    updated_at: now,
  }));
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
      data: { position, updatedAt: now },
      updated_at: now,
    });
  }
}

/** The ID of a copy that did not get through, by the plan it was made from. */
const copies = new Map<string, string>();

/** A copy of a plan in the same split, starting where a new plan would, with its own copy of each block's program. */
export async function duplicatePlan(planId: string): Promise<string> {
  const { data } = account();
  const plan = data.plans[planId];
  if (!plan || plan.deleted_at !== null) throw new UserError('This plan was deleted on another device.');
  const id = copies.get(planId) ?? newId();
  copies.set(planId, id);
  const others = plansOf(data, plan.split_id).filter((other) => other.id !== id);
  const taken = new Set(others.map((other) => other.name.trim().toLowerCase()));
  let name = `${plan.name} copy`;
  for (let index = 2; taken.has(name.toLowerCase()); index++) name = `${plan.name} copy ${index}`;
  await createPlan(
    plan.split_id,
    { name, color: plan.plan_color, exercises: plan.data.exercises ?? [] },
    null,
    plan.data.blockPrograms ?? null,
    id,
  );
  copies.delete(planId);
  return id;
}

/**
 * Discards the unfinished workouts of a plan about to be deleted. [asked] are
 * those the person agreed to lose, as they saw them; throws [WorkoutChanged]
 * for any other. One finished meanwhile is a logged workout and is kept.
 */
async function discardUnfinished(planId: string, asked: readonly SessionRow[]) {
  const { userId } = account();
  // A phone may be logging right now, and what this tab holds is up to a minute old:
  // read the ones open there, and those still open here, which it may have finished.
  const known = unfinishedWorkouts(account().data, planId).map((session) => JSON.stringify(session.id));
  applyRows(
    'workout_sessions',
    unwrap<SessionRow[]>(
      await supabase
        .from('workout_sessions')
        .select('*')
        .eq('user_id', userId)
        .eq('plan_id', planId)
        .or(['data->>isCompleted.eq.false', ...(known.length > 0 ? [`id.in.(${known.join(',')})`] : [])].join(',')),
    ),
  );
  const seen = new Map(asked.map((session) => [session.id, canonical(session.data.exercises)]));
  const open = unfinishedWorkouts(account().data, planId);
  if (open.some((session) => seen.get(session.id) !== canonical(session.data.exercises))) throw new WorkoutChanged();
  for (const session of open) {
    const now = stamp(serverNow());
    const rows = unwrap<SessionRow[]>(
      await supabase
        .from('workout_sessions')
        .update({ data: { deletedAt: now, updatedAt: now }, deleted_at: now, updated_at: now })
        .eq('user_id', userId)
        .eq('id', session.id)
        .eq('server_seq', session.server_seq)
        .select(),
    );
    if (rows.length === 0) throw new WorkoutChanged();
    applyRows('workout_sessions', rows);
  }
}

/**
 * Deletes a plan. Its logged workouts stay in History; [unfinished] are the
 * ones begun and never finished, which the person agreed to discard.
 */
export async function deletePlan(planId: string, unfinished: readonly SessionRow[] = []) {
  const { data } = account();
  const plan = data.plans[planId];
  if (!plan || plan.deleted_at !== null) return;
  await discardUnfinished(planId, unfinished);
  const now = stamp(serverNow());
  await updateRow<PlanRow>('workout_plans', planId, {
    data: { deletedAt: now, updatedAt: now },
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

/** What a correction saves of a workout. */
export const editedSession = ({ data }: { data: Partial<SessionRow['data']> }) => [
  data.exercises ?? [],
  data.durationSeconds ?? null,
  data.date,
  data.startedAt ?? null,
  data.isCompleted !== false,
];

/**
 * Corrects a logged workout: its sets, notes, start time and duration. What
 * it was logged for (plan, week, block) and everything else the app keeps in
 * the workout is left as stored. [opened] is the row the editor was opened from.
 */
export async function updateSession(sessionId: string, edit: SessionEdit, opened?: SessionRow): Promise<SessionRow> {
  const { userId, data } = account();
  const current = data.sessions[sessionId];
  if (!current || current.deleted_at !== null) throw new ChangedElsewhere('workout', null);
  const session = opened ?? current;
  if (session.data.isCompleted === false) {
    throw new UserError('This workout is still being logged on your phone.');
  }
  const exercises = await ensureIdentities(userId, loggedOf(edit.exercises));
  const moved = Math.abs(edit.date.getTime() - (parseAppDate(session.data.date)?.getTime() ?? 0)) >= 1000;
  const changes = {
    exercises,
    durationSeconds: edit.durationSeconds == null ? null : Math.max(0, integer(edit.durationSeconds)),
    date: moved ? localIso(edit.date) : session.data.date,
    // A workout that recorded its start keeps one; it moves with the corrected time.
    startedAt: moved && session.data.startedAt != null ? localIso(edit.date) : (session.data.startedAt ?? null),
  };
  return updateOpened<SessionRow>('workout_sessions', 'workout', session, editedSession, editedSession({ data: changes }), (now) => ({
    data: { ...changes, updatedAt: now },
    updated_at: now,
    ...(moved ? { date: stamp(edit.date) } : {}),
  }));
}

export async function deleteSession(sessionId: string) {
  const { data } = account();
  const session = data.sessions[sessionId];
  if (!session || session.deleted_at !== null) return;
  const now = stamp(serverNow());
  await updateRow<SessionRow>('workout_sessions', sessionId, {
    data: { deletedAt: now, updatedAt: now },
    deleted_at: now,
    updated_at: now,
  });
}
