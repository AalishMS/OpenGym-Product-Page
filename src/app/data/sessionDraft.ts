import type { LoggedExercise, LoggedSet } from './types';

/** Where a logged exercise's left-out rows sat among its rows, when the app saved that. */
function omittedRowsOf(exercise: LoggedExercise): number[] {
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
 * in `workout_today.dart`).
 */
export function withAddedSet(exercise: LoggedExercise, fallbackReps: number): LoggedExercise {
  const left = (exercise.unperformed as LoggedSet[] | undefined) ?? [];
  const like = left[0]?.reps > 0 ? left[0] : exercise.sets[exercise.sets.length - 1];
  const added: LoggedExercise = {
    ...exercise,
    sets: [...exercise.sets, { reps: like?.reps ?? fallbackReps, weight: like?.weight ?? 0, rpe: null, note: null }],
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
  } as LoggedExercise;
}
