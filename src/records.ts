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

/** Which set is marked as a record: the first of the heaviest, if nothing lifted before was as heavy. -1 for none. */
export const recordAt = (sets: readonly LoggedSet[], before: readonly LoggedSet[]) => {
  const heaviest = Math.max(...sets.map((set) => set.weight));
  return before.some((set) => set.weight >= heaviest) ? -1 : sets.findIndex((set) => set.weight === heaviest);
};
