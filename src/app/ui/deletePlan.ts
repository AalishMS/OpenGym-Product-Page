import { deletePlan, WorkoutChanged } from '../data/mutations';
import { setsDone, unfinishedWorkouts } from '../data/selectors';
import { getState } from '../data/store';
import type { PlanRow } from '../data/types';
import { countOf } from '../lib/format';
import { confirm } from './feedback';

/**
 * Deletes a plan after asking, and says what that does to a workout begun in
 * it and never finished: with the plan gone it can no longer be opened there.
 * Only the phone can finish one, so here it is kept by cancelling. A workout
 * that changes after the question is asked about again. False keeps the plan.
 */
export async function deletePlanAsking(plan: PlanRow): Promise<boolean> {
  for (;;) {
    const open = unfinishedWorkouts(getState().data, plan.id);
    const done = open.reduce((total, session) => total + setsDone(session), 0);
    const one = open.length === 1;
    const agreed = await confirm({
      title: `Delete ${plan.name}?`,
      body:
        done > 0
          ? `This plan has ${one ? 'an unfinished workout' : `${open.length} unfinished workouts`} with ${countOf(done, 'set')} done, and deleting it discards ${one ? 'that workout' : 'them'}. To keep ${one ? 'it' : 'them'} in History, cancel and finish ${one ? 'it' : 'them'} on your phone first.`
          : `The plan is removed from this split on every device. Workouts already logged with it stay in History.${
              open.length === 0 ? '' : ` ${one ? 'Its unfinished workout has' : `Its ${open.length} unfinished workouts have`} no sets marked done and will be discarded.`
            }`,
      confirm: done > 0 ? 'Discard and delete' : 'Delete',
      destructive: true,
    });
    if (!agreed) return false;
    try {
      await deletePlan(plan.id, open);
      return true;
    } catch (error) {
      if (!(error instanceof WorkoutChanged)) throw error;
    }
  }
}
