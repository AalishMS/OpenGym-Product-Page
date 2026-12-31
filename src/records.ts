/**
 * How the app judges a set, for the page's own demo. The rules are its
 * StatisticsAnalyticsService and LiveRecordTracker, cut down to one lift.
 */
export interface LoggedSet {
  weight: number;
  reps: number;
}

/** Epley's estimate of a one-rep max. It stops rising at 12 reps, and a set of more than 20 has none. */
export const oneRepMax = ({ weight, reps }: LoggedSet) =>
  (reps > 20 ? 0 : weight * (1 + Math.min(reps, 12) / 30));

/** The set a summary leads with: the most weight, then the most reps. The first wins a tie. */
export const topSet = (sets: readonly LoggedSet[]) =>
  sets.reduce<LoggedSet | null>((best, set) =>
    (!best || set.weight > best.weight || (set.weight === best.weight && set.reps > best.reps) ? set : best), null);

/** A record's estimate leaves out sets of more than 12 reps. */
const recordOneRepMax = (set: LoggedSet) => (set.reps > 12 ? 0 : oneRepMax(set));

/** A gain smaller than this is only a weight changed from pounds and back. */
const SMALLEST_GAIN = 0.001;

/** The first of the best sets by a measure, if it beats every set before. -1 for none. */
const bestAt = (measure: (set: LoggedSet) => number, sets: readonly LoggedSet[], before: readonly LoggedSet[]) => {
  const best = Math.max(...sets.map(measure));
  const previous = Math.max(...before.map(measure));
  return previous > 0 && best > previous + SMALLEST_GAIN ? sets.findIndex((set) => measure(set) === best) : -1;
};

/**
 * Which set is marked as the record of a lift done with weight, or -1 for
 * none. A lift has one, however many of its bests it beat, and it goes to the
 * first of these: the heaviest weight, the highest estimated 1RM, the most
 * weight for as many reps.
 */
export const recordAt = (sets: readonly LoggedSet[], before: readonly LoggedSet[]) => {
  const heaviest = bestAt((set) => set.weight, sets, before);
  if (heaviest >= 0) return heaviest;
  const strongest = bestAt(recordOneRepMax, sets, before);
  if (strongest >= 0) return strongest;
  // A set outdone in the same workout is no best. Of the rest, the fewest reps come first.
  const outdone = (set: LoggedSet, at: number) => sets.some((other, i) =>
    other.reps >= set.reps && other.weight >= set.weight && (other.reps > set.reps || other.weight > set.weight || i < at));
  const [first] = sets
    .filter((set, at) => !outdone(set, at) && bestAt((other) => (other.reps >= set.reps ? other.weight : 0), [set], before) === 0)
    .sort((a, b) => a.reps - b.reps);
  return first ? sets.indexOf(first) : -1;
};
