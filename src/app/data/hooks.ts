import { useMemo } from 'react';
import { useSettings } from '../lib/settings';
import { activeSplitId, blocksOf, catalogOf, completedSessions, plansOf } from './selectors';
import { recordEvents } from './stats';
import { useStore } from './store';

/** What every screen reads: the account's rows and the active split's views over them. */
export function useTraining() {
  const data = useStore((state) => state.data);
  const settings = useSettings();
  const splitId = activeSplitId(data) ?? '';
  return useMemo(() => {
    const catalog = catalogOf(data);
    const sessions = completedSessions(data, splitId);
    return {
      data,
      settings,
      unit: settings.unit,
      splitId,
      split: data.splits[splitId],
      catalog,
      plans: plansOf(data, splitId),
      blocks: blocksOf(data, splitId),
      /** Logged workouts of the active split, newest first. */
      sessions,
    };
  }, [data, settings, splitId]);
}

/** The active split's personal records, newest first. Worked out once per change of the data. */
export function useRecords() {
  const { catalog, sessions } = useTraining();
  return useMemo(() => recordEvents(catalog, sessions), [catalog, sessions]);
}
