import { startOfWeek } from '../lib/time';
import type { Catalog } from './catalog';
import { lastPlannedWeek, sessionDate } from './selectors';
import type { AccountData } from './store';
import type { BlockRow, LoggedSet, SessionRow, WeekRow } from './types';

/**
 * The app's training statistics (`StatisticsAnalyticsService`), rule for
 * rule, so a number here is the number on the phone. Every function takes
 * the completed, live workouts of one split.
 */

export const PERIODS = [
  { id: 'fourWeeks', label: '4 weeks', short: '4W', weeks: 4 },
  { id: 'twelveWeeks', label: '12 weeks', short: '12W', weeks: 12 },
  { id: 'sixMonths', label: '6 months', short: '6M', weeks: 26 },
  { id: 'oneYear', label: '1 year', short: '1Y', weeks: 52 },
  { id: 'allTime', label: 'All time', short: 'All', weeks: null },
] as const;
export type Period = (typeof PERIODS)[number]['id'];

export const METRICS = [
  {
    id: 'estimatedOneRepMax',
    label: 'Estimated 1RM',
    short: 'Est. 1RM',
    description: 'The most you could lift for one rep, estimated from your best set.',
  },
  { id: 'bestWeight', label: 'Best weight', short: 'Top weight', description: 'The heaviest weight you lifted each workout.' },
  {
    id: 'bestSetVolume',
    label: 'Best set volume',
    short: 'Best set',
    description: 'Your biggest single set each workout: weight × reps.',
  },
  {
    id: 'sessionVolume',
    label: 'Session volume',
    short: 'Volume',
    description: 'Weight × reps, added up over every set each workout.',
  },
  { id: 'totalReps', label: 'Total reps', short: 'Reps', description: 'All the reps you did each workout.' },
  { id: 'totalSets', label: 'Total sets', short: 'Sets', description: 'How many sets you did each workout.' },
] as const;
export type Metric = (typeof METRICS)[number]['id'];

export type RecordType = 'heaviestWeight' | 'mostReps' | 'longestHold' | 'estimatedOneRepMax' | 'repBest';

export function recordTitle(type: RecordType, reps?: number | null): string {
  switch (type) {
    case 'estimatedOneRepMax':
      return 'Estimated 1RM';
    case 'heaviestWeight':
      return 'Heaviest weight';
    case 'repBest':
      return reps == null ? 'Rep-count best' : `${reps}-rep best`;
    case 'mostReps':
      return 'Most reps';
    case 'longestHold':
      return 'Longest hold';
  }
}

/** Epley is trusted to 12 reps; longer sets read as 12, and give a trend no estimate past 20. */
const kEpleyMaxReps = 12;
const kEstimateMaxReps = 20;

type SetLike = Pick<LoggedSet, 'reps' | 'weight'>;

/** The estimated 1RM a set gives a trend. Needs added load. */
export function estimatedOneRepMax(set: SetLike): number {
  return set.reps > kEstimateMaxReps ? 0 : recordOneRepMax(set);
}
/**
 * The estimated 1RM a set gives a record: a longer set counts as its first 12
 * reps, at any length, so one more rep never loses a record. It leaves that
 * same bar for later workouts, or repeating it would be a record every time.
 */
export function recordOneRepMax(set: SetLike): number {
  if (set.weight <= 0 || set.reps < 1) return 0;
  return set.weight * (1 + Math.min(set.reps, kEpleyMaxReps) / 30);
}
/** Assistance is not load: it adds nothing to volume, like bodyweight. */
export const loadOf = (set: SetLike) => (set.weight > 0 ? set.weight : 0);
export const assistanceOf = (set: SetLike) => (set.weight < 0 ? -set.weight : 0);

const time = (session: SessionRow) => sessionDate(session).getTime();
const chronological = (a: SessionRow, b: SessionRow) => time(a) - time(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const performed = (sets: readonly LoggedSet[]) => sets.filter((set) => set.reps > 0);

export interface SessionStatistics {
  volume: number;
  reps: number;
  sets: number;
}

export function sessionStatistics(catalog: Catalog, session: SessionRow): SessionStatistics {
  let volume = 0;
  let reps = 0;
  let sets = 0;
  for (const exercise of session.data.exercises ?? []) {
    // A timed set's reps are seconds: it counts as a set, not as reps.
    const timed = catalog.isTimed(exercise.name, exercise.exerciseId);
    for (const set of performed(exercise.sets)) {
      sets++;
      if (timed) continue;
      reps += set.reps;
      volume += loadOf(set) * set.reps;
    }
  }
  return { volume, reps, sets };
}

/** The workouts inside a period of whole calendar weeks ending with this week. */
export function sessionsInPeriod(sessions: readonly SessionRow[], period: Period, weekStart: number, now = new Date()) {
  const weeks = PERIODS.find((entry) => entry.id === period)?.weeks ?? null;
  if (weeks === null) return [...sessions];
  const current = startOfWeek(now, weekStart);
  const start = new Date(current.getFullYear(), current.getMonth(), current.getDate() - (weeks - 1) * 7).getTime();
  const end = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 7).getTime();
  return sessions.filter((session) => time(session) >= start && time(session) < end);
}

export interface WeeklyValue {
  weekStart: Date;
  volume: number;
  workouts: number;
  sets: number;
}

/** Volume, workouts and sets per calendar week, gaps included, from the first trained week through this one. */
export function weeklyTraining(
  catalog: Catalog,
  sessions: readonly SessionRow[],
  weekStart: number,
  options: { exerciseId?: string; now?: Date; weeks?: number | null } = {},
): WeeklyValue[] {
  const current = startOfWeek(options.now ?? new Date(), weekStart);
  const end = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 7).getTime();
  const totals = new Map<number, WeeklyValue>();
  for (const session of sessions) {
    if (time(session) >= end) continue;
    let sets = 0;
    let volume = 0;
    for (const exercise of session.data.exercises ?? []) {
      if (options.exerciseId && catalog.identity(exercise.name, exercise.exerciseId) !== options.exerciseId) continue;
      const timed = catalog.isTimed(exercise.name, exercise.exerciseId);
      for (const set of performed(exercise.sets)) {
        sets++;
        if (!timed) volume += loadOf(set) * set.reps;
      }
    }
    if (sets === 0) continue;
    const week = startOfWeek(sessionDate(session), weekStart);
    const entry = totals.get(week.getTime()) ?? { weekStart: week, volume: 0, workouts: 0, sets: 0 };
    entry.volume += volume;
    entry.sets += sets;
    entry.workouts++;
    totals.set(week.getTime(), entry);
  }
  // A workout dated in the wrong century gets no bar, and neither does every week since.
  const earliest = new Date(current.getFullYear() - 100, 0, 1);
  let first = current;
  for (const { weekStart: week } of totals.values()) if (week > earliest && week < first) first = week;
  if (options.weeks != null) {
    first = new Date(current.getFullYear(), current.getMonth(), current.getDate() - (options.weeks - 1) * 7);
  }
  const result: WeeklyValue[] = [];
  for (let week = first; week <= current; week = new Date(week.getFullYear(), week.getMonth(), week.getDate() + 7)) {
    result.push(totals.get(week.getTime()) ?? { weekStart: week, volume: 0, workouts: 0, sets: 0 });
  }
  return result;
}

// ─── Records ───

/** One best a set beat. */
export interface RecordAchievement {
  type: RecordType;
  value: number;
  setWeight: number;
  setReps: number;
  /** The rep count of a rep best. */
  reps: number | null;
  previousValue: number;
  exerciseIndex: number;
  setIndex: number;
}

/**
 * One record: a lift that beat an earlier best in one workout, however many of
 * its bests that was. Every count of records counts these.
 */
export interface RecordEvent {
  exerciseName: string;
  exerciseId: string;
  session: SessionRow;
  /**
   * Every best the lift beat: heaviest weight, most reps at bodyweight,
   * longest hold, estimated 1RM, most reps with weight or assistance, then its
   * rep bests. The record is known by the first, whose set carries the trophy.
   */
  achievements: RecordAchievement[];
}

interface PerformedSet {
  exerciseIndex: number;
  setIndex: number;
  weight: number;
  reps: number;
}
interface PerformedLift {
  name: string;
  timed: boolean;
  sets: PerformedSet[];
}

/** On a tie the set with more reps did more: 70 kg × 13 beside 70 kg × 12 for one. Then the first wins. */
const top = (sets: PerformedSet[], measure: (set: PerformedSet) => number) =>
  sets.reduce((a, b) => {
    const gain = measure(b) - measure(a);
    return gain > 0 || (gain === 0 && b.reps > a.reps) ? b : a;
  });
const achievement = (
  set: PerformedSet,
  type: RecordType,
  value: number,
  previousValue: number,
  reps: number | null = null,
): RecordAchievement => ({
  type,
  value,
  setWeight: set.weight,
  setReps: set.reps,
  reps,
  previousValue,
  exerciseIndex: set.exerciseIndex,
  setIndex: set.setIndex,
});

/**
 * A weight converted from pounds or worked out by a progression can differ
 * from the same weight typed by hand in its last decimals. Only a gain above
 * this many kilograms is one.
 */
const kSmallestGain = 0.001;
const beats = (value: number, previous: number) => value > previous + kSmallestGain;

class RecordState {
  heaviestWeight: number | null = null;
  estimatedOneRepMax: number | null = null;
  repBests = new Map<number, number>();
  /**
   * The least assisted weight for each rep count: from assisted sets and, once
   * there are any, from every unassisted set the lift ever had, so going
   * unassisted beats any assistance the first time only.
   */
  assistedRepBests = new Map<number, number>();
  mostReps: number | null = null;
  longestHold: number | null = null;

  private static bestForAtLeast(bests: Map<number, number>, reps: number): number | null {
    let best: number | null = null;
    for (const [count, weight] of bests) if (count >= reps && (best === null || weight > best)) best = weight;
    return best;
  }

  /** Sets that beat the heaviest weight previously lifted for their reps or more, unmatched within the workout. */
  private static repBestSets(sets: PerformedSet[], bests: Map<number, number>): PerformedSet[] {
    const result: PerformedSet[] = [];
    sets.forEach((set, index) => {
      const matched = sets.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          other.reps >= set.reps &&
          other.weight >= set.weight &&
          (other.reps > set.reps || other.weight > set.weight || otherIndex < index),
      );
      if (matched) return;
      const previous = RecordState.bestForAtLeast(bests, set.reps);
      if (previous !== null && beats(set.weight, previous)) result.push(set);
    });
    return result.sort((a, b) => a.reps - b.reps);
  }

  /**
   * The longest set with more reps than any before it, at no less than the
   * weight of the longest there was: 70 kg × 13 after 70 kg × 12, but not
   * 40 kg × 14 after that. Shorter sets that qualify count, so a longer,
   * lighter set can't hide one. On equal reps the heavier set wins.
   */
  private static mostRepsOf(sets: PerformedSet[], bests: Map<number, number>): RecordAchievement[] {
    if (bests.size === 0) return [];
    const longest = Math.max(...bests.keys());
    const longer = sets.filter((set) => set.reps > longest && !beats(bests.get(longest)!, set.weight));
    if (longer.length === 0) return [];
    const most = longer.reduce((a, b) => (b.reps > a.reps || (b.reps === a.reps && b.weight > a.weight) ? b : a));
    return [achievement(most, 'mostReps', most.reps, longest)];
  }

  /** What a lift beat, in the order [RecordEvent.achievements] promises. */
  achievements(lift: PerformedLift): RecordAchievement[] {
    if (lift.timed) {
      const held = top(lift.sets, (set) => set.reps);
      if (this.longestHold === null || held.reps <= this.longestHold) return [];
      return [achievement(held, 'longestHold', held.reps, this.longestHold)];
    }
    const result: RecordAchievement[] = [];
    const weighted = lift.sets.filter((set) => set.weight > 0);
    const bodyweight = lift.sets.filter((set) => set.weight === 0);
    const assisted = lift.sets.filter((set) => set.weight < 0);
    if (weighted.length > 0) {
      const heaviest = top(weighted, (set) => set.weight);
      if (this.heaviestWeight !== null && beats(heaviest.weight, this.heaviestWeight)) {
        result.push(achievement(heaviest, 'heaviestWeight', heaviest.weight, this.heaviestWeight));
      }
    }
    let mostAtBodyweight = false;
    if (bodyweight.length > 0) {
      const most = top(bodyweight, (set) => set.reps);
      if (this.mostReps !== null && most.reps > this.mostReps) {
        result.push(achievement(most, 'mostReps', most.reps, this.mostReps));
        mostAtBodyweight = true;
      }
    }
    if (weighted.length > 0) {
      const strongest = top(weighted, recordOneRepMax);
      if (this.estimatedOneRepMax !== null && beats(recordOneRepMax(strongest), this.estimatedOneRepMax)) {
        result.push(achievement(strongest, 'estimatedOneRepMax', recordOneRepMax(strongest), this.estimatedOneRepMax));
      }
    }
    // No help is the least help, so bodyweight sets join the assisted ones once there is assisted history to beat.
    const assistedSets = [...assisted, ...(this.assistedRepBests.size > 0 ? bodyweight : [])];
    result.push(...RecordState.mostRepsOf(weighted, this.repBests));
    if (!mostAtBodyweight) result.push(...RecordState.mostRepsOf(assistedSets, this.assistedRepBests));
    for (const set of RecordState.repBestSets(weighted, this.repBests)) {
      result.push(achievement(set, 'repBest', set.weight, RecordState.bestForAtLeast(this.repBests, set.reps)!, set.reps));
    }
    // Less help for the same reps is a rep best; no help at all beats any help.
    for (const set of RecordState.repBestSets(assistedSets, this.assistedRepBests)) {
      result.push(
        achievement(set, 'repBest', set.weight, RecordState.bestForAtLeast(this.assistedRepBests, set.reps)!, set.reps),
      );
    }
    return result;
  }

  absorb(lift: PerformedLift) {
    if (lift.timed) {
      for (const set of lift.sets) if (set.reps > (this.longestHold ?? 0)) this.longestHold = set.reps;
      return;
    }
    for (const set of lift.sets.filter((entry) => entry.weight > 0)) {
      if (set.weight > (this.heaviestWeight ?? 0)) this.heaviestWeight = set.weight;
      const e1rm = recordOneRepMax(set);
      if (e1rm > 0 && e1rm > (this.estimatedOneRepMax ?? 0)) this.estimatedOneRepMax = e1rm;
      if (set.weight > (this.repBests.get(set.reps) ?? -Infinity)) this.repBests.set(set.reps, set.weight);
    }
    for (const set of lift.sets.filter((entry) => entry.weight < 0)) {
      if (set.weight > (this.assistedRepBests.get(set.reps) ?? -Infinity)) this.assistedRepBests.set(set.reps, set.weight);
      this.heaviestWeight ??= 0;
    }
    for (const set of lift.sets.filter((entry) => entry.weight === 0)) {
      if (set.reps > (this.mostReps ?? 0)) this.mostReps = set.reps;
      // Bodyweight sets are a heaviest-weight baseline of zero: the first added load after them is a record.
      this.heaviestWeight ??= 0;
    }
    if (this.assistedRepBests.size > 0) {
      // No help at all for this many reps, whenever it was: any best for fewer reps follows from it.
      const unassisted = Math.max(this.mostReps ?? 0, ...this.repBests.keys());
      if (unassisted > 0) this.assistedRepBests.set(unassisted, 0);
    }
  }
}

/**
 * Every record, newest workout first. A lift's first workout sets its
 * baselines and earns nothing; after that each workout is compared with the
 * workouts before it, never with its own sets. More weight × reps than before
 * is not a best by itself: 70 kg × 8 after 100 kg × 5 is the easier set.
 */
export function recordEvents(catalog: Catalog, sessions: readonly SessionRow[]): RecordEvent[] {
  const states = new Map<string, RecordState>();
  const events: RecordEvent[] = [];
  for (const session of [...sessions].sort(chronological)) {
    const lifts = new Map<string, PerformedLift>();
    (session.data.exercises ?? []).forEach((exercise, exerciseIndex) => {
      exercise.sets.forEach((set, setIndex) => {
        if (set.reps <= 0) return;
        const id = catalog.identity(exercise.name, exercise.exerciseId);
        let lift = lifts.get(id);
        if (!lift) {
          lift = { name: catalog.get(id)?.name ?? exercise.name, timed: catalog.isTimed(exercise.name, exercise.exerciseId), sets: [] };
          lifts.set(id, lift);
        }
        lift.sets.push({ exerciseIndex, setIndex, weight: set.weight, reps: set.reps });
      });
    });
    for (const [id, lift] of lifts) {
      const state = states.get(id);
      if (!state) {
        const fresh = new RecordState();
        fresh.absorb(lift);
        states.set(id, fresh);
        continue;
      }
      const achievements = state.achievements(lift);
      state.absorb(lift);
      if (achievements.length > 0) events.push({ exerciseName: lift.name, exerciseId: id, session, achievements });
    }
  }
  return events.sort((a, b) => chronological(b.session, a.session));
}

// ─── Lifts ───

/** Every movement with performed sets, by canonical ID, with the name to show. */
export function exerciseDirectory(catalog: Catalog, sessions: readonly SessionRow[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const session of sessions) {
    for (const exercise of session.data.exercises ?? []) {
      if (!exercise.sets.some((set) => set.reps > 0)) continue;
      const id = catalog.identity(exercise.name, exercise.exerciseId);
      if (!names.has(id)) names.set(id, catalog.get(id)?.name ?? exercise.name.trim());
    }
  }
  return names;
}

/** What a lift's line shows when its measure cannot apply: reps for bodyweight, seconds for a hold, help for an assisted lift. */
export type ProgressFallback = 'none' | 'bestReps' | 'bestTime' | 'assistance';

export interface ProgressPoint {
  session: SessionRow;
  value: number;
  bestSetWeight: number;
  bestSetReps: number;
}

export interface ExerciseProgress {
  points: ProgressPoint[];
  currentValue: number | null;
  change: number | null;
  bestSetWeight: number | null;
  bestSetReps: number | null;
  fallback: ProgressFallback;
  lowerIsBetter: boolean;
}

const isWeightBased = (metric: Metric) =>
  metric === 'estimatedOneRepMax' || metric === 'bestWeight' || metric === 'bestSetVolume' || metric === 'sessionVolume';

export function exerciseProgress(
  catalog: Catalog,
  sessions: readonly SessionRow[],
  exerciseId: string,
  metric: Metric,
): ExerciseProgress {
  const key = catalog.canonicalId(exerciseId);
  const history: [SessionRow, LoggedSet[]][] = [];
  for (const session of [...sessions].sort(chronological)) {
    const sets = (session.data.exercises ?? [])
      .filter((exercise) => catalog.identity(exercise.name, exercise.exerciseId) === key)
      .flatMap((exercise) => performed(exercise.sets));
    if (sets.length > 0) history.push([session, sets]);
  }
  const all = history.flatMap(([, sets]) => sets);
  const hasAssisted = all.some((set) => set.weight < 0);
  // Assisted history with nothing loaded reads as assistance. Mixed with loaded
  // sets they are different lifts, so weight-based measures leave them out.
  const assistedLift = hasAssisted && all.every((set) => set.weight <= 0);
  const dropAssisted = hasAssisted && !assistedLift;
  const weightBased = isWeightBased(metric);
  const timed = catalog.isTimed(key, key);
  const bodyweight = all.every((set) => set.weight <= 0);
  const fallback: ProgressFallback =
    metric === 'totalSets'
      ? 'none'
      : timed
        ? 'bestTime'
        : assistedLift && weightBased
          ? 'assistance'
          : bodyweight && weightBased
            ? 'bestReps'
            : 'none';
  const size = (set: LoggedSet) => (fallback === 'none' ? set.weight * set.reps : set.reps);
  const beats = (a: LoggedSet, b: LoggedSet) =>
    fallback === 'assistance'
      ? assistanceOf(a) < assistanceOf(b) || (assistanceOf(a) === assistanceOf(b) && a.reps > b.reps)
      : size(a) > size(b);

  const points: ProgressPoint[] = [];
  let overallBest: LoggedSet | null = null;
  for (const [session, performedSets] of history) {
    const sets = dropAssisted && weightBased ? performedSets.filter((set) => set.weight >= 0) : performedSets;
    if (sets.length === 0) continue;
    const bestSet = sets.reduce((a, b) => (beats(b, a) ? b : a));
    const bestE1rm = Math.max(...sets.map(estimatedOneRepMax));
    if (fallback === 'none' && metric === 'estimatedOneRepMax' && bestE1rm === 0) continue;
    let value: number;
    if (fallback === 'bestReps' || fallback === 'bestTime') value = bestSet.reps;
    else if (fallback === 'assistance') value = assistanceOf(bestSet);
    else if (metric === 'estimatedOneRepMax') value = bestE1rm;
    else if (metric === 'bestWeight') value = Math.max(...sets.map((set) => set.weight));
    else if (metric === 'bestSetVolume') value = bestSet.weight * bestSet.reps;
    else if (metric === 'sessionVolume') value = sets.reduce((sum, set) => sum + loadOf(set) * set.reps, 0);
    else if (metric === 'totalReps') value = sets.reduce((sum, set) => sum + set.reps, 0);
    else value = sets.length;
    points.push({ session, value, bestSetWeight: bestSet.weight, bestSetReps: bestSet.reps });
    if (overallBest === null || beats(bestSet, overallBest)) overallBest = bestSet;
  }
  return {
    points,
    currentValue: points.length === 0 ? null : points[points.length - 1].value,
    change: points.length < 2 ? null : points[points.length - 1].value - points[0].value,
    bestSetWeight: overallBest?.weight ?? null,
    bestSetReps: overallBest?.reps ?? null,
    fallback: points.length === 0 ? 'none' : fallback,
    lowerIsBetter: points.length > 0 && fallback === 'assistance',
  };
}

export interface LiftSummary {
  exerciseId: string;
  exerciseName: string;
  progress: ExerciseProgress;
}

/** Every lift with a line to draw for [metric]: the last workout's lifts first, in the order they were done in it. */
export function liftSummaries(catalog: Catalog, sessions: readonly SessionRow[], metric: Metric): LiftSummary[] {
  const summaries: LiftSummary[] = [];
  for (const [exerciseId, exerciseName] of exerciseDirectory(catalog, sessions)) {
    const progress = exerciseProgress(catalog, sessions, exerciseId, metric);
    if (progress.points.length > 0) summaries.push({ exerciseId, exerciseName, progress });
  }
  const last = (lift: LiftSummary) => lift.progress.points[lift.progress.points.length - 1].session;
  // Where a lift comes in the workout it was last trained in.
  const place = (lift: LiftSummary) =>
    last(lift).data.exercises.findIndex((exercise) => catalog.identity(exercise.name, exercise.exerciseId) === lift.exerciseId);
  return summaries.sort((a, b) => chronological(last(b), last(a)) || place(a) - place(b));
}

// ─── Blocks ───

export interface LiftGain {
  exerciseId: string;
  exerciseName: string;
  start: number;
  end: number;
  percent: number;
}

export interface BlockWeekStatistics {
  weekId: string | null;
  number: number;
  workouts: number;
  sets: number;
  volume: number;
}

export interface BlockStatistics {
  block: BlockRow;
  weeks: BlockWeekStatistics[];
  workouts: number;
  sets: number;
  volume: number;
  records: number;
  firstDate: Date | null;
  lastDate: Date | null;
  latestWeekId: string | null;
  gains: LiftGain[];
}

function gainsOf(catalog: Catalog, ordered: readonly SessionRow[]): LiftGain[] {
  const firsts = new Map<string, [string, number]>();
  const lasts = new Map<string, number>();
  for (const session of ordered) {
    const bests = new Map<string, number>();
    const names = new Map<string, string>();
    for (const exercise of session.data.exercises ?? []) {
      if (catalog.isTimed(exercise.name, exercise.exerciseId)) continue;
      const key = catalog.identity(exercise.name, exercise.exerciseId);
      names.set(key, catalog.get(key)?.name ?? exercise.name.trim());
      for (const set of exercise.sets) {
        const value = estimatedOneRepMax(set);
        if (value > (bests.get(key) ?? 0)) bests.set(key, value);
      }
    }
    for (const [key, value] of bests) {
      if (!firsts.has(key)) firsts.set(key, [names.get(key)!, value]);
      lasts.set(key, value);
    }
  }
  const gains: LiftGain[] = [];
  for (const [exerciseId, [exerciseName, start]] of firsts) {
    const end = lasts.get(exerciseId)!;
    if (end > start) gains.push({ exerciseId, exerciseName, start, end, percent: ((end - start) / start) * 100 });
  }
  return gains.sort((a, b) => b.percent - a.percent);
}

/** What was trained in each block and week of a split, with the lifts that grew over the block. */
export function blockStatistics(
  catalog: Catalog,
  data: AccountData,
  sessions: readonly SessionRow[],
  blocks: readonly BlockRow[],
  weeksOf: (blockId: string) => WeekRow[],
  records: readonly RecordEvent[],
): BlockStatistics[] {
  const recordsBySession = new Map<string, number>();
  for (const event of records) recordsBySession.set(event.session.id, (recordsBySession.get(event.session.id) ?? 0) + 1);
  const byWeek = new Map<string, SessionRow[]>();
  for (const session of [...sessions].sort(chronological)) {
    if (!session.training_week_id || !data.weeks[session.training_week_id]) continue;
    const list = byWeek.get(session.training_week_id) ?? [];
    list.push(session);
    byWeek.set(session.training_week_id, list);
  }
  return blocks.map((block) => {
    const weeks = weeksOf(block.id);
    const weekStats: BlockWeekStatistics[] = [];
    const ordered: SessionRow[] = [];
    for (const week of weeks) {
      const own = byWeek.get(week.id) ?? [];
      ordered.push(...own);
      let sets = 0;
      let volume = 0;
      for (const session of own) {
        const stats = sessionStatistics(catalog, session);
        sets += stats.sets;
        volume += stats.volume;
      }
      weekStats.push({ weekId: week.id, number: week.number, workouts: own.length, sets, volume });
    }
    const last = weeks.length === 0 ? 0 : weeks[weeks.length - 1].number;
    for (let number = last + 1; number <= lastPlannedWeek(block); number++) {
      weekStats.push({ weekId: null, number, workouts: 0, sets: 0, volume: 0 });
    }
    weekStats.sort((a, b) => a.number - b.number);
    ordered.sort(chronological);
    return {
      block,
      weeks: weekStats,
      workouts: ordered.length,
      sets: weekStats.reduce((sum, week) => sum + week.sets, 0),
      volume: weekStats.reduce((sum, week) => sum + week.volume, 0),
      records: ordered.reduce((sum, session) => sum + (recordsBySession.get(session.id) ?? 0), 0),
      firstDate: ordered.length > 0 ? sessionDate(ordered[0]) : null,
      lastDate: ordered.length > 0 ? sessionDate(ordered[ordered.length - 1]) : null,
      latestWeekId: ordered.length > 0 ? ordered[ordered.length - 1].training_week_id : null,
      gains: gainsOf(catalog, ordered),
    };
  });
}

// ─── Consistency ───

/** Consecutive calendar weeks with a workout, ending with this week or the last one. */
export function weekStreak(sessions: readonly SessionRow[], weekStart: number, now = new Date()): number {
  const trained = new Set(sessions.map((session) => startOfWeek(sessionDate(session), weekStart).getTime()));
  let week = startOfWeek(now, weekStart);
  // A week still in progress does not break a streak.
  if (!trained.has(week.getTime())) week = new Date(week.getFullYear(), week.getMonth(), week.getDate() - 7);
  let streak = 0;
  while (trained.has(week.getTime())) {
    streak++;
    week = new Date(week.getFullYear(), week.getMonth(), week.getDate() - 7);
  }
  return streak;
}
