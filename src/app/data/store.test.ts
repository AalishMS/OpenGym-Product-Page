import { describe, expect, it, vi } from 'vitest';
import { applyRows, getState, merge, openAccount, type AccountData } from './store';
import type { PlanRow } from './types';

// Nothing here needs a server, so nothing may reach one, a late retry included.
vi.stubGlobal('fetch', () => new Promise(() => undefined));

const plan = (name: string, server_seq: string, user_id = 'me') => ({ id: 'plan', user_id, name, server_seq }) as PlanRow;
const none: AccountData = { splits: {}, preference: null, blocks: {}, weeks: {}, plans: {}, progress: {}, sessions: {}, exercises: {} };

describe('rows the server sends', () => {
  // The server leaves trailing zeros out, and two versions can be less than a millisecond apart.
  const [older, newer] = ['2026-12-25T10:00:00.1234+00:00', '2026-12-25T10:00:00.123456+00:00'];

  it('never go back to a version older than the one held', () => {
    const held = merge(none, 'workout_plans', [plan('Saved here', newer)]);
    // A read that began before the save answers after it.
    expect(merge(held, 'workout_plans', [plan('Before', older)]).plans.plan.name).toBe('Saved here');
    expect(merge(merge(none, 'workout_plans', [plan('Before', older)]), 'workout_plans', [plan('After', newer)]).plans.plan.name).toBe('After');
  });

  it('change nothing when they are the ones held, so no screen works everything out again', () => {
    const held = merge(none, 'workout_plans', [plan('Same', newer)]);
    expect(merge(held, 'workout_plans', [plan('Same', newer)])).toBe(held);
    const preference = { user_id: 'me', active_split_id: 'a', updated_at: newer, server_seq: newer };
    const active = merge(held, 'split_preferences', [preference]);
    expect(merge(active, 'split_preferences', [{ ...preference }])).toBe(active);
  });

  it('are dropped when they belong to the account that was open before', () => {
    void openAccount('me', null);
    applyRows('workout_plans', [plan('Theirs', newer, 'someone else')]);
    expect(getState().data.plans).toEqual({});
    applyRows('workout_plans', [plan('Mine', newer)]);
    expect(getState().data.plans.plan.name).toBe('Mine');
  });
});
