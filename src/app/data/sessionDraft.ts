import type { Catalog } from './catalog';
import { loadModeOf } from './loadMode';
import { compareNewestFirst, isCompleted, sessionDate } from './selectors';
import type { LoggedExercise, LoggedSet, SessionRow } from './types';

/** A set as an editor holds it. One with no weight yet has null there, which is never saved: the app can't read it. */
export interface DraftSet {
  reps: number;
  weight: number | null;
  rpe: number | null;
  note: string | null;
  [key: string]: unknown;
}

/** An exercise as an editor holds it: a logged one, whose sets may still lack a weight. */
export interface DraftExercise {
  name: string;
  exerciseId: string | null;
  sets: DraftSet[];
  note: string | null;
  loadMode?: string | null;
  [key: string]: unknown;
}

/**
 * Whether a set at 0 in [exercise] would be one with no weight yet, since 0 kg
 * is rarely what was lifted. A set done at 0, here or in [previous] (the
 * exercise's last log), says 0 is how the person logs it. Added load,
 * assistance and holds read 0 as bodyweight. The app's rule
 * (`WorkoutToday.missingWeights`).
 */
export function needsWeight(catalog: Catalog, exercise: DraftExercise, previous: readonly LoggedSet[]): boolean {
  return (
    !catalog.isTimed(exercise.name, exercise.exerciseId) &&
    ![...exercise.sets, ...previous].some((set) => set.done !== false && set.reps > 0 && set.weight === 0) &&
    loadModeOf(catalog, exercise, exercise.sets) === 'weight'
  );
}

/** The sets last logged for [exercise] in the same plan before [session]. */
export function previousSets(
  catalog: Catalog,
  sessions: Iterable<SessionRow>,
  session: SessionRow,
  exercise: Pick<DraftExercise, 'name' | 'exerciseId'>,
): LoggedSet[] {
  const id = catalog.identity(exercise.name, exercise.exerciseId);
  const earlier = [...sessions]
    .filter(
      (other) =>
        other.deleted_at === null &&
        isCompleted(other) &&
        other.split_id === session.split_id &&
        (session.plan_id === null ? other.plan_name === session.plan_name : other.plan_id === session.plan_id) &&
        sessionDate(other) < sessionDate(session),
    )
    .sort(compareNewestFirst);
  for (const other of earlier) {
    const match = (other.data.exercises ?? []).find(
      (entry) => catalog.identity(entry.name, entry.exerciseId) === id && entry.sets.some((set) => set.reps > 0),
    );
    if (match) return match.sets;
  }
  return [];
}

/** The first set that can't be saved: it was done, has no weight yet, and [asksWeight] (`needsWeight`) of its exercise. */
export function firstMissingWeight(
  exercises: readonly DraftExercise[],
  asksWeight: (exercise: DraftExercise) => boolean,
): { exercise: number; set: number } | null {
  for (const [index, exercise] of exercises.entries()) {
    const set = exercise.sets.findIndex((entry) => entry.weight === null && entry.reps > 0);
    if (set >= 0 && asksWeight(exercise)) return { exercise: index, set };
  }
  return null;
}

/** The draft as it is stored, with a number for every weight. Ask for the missing ones first. */
export const loggedExercises = (exercises: readonly DraftExercise[]): LoggedExercise[] =>
  exercises.map((exercise) => ({ ...exercise, sets: exercise.sets.map((set) => ({ ...set, weight: set.weight ?? 0 })) }));

/** Where a logged exercise's left-out rows sat among its rows, when the app saved that. */
function omittedRowsOf(exercise: DraftExercise): number[] {
  const rows = (exercise.adjustments as { omittedRows?: unknown } | undefined)?.omittedRows;
  const left = (exercise.unperformed as unknown[] | undefined)?.length ?? 0;
  if (!Array.isArray(rows) || rows.length !== left || !rows.every(Number.isInteger)) return [];
  return rows as number[];
}

/**
 * A set added to a finished workout, starting from the values it most likely
 * had. Rows the workout left for next time are kept in `unperformed`, and the
 * set added is the first of them done late: it leaves the rows kept, or next
 * week would be one set bigger. The app's rule (`WorkoutToday.withLoggedSet`
 * in `workout_today.dart`). [asksWeight] (`needsWeight`) leaves out a weight of
 * 0 rather than taking it for one that was lifted.
 */
export function withAddedSet(exercise: DraftExercise, fallbackReps: number, asksWeight: boolean): DraftExercise {
  const left = (exercise.unperformed as LoggedSet[] | undefined) ?? [];
  const like = left[0]?.reps > 0 ? left[0] : exercise.sets[exercise.sets.length - 1];
  const weight = like?.weight || (asksWeight ? null : 0);
  const added: DraftExercise = {
    ...exercise,
    sets: [...exercise.sets, { reps: like?.reps ?? fallbackReps, weight, rpe: null, note: null }],
  };
  if (left.length === 0) return added;

  const { unperformed: _, adjustments, ...rest } = added;
  const { omittedRows: __, ...kept } = (adjustments ?? {}) as Record<string, unknown>;
  const omitted = omittedRowsOf(exercise).slice(1);
  if (omitted.length > 0) kept.omittedRows = omitted;
  return {
    ...rest,
    ...(left.length > 1 ? { unperformed: left.slice(1) } : {}),
    ...(Object.keys(kept).length > 0 ? { adjustments: kept } : {}),
  } as DraftExercise;
}

/**
 * The seconds to save for a duration shown as [minutes]. An untouched one
 * keeps its exact stored seconds. A workout finished without its timer has
 * none, and stays that way: 0 minutes is no duration, never one of 0.
 */
export function savedDuration(minutes: number | null, openedSeconds: number | null): number | null {
  if (minutes === shownMinutes(openedSeconds)) return openedSeconds;
  return minutes ? minutes * 60 : null;
}

export const shownMinutes = (seconds: number | null) => (seconds === null ? null : Math.round(seconds / 60));
