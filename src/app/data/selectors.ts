import { lazyWeekId } from '../lib/ids';
import { parseAppDate } from '../lib/time';
import { Catalog } from './catalog';
import type { AccountData } from './store';
import { kMaxStoredBlockWeeks, type BlockRow, type PlanRow, type ProgressRow, type SessionRow, type SplitRow, type WeekRow } from './types';

/** Views over the raw rows. Every one hides tombstones, as the app's UI reads do. */

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const time = (value: string | null | undefined) => parseAppDate(value)?.getTime() ?? 0;

export function liveSplits(data: AccountData): SplitRow[] {
  return Object.values(data.splits)
    .filter((split) => split.deleted_at === null)
    .sort((a, b) => time(a.created_at) - time(b.created_at) || byText(a.id, b.id));
}

/** The account's active split, or the first one when the preference points nowhere. */
export function activeSplitId(data: AccountData): string | null {
  const preferred = data.preference ? data.splits[data.preference.active_split_id] : undefined;
  if (preferred && preferred.deleted_at === null) return preferred.id;
  return liveSplits(data)[0]?.id ?? null;
}

/** A split's plans in their saved order; plans without a position follow, oldest first. */
export function plansOf(data: AccountData, splitId: string): PlanRow[] {
  return Object.values(data.plans)
    .filter((plan) => plan.deleted_at === null && plan.split_id === splitId)
    .sort((a, b) => {
      const left = a.data.position ?? null;
      const right = b.data.position ?? null;
      if (left === null && right === null) return time(a.created_at) - time(b.created_at) || byText(a.id, b.id);
      if (left === null) return 1;
      if (right === null) return -1;
      return left - right || byText(a.id, b.id);
    });
}

export function blocksOf(data: AccountData, splitId: string): BlockRow[] {
  return Object.values(data.blocks)
    .filter((block) => block.deleted_at === null && block.split_id === splitId)
    .sort((a, b) => a.position - b.position || byText(a.id, b.id));
}

export function weeksOf(data: AccountData, blockId: string): WeekRow[] {
  return Object.values(data.weeks)
    .filter((week) => week.deleted_at === null && week.block_id === blockId)
    .sort((a, b) => a.number - b.number || byText(a.id, b.id));
}

/** The last week a block's chosen length reaches, or 0 without one. A damaged row's length stops at the longest the app reads. */
export const lastPlannedWeek = (block: BlockRow) => Math.min(block.planned_week_count ?? 0, kMaxStoredBlockWeeks);

/** How many weeks a block is meant to run: its chosen length, or the weeks it already has. */
export function blockLength(data: AccountData, block: BlockRow): number {
  return lastPlannedWeek(block) || weeksOf(data, block.id).reduce((highest, week) => Math.max(highest, week.number), 1);
}

export interface PlannedWeek {
  id: string;
  number: number;
  /** Whether the week exists as a row yet. A planned week is stored the first time it is used. */
  stored: boolean;
}

/** Every week of a block, 1 to its length, with the deterministic ID an unstored one will get. */
export function plannedWeeks(data: AccountData, block: BlockRow): PlannedWeek[] {
  const byNumber = new Map<number, PlannedWeek>();
  for (const week of weeksOf(data, block.id)) {
    if (!byNumber.has(week.number)) byNumber.set(week.number, { id: week.id, number: week.number, stored: true });
  }
  for (let number = 1; number <= (lastPlannedWeek(block) || 1); number++) {
    if (!byNumber.has(number)) {
      byNumber.set(number, { id: lazyWeekId(block.split_id, block.id, number), number, stored: false });
    }
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

export function progressOf(data: AccountData, planId: string): ProgressRow | undefined {
  return Object.values(data.progress).find((row) => row.deleted_at === null && row.plan_id === planId);
}

export const isCompleted = (session: SessionRow) => session.data.isCompleted !== false;

/** When a workout happened, as wall-clock time: the app files and shows it this way. */
export const sessionDate = (session: SessionRow): Date =>
  parseAppDate(session.data.date) ?? parseAppDate(session.date) ?? new Date(0);

/** Newest first: by date, then by when it was started, then by ID. */
export function compareNewestFirst(a: SessionRow, b: SessionRow) {
  const byDate = sessionDate(b).getTime() - sessionDate(a).getTime();
  if (byDate !== 0) return byDate;
  const left = parseAppDate(a.data.startedAt)?.getTime() ?? null;
  const right = parseAppDate(b.data.startedAt)?.getTime() ?? null;
  if (left !== right) {
    if (left === null) return 1;
    if (right === null) return -1;
    return right - left;
  }
  return byText(b.id, a.id);
}

/** The logged workouts of a split, newest first. Drafts in progress on a phone are left out. */
export function completedSessions(data: AccountData, splitId: string): SessionRow[] {
  return Object.values(data.sessions)
    .filter((session) => session.deleted_at === null && session.split_id === splitId && isCompleted(session))
    .sort(compareNewestFirst);
}

/** A set that counts once its workout is logged: marked done, or saved before sets were marked. */
export const setsDone = (session: SessionRow) =>
  (session.data.exercises ?? []).flatMap((exercise) => exercise.sets).filter((set) => set.done !== false && set.reps > 0).length;

/**
 * Workouts being logged on a phone right now: the timer ran, or a set is
 * marked done, since the timer is optional. The app's rule
 * (`WorkoutToday.isBegun`); a week that was only opened is not one.
 */
export function openDrafts(data: AccountData, splitId: string): SessionRow[] {
  return Object.values(data.sessions).filter(
    (session) =>
      session.deleted_at === null &&
      session.split_id === splitId &&
      !isCompleted(session) &&
      (session.data.startedAt != null || setsDone(session) > 0),
  );
}

/**
 * A plan's workouts begun and never finished: the timer ran, or a set was
 * marked done. A week that was only opened on a phone is not one. The app's
 * rule (`UnfinishedWorkouts.ofPlan`).
 */
export function unfinishedWorkouts(data: AccountData, planId: string): SessionRow[] {
  return Object.values(data.sessions).filter(
    (session) =>
      session.deleted_at === null &&
      session.plan_id === planId &&
      !isCompleted(session) &&
      (session.data.startedAt != null || (session.data.exercises ?? []).some((exercise) => exercise.sets.some((set) => set.done === true))),
  );
}

let cachedCatalog: { source: AccountData['exercises']; catalog: Catalog } | null = null;
export function catalogOf(data: AccountData): Catalog {
  if (cachedCatalog?.source !== data.exercises) {
    cachedCatalog = { source: data.exercises, catalog: new Catalog(Object.values(data.exercises)) };
  }
  return cachedCatalog.catalog;
}

/** Where a workout sits in its split: block name and week, when its week still exists. */
export function sessionPlace(data: AccountData, session: SessionRow): { block: BlockRow | null; week: number } {
  const week = session.training_week_id ? data.weeks[session.training_week_id] : undefined;
  const block = week ? data.blocks[week.block_id] : undefined;
  return { block: block ?? null, week: week?.number ?? session.week_number };
}

/** The lowest length a block can be given: the highest week anything has reached. */
export function minimumBlockLength(data: AccountData, block: BlockRow): number {
  const own = new Map<string, WeekRow>();
  for (const week of Object.values(data.weeks)) if (week.block_id === block.id) own.set(week.id, week);
  let floor = 1;
  const reach = (id: unknown) => {
    const week = typeof id === 'string' ? own.get(id) : undefined;
    if (week && week.number > floor) floor = week.number;
  };
  for (const week of own.values()) if (week.deleted_at === null) reach(week.id);
  for (const progress of Object.values(data.progress)) {
    if (progress.deleted_at !== null) continue;
    reach(progress.active_week_id);
    for (const id of progress.available_week_ids ?? []) reach(id);
  }
  for (const session of Object.values(data.sessions)) {
    if (session.deleted_at !== null) continue;
    reach(session.training_week_id);
    const evidence = session.data.completionTransition;
    if (evidence) {
      reach(evidence.sourceWeekId);
      reach(evidence.nextWeekId);
    }
  }
  return floor;
}

export type BlockDeletionBlocker = 'lastBlock' | 'hasWorkouts' | 'workoutInBlock';

/** Why a block cannot be deleted, or null. The server checks again when it deletes. */
export function blockDeletionBlocker(data: AccountData, block: BlockRow): BlockDeletionBlocker | null {
  if (blocksOf(data, block.split_id).every((other) => other.id === block.id)) return 'lastBlock';
  const own = new Set(Object.values(data.weeks).filter((week) => week.block_id === block.id).map((week) => week.id));
  if (
    Object.values(data.sessions).some(
      (session) => session.deleted_at === null && session.training_week_id !== null && own.has(session.training_week_id),
    )
  ) {
    return 'hasWorkouts';
  }
  if (Object.values(data.progress).some((row) => row.deleted_at === null && own.has(row.active_week_id))) {
    return 'workoutInBlock';
  }
  return null;
}
