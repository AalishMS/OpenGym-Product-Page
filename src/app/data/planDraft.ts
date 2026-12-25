import type { Catalog } from './catalog';
import { loadModeOf, type LoadMode } from './loadMode';
import type { ExerciseTemplate, PlanRow, SetTemplate } from './types';

/**
 * A plan while it is edited. Everything the editor does not show travels with
 * its exercise (`source`) and its sets, and is saved back as it was: the app
 * stores supersets, progression, load types, rep ranges and guidance inside
 * each exercise, and the server replaces the exercise list whole.
 */
export type DraftSet = SetTemplate;

export interface DraftExercise {
  key: string;
  name: string;
  exerciseId: string | null;
  note: string;
  sets: DraftSet[];
  /** The saved exercise this row was opened from; none for one added here. */
  source?: ExerciseTemplate;
  /** The load type taken over with a workout's weights, when it differs from the plan's. */
  loadMode?: LoadMode;
}

export interface Draft {
  name: string;
  color: number | null;
  exercises: DraftExercise[];
}

let nextKey = 1;
export const newKey = () => `exercise-${nextKey++}`;

const setCountOf = (exercise: ExerciseTemplate) => Math.max(exercise.sets ?? 0, exercise.setTargets?.length ?? 0);

export function draftOf(plan: PlanRow | undefined): Draft {
  if (!plan) return { name: '', color: null, exercises: [] };
  return {
    name: plan.name,
    color: plan.plan_color,
    exercises: (plan.data.exercises ?? []).map((exercise) => {
      const targets = exercise.setTargets ?? [];
      const fallback = targets[targets.length - 1] ?? { reps: 8, weight: 0, rpe: null };
      return {
        key: newKey(),
        name: exercise.name,
        exerciseId: exercise.exerciseId,
        note: exercise.note ?? '',
        sets: Array.from({ length: setCountOf(exercise) }, (_, index) => ({ ...(targets[index] ?? fallback) })),
        source: exercise,
      };
    }),
  };
}

/**
 * The settings of [source] that still hold for [count] sets, as the app's plan
 * editor keeps them (`_EditorExercise` in `plan_editor_screen.dart`). A changed
 * count makes the written prescription (`3 x 8-12`) false and a chosen total
 * reps target stale; the app works both out again from the sets.
 */
function settingsFor(source: ExerciseTemplate | undefined, count: number): Partial<ExerciseTemplate> {
  if (!source || setCountOf(source) === count) return { ...source };
  const kept = { ...source };
  delete kept.prescription;
  if (kept.progression && 'targetTotal' in kept.progression) {
    kept.progression = { ...kept.progression };
    delete kept.progression.targetTotal;
  }
  return kept;
}

export const templatesOf = (draft: Draft): ExerciseTemplate[] =>
  draft.exercises.map((exercise) => ({
    ...settingsFor(exercise.source, exercise.sets.length),
    ...(exercise.loadMode ? { loadMode: exercise.loadMode } : {}),
    name: exercise.name,
    exerciseId: exercise.exerciseId,
    sets: exercise.sets.length,
    setTargets: exercise.sets.map((set) => ({ ...set })),
    note: exercise.note.trim() || null,
  }));

/** What a plan's exercise says about its load type. */
export const movementOf = ({ name, exerciseId, loadMode, source }: DraftExercise) => ({
  name,
  exerciseId,
  loadMode: loadMode ?? source?.loadMode,
});

/**
 * The reps and weights of a logged workout as an exercise's targets. Its
 * effort targets and rep ranges stay with their places. The numbers keep the
 * meaning they were logged with ([mode]): help stays help, and load stays load.
 */
export function withTargets(
  catalog: Catalog,
  exercise: DraftExercise,
  targets: readonly { reps: number; weight: number }[],
  mode: LoadMode,
): DraftExercise {
  const current = exercise.sets;
  const sets = targets.map(({ reps, weight }, at) => ({
    ...(current[at] ?? { ...current[current.length - 1], rpe: null }),
    reps,
    weight,
  }));
  return { ...exercise, sets, ...(loadModeOf(catalog, movementOf(exercise), sets) === mode ? {} : { loadMode: mode }) };
}

/** JSON with every object's keys in order: the server returns them in its own. */
export const canonical = (value: unknown) =>
  JSON.stringify(value, (_, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)))
      : inner,
  );

/**
 * What saving [draft] would write. It covers the settings the editor does not
 * show, so a superset made on the phone while the plan is open here is taken
 * over instead of being undone by the next save.
 */
export const signature = (draft: Draft, start: string) =>
  canonical([draft.name.trim(), draft.color, templatesOf(draft), start]);
