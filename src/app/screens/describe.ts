import type { Catalog } from '../data/catalog';
import { recordTitle, type RecordAchievement } from '../data/stats';
import type { AccountData } from '../data/store';
import { progressOf } from '../data/selectors';
import type { LoggedSet, SessionRow } from '../data/types';
import {
  formatEstimate,
  formatLoad,
  formatNumber,
  formatWeightWithUnit,
  kilogramsToUnit,
  type WeightUnit,
} from '../lib/format';

/** Words for what the rows hold, shared by the screens. */

/** Where a plan is in its split: the block and week its next workout belongs to. */
export function planPosition(data: AccountData, planId: string): { text: string; complete: boolean } | null {
  const progress = progressOf(data, planId);
  const week = progress ? data.weeks[progress.active_week_id] : undefined;
  const block = week ? data.blocks[week.block_id] : undefined;
  if (!progress || !week || !block) return null;
  return { text: `${block.name}, week ${week.number}`, complete: progress.state === 'awaitingBoundary' };
}

/** A hold's length: `45 s`, `1:30`. */
export function formatHold(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** A total lifted, in the person's unit: `12,450 kg`. */
export const formatVolume = (kg: number, unit: WeightUnit) => `${formatNumber(kilogramsToUnit(kg, unit))} ${unit}`;

/** One set as it reads in a list: `62.5 kg × 8`, `Bodyweight × 12`, `20 kg assist × 6`, `45 s`. */
export function describeSet(set: Pick<LoggedSet, 'reps' | 'weight'>, unit: WeightUnit, timed: boolean): string {
  if (timed) return set.weight > 0 ? `${formatWeightWithUnit(set.weight, unit)} for ${formatHold(set.reps)}` : formatHold(set.reps);
  return `${formatLoad(set.weight, unit)} × ${set.reps}`;
}

/** A best as a value to read beside its title. Most reps with weight names its set, since reps alone don't say the load. */
export function describeRecord(record: RecordAchievement, unit: WeightUnit): string {
  switch (record.type) {
    case 'estimatedOneRepMax':
      return `${formatEstimate(record.value, unit)} ${unit}`;
    case 'heaviestWeight':
      return formatWeightWithUnit(record.value, unit);
    case 'repBest':
      return formatLoad(record.value, unit);
    case 'mostReps':
      return record.setWeight > 0 ? describeSet({ weight: record.setWeight, reps: record.setReps }, unit, false) : `${record.value} reps`;
    case 'longestHold':
      return formatHold(record.value);
  }
}

/** What a best beat. */
export function describePrevious(record: RecordAchievement, unit: WeightUnit): string {
  const previous = record.previousValue;
  switch (record.type) {
    case 'estimatedOneRepMax':
      return `${formatEstimate(previous, unit)} ${unit}`;
    case 'heaviestWeight':
    case 'repBest':
      return formatLoad(previous, unit);
    case 'mostReps':
      return `${previous} reps`;
    case 'longestHold':
      return formatHold(previous);
  }
}

/** The bests a record holds besides the one it is known by: `Also estimated 1RM 99.2 kg, 5-rep best 85 kg`. */
export function describeOtherBests(others: readonly RecordAchievement[], unit: WeightUnit): string {
  const bests = others.map((best) => {
    const title = recordTitle(best.type, best.reps);
    return `${title.charAt(0).toLowerCase()}${title.slice(1)} ${describeRecord(best, unit)}`;
  });
  return `Also ${bests.join(', ')}`;
}

/** The movements of a workout or plan as one line: `Bench Press, Row, Curl +2`. */
export function exerciseLine(
  catalog: Catalog,
  exercises: readonly { name: string; exerciseId: string | null }[],
  limit = 3,
): string {
  const names = exercises.map((exercise) => catalog.label(exercise.name, exercise.exerciseId));
  return names.length <= limit ? names.join(', ') : `${names.slice(0, limit).join(', ')} +${names.length - limit}`;
}

export const durationOf = (session: SessionRow): number | null =>
  typeof session.data.durationSeconds === 'number' && session.data.durationSeconds > 0 ? session.data.durationSeconds : null;

/** A point on a lift's line, in the words of what it measures. */
export function formatMetric(
  value: number,
  metric: import('../data/stats').Metric,
  fallback: import('../data/stats').ProgressFallback,
  unit: WeightUnit,
): string {
  if (fallback === 'bestReps') return `${Math.round(value)} reps`;
  if (fallback === 'bestTime') return formatHold(Math.round(value));
  if (fallback === 'assistance') return `${formatWeightWithUnit(value, unit)} assist`;
  switch (metric) {
    case 'estimatedOneRepMax':
      return `${formatEstimate(value, unit)} ${unit}`;
    case 'bestWeight':
      return formatWeightWithUnit(value, unit);
    case 'bestSetVolume':
    case 'sessionVolume':
      return formatVolume(value, unit);
    case 'totalReps':
      return `${Math.round(value)} reps`;
    case 'totalSets':
      return `${Math.round(value)} sets`;
  }
}

/** What a lift's line is called when its measure cannot apply to it. */
export const fallbackLabel = (fallback: import('../data/stats').ProgressFallback): string | null =>
  fallback === 'bestReps' ? 'Best reps' : fallback === 'bestTime' ? 'Longest hold' : fallback === 'assistance' ? 'Least assistance' : null;
