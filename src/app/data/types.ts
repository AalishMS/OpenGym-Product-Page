/**
 * Rows exactly as the server stores them and the Android app reads them.
 * The JSON inside `data` mirrors the app's models (`lib/models/*.dart`).
 *
 * Integer fields must stay integers: the app reads `reps`, `sets`, `rpe`,
 * `durationSeconds`, `weekNumber`, `position` and `planColor` with `as int`
 * and sets aside a row where one of them is fractional.
 */

export interface SplitRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_seq: string;
}

export interface SplitPreferenceRow {
  user_id: string;
  active_split_id: string;
  updated_at: string;
  server_seq: string;
}

export interface BlockRow {
  id: string;
  user_id: string;
  split_id: string;
  name: string;
  position: number;
  planned_week_count: number | null;
  planned_week_count_updated_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_seq: string;
}

export interface WeekRow {
  id: string;
  user_id: string;
  split_id: string;
  block_id: string;
  number: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_seq: string;
}

/**
 * What is nested inside a plan's or workout's exercises. The server merges
 * only the top level of `data`, so a save replaces the exercise list whole:
 * copy an exercise or set with everything it holds (`...exercise`) and change
 * what was edited. Rebuilding one from the fields listed here erases the rest,
 * a newer app's fields included. The optional ones are left out when unset.
 */
export interface SetTemplate {
  reps: number;
  weight: number;
  rpe: number | null;
  /** The prescribed rep range; `reps` is the starting value inside it. */
  repsMin?: number | null;
  repsMax?: number | null;
  [key: string]: unknown;
}

export interface ExerciseTemplate {
  name: string;
  exerciseId: string | null;
  /** The authoritative set count, even when `setTargets` is shorter. */
  sets: number;
  setTargets: SetTemplate[] | null;
  note: string | null;
  /** The program's own words for the sets, `3 x 8-12`: true only for the count it names. */
  prescription?: string | null;
  effort?: string | null;
  rest?: string | null;
  /** Neighbours with the same group are a superset. */
  supersetGroup?: string | null;
  progression?: Record<string, unknown> | null;
  loadMode?: string | null;
  [key: string]: unknown;
}

export interface PlanData {
  id: string;
  name: string;
  exercises: ExerciseTemplate[];
  planColor: number | null;
  updatedAt: string | null;
  deletedAt: string | null;
  splitId: string;
  position: number | null;
  [key: string]: unknown;
}

export interface PlanRow {
  id: string;
  user_id: string;
  split_id: string;
  name: string;
  plan_color: number | null;
  data: PlanData;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_seq: string;
}

export interface ProgressRow {
  id: string;
  user_id: string;
  split_id: string;
  plan_id: string;
  active_week_id: string;
  available_week_ids: string[] | null;
  state: 'ready' | 'awaitingBoundary';
  revision: string;
  updated_at: string;
  deleted_at: string | null;
  server_seq: string;
}

export interface LoggedSet {
  reps: number;
  /** Kilograms. Negative means assistance; 0 is bodyweight. */
  weight: number;
  rpe: number | null;
  note: string | null;
  [key: string]: unknown;
}

export interface LoggedExercise {
  name: string;
  exerciseId: string | null;
  sets: LoggedSet[];
  note: string | null;
  loadMode?: string | null;
  [key: string]: unknown;
}

export interface SessionData {
  trainingSchemaVersion: 1;
  trainingWeekId: string | null;
  completionTransition: Record<string, unknown> | null;
  id: string;
  /** Wall-clock time the workout is filed under (zone-less ISO from the app). */
  date: string;
  planName: string;
  planId: string | null;
  weekNumber: number;
  exercises: LoggedExercise[];
  updatedAt: string | null;
  deletedAt: string | null;
  splitId: string;
  isCompleted?: boolean;
  startedAt: string | null;
  timerStartedAt: string | null;
  durationSeconds: number | null;
  planExerciseIds: string[] | null;
  [key: string]: unknown;
}

export interface SessionRow {
  id: string;
  user_id: string;
  split_id: string;
  plan_id: string | null;
  training_week_id: string | null;
  plan_name: string;
  week_number: number;
  date: string;
  data: SessionData;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_seq: string;
}

export interface ExerciseDefinitionData {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  builtIn: boolean;
  mergedIntoId: string | null;
  [key: string]: unknown;
}

export interface ExerciseDefinitionRow {
  id: string;
  user_id: string;
  data: ExerciseDefinitionData;
  updated_at: string;
  server_seq: string;
}

export type TableName =
  | 'splits'
  | 'split_preferences'
  | 'exercise_definitions'
  | 'training_blocks'
  | 'training_weeks'
  | 'workout_plans'
  | 'workout_progress'
  | 'workout_sessions';

export const kDefaultBlockWeeks = 4;
export const kMaxBlockWeeks = 52;
/** The longest block the app reads. Only a damaged row says more. */
export const kMaxStoredBlockWeeks = 520;
export const kMaxSplits = 5;
export const kSplitNameMax = 24;
export const kBlockNameMax = 40;
export const kExerciseNameMax = 100;
export const kNewExerciseSets = 3;
