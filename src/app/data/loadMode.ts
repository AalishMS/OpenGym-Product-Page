import { formatEntryWeight, kilogramsFromEntry, type WeightUnit } from '../lib/format';
import type { Catalog } from './catalog';

/**
 * How an exercise's weights read, by the app's rule (`load_mode.dart`).
 * Storage never changes: weights are kilograms and help is a negative weight,
 * so 20 kg of help on a pull-up is -20. Only entry and display differ.
 */
export type LoadMode =
  /** Plain load on a bar, machine or dumbbell. */
  | 'weight'
  /** Bodyweight plus what is added; 0 is bodyweight. */
  | 'added'
  /** A counterweight or band helps: the figure is how much. */
  | 'assisted';

interface Movement {
  name: string;
  exerciseId: string | null;
  loadMode?: unknown;
}

/**
 * The type chosen for the exercise, else assisted when its sets already carry
 * help or its name says so, added for a bodyweight movement, else plain weight.
 */
export function loadModeOf(catalog: Catalog, exercise: Movement, sets: readonly { weight: number }[]): LoadMode {
  if (typeof exercise.loadMode === 'string') {
    return exercise.loadMode === 'added' || exercise.loadMode === 'assisted' ? exercise.loadMode : 'weight';
  }
  const label = catalog.label(exercise.name, exercise.exerciseId).toLowerCase();
  if (sets.some((set) => set.weight < 0) || label.includes('assisted')) return 'assisted';
  return catalog.kindOf(exercise.name, exercise.exerciseId) === 'bodyweight' ? 'added' : 'weight';
}

/**
 * How an editor takes the weights. It is the exercise's type, except when a
 * single column of help, or of load, would misread some of its sets: those are
 * entered with their sign, as added weight is, and a minus means help.
 */
export function entryModeOf(catalog: Catalog, exercise: Movement, sets: readonly { weight: number }[]): LoadMode {
  const mode = loadModeOf(catalog, exercise, sets);
  const misread = mode === 'assisted' ? sets.some((set) => set.weight > 0) : sets.some((set) => set.weight < 0);
  return misread ? 'added' : mode;
}

/** A stored weight as its field shows it, in the person's unit. */
export const shownEntry = (mode: LoadMode, kilograms: number, unit: WeightUnit) =>
  Number(formatEntryWeight(mode === 'assisted' ? Math.abs(kilograms) : kilograms, unit));

/** The kilograms to store for what was typed over [original]. */
export function storedEntry(mode: LoadMode, entered: number, unit: WeightUnit, original: number): number {
  if (mode !== 'assisted') return kilogramsFromEntry(entered, unit, original);
  const help = Math.abs(kilogramsFromEntry(entered, unit, Math.abs(original)));
  return help === 0 ? 0 : -help;
}
