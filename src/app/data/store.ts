import { useSyncExternalStore } from 'react';
import { defaultSplitId, legacyBlockId, legacyWeekId } from '../lib/ids';
import { ACCOUNT_SCHEMA, isUpgradeRequired, SCHEMA_HEADER, supabase, type ApiError } from '../lib/supabase';
import { EPOCH, isLater, measureServerClock, serverNow, stamp } from '../lib/time';
import type {
  BlockRow,
  ExerciseDefinitionRow,
  PlanRow,
  ProgressRow,
  SessionRow,
  SplitPreferenceRow,
  SplitRow,
  TableName,
  WeekRow,
} from './types';

/**
 * The account's rows as the server holds them, tombstones included, kept in
 * memory. There is no local-first cache here: the server is the source of
 * truth, every write goes straight to it, and the stored row it answers with
 * (which is the other version when a write loses) replaces ours.
 */
export interface AccountData {
  splits: Record<string, SplitRow>;
  preference: SplitPreferenceRow | null;
  blocks: Record<string, BlockRow>;
  weeks: Record<string, WeekRow>;
  plans: Record<string, PlanRow>;
  progress: Record<string, ProgressRow>;
  sessions: Record<string, SessionRow>;
  exercises: Record<string, ExerciseDefinitionRow>;
}

export type Phase =
  /** Not signed in, or signed in and not opened yet. */
  | 'idle'
  | 'loading'
  | 'ready'
  /** The account holds data from an older app that only the app can upgrade. */
  | 'needs-app'
  /** The account is ahead of this web client. */
  | 'upgrade-required'
  | 'error';

export interface StoreState {
  phase: Phase;
  userId: string | null;
  email: string | null;
  data: AccountData;
  error: string | null;
  refreshing: boolean;
  /** When the last successful read from the server finished (local clock). */
  syncedAt: number | null;
}

const emptyData = (): AccountData => ({
  splits: {},
  preference: null,
  blocks: {},
  weeks: {},
  plans: {},
  progress: {},
  sessions: {},
  exercises: {},
});

const initial: StoreState = {
  phase: 'idle',
  userId: null,
  email: null,
  data: emptyData(),
  error: null,
  refreshing: false,
  syncedAt: null,
};

let state: StoreState = initial;
const listeners = new Set<() => void>();
/** Bumped whenever the account changes, so a slow answer for the last account is dropped. */
let generation = 0;
const cursors: Partial<Record<TableName, string>> = {};

function setState(patch: Partial<StoreState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export const getState = () => state;
export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export function useStore<T>(selector: (state: StoreState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

export class RequestError extends Error {
  readonly code: string | undefined;
  readonly details: string | null | undefined;
  constructor(error: ApiError) {
    super(error.message || 'The request failed.');
    this.name = 'RequestError';
    this.code = error.code;
    this.details = error.details;
  }
}

/** Why a read failed, or null when the server never said: then it is the connection. */
const reasonOf = (error: unknown) => (error instanceof Error && !(error instanceof RequestError && !error.code) ? error.message : null);

/** Unwraps a Supabase answer, turning an "update required" into the app-wide state. */
export function unwrap<T>(result: { data: T | null; error: ApiError | null }): T {
  if (result.error) {
    if (isUpgradeRequired(result.error)) setState({ phase: 'upgrade-required' });
    throw new RequestError(result.error);
  }
  return result.data as T;
}

const TABLES: readonly TableName[] = [
  'splits',
  'split_preferences',
  'exercise_definitions',
  'training_blocks',
  'training_weeks',
  'workout_plans',
  'workout_progress',
  'workout_sessions',
];
const PAGE = 1000;
const idColumn = (table: TableName) => (table === 'split_preferences' ? 'user_id' : 'id');

type AnyRow = { id?: string; user_id: string; server_seq: string };

async function readTable(table: TableName, userId: string, since?: string): Promise<AnyRow[]> {
  const rows: AnyRow[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table).select('*').eq('user_id', userId);
    // Incremental reads follow the server's own write order; a full read pages by key.
    if (since) query = query.gte('server_seq', since).order('server_seq', { ascending: true });
    const page = unwrap<AnyRow[]>(await query.order(idColumn(table), { ascending: true }).range(from, from + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/**
 * [data] with the rows the server sent. A read and a write can answer out of
 * order, so a version older than the one held is dropped. The last row read is
 * sent again with every read; one held already changes nothing, and the same
 * object comes back, which spares every screen from working it all out again.
 */
export function merge(data: AccountData, table: TableName, sent: readonly AnyRow[]): AccountData {
  const held = (row: AnyRow): AnyRow | null | undefined => {
    switch (table) {
      case 'splits':
        return data.splits[row.id!];
      case 'split_preferences':
        return data.preference;
      case 'exercise_definitions':
        return data.exercises[row.id!];
      case 'training_blocks':
        return data.blocks[row.id!];
      case 'training_weeks':
        return data.weeks[row.id!];
      case 'workout_plans':
        return data.plans[row.id!];
      case 'workout_progress':
        return data.progress[row.id!];
      case 'workout_sessions':
        return data.sessions[row.id!];
    }
  };
  const rows = sent.filter((row) => {
    const own = held(row);
    return !own || isLater(row.server_seq, own.server_seq);
  });
  if (rows.length === 0) return data;
  const put = <R extends { id: string }>(current: Record<string, R>) => {
    const next = { ...current };
    for (const row of rows as unknown as R[]) next[row.id] = row;
    return next;
  };
  switch (table) {
    case 'splits':
      return { ...data, splits: put(data.splits) };
    case 'split_preferences':
      return { ...data, preference: rows[rows.length - 1] as unknown as SplitPreferenceRow };
    case 'exercise_definitions':
      return { ...data, exercises: put(data.exercises) };
    case 'training_blocks':
      return { ...data, blocks: put(data.blocks) };
    case 'training_weeks':
      return { ...data, weeks: put(data.weeks) };
    case 'workout_plans':
      return { ...data, plans: put(data.plans) };
    case 'workout_progress':
      return { ...data, progress: put(data.progress) };
    case 'workout_sessions':
      return { ...data, sessions: put(data.sessions) };
  }
}

function advance(table: TableName, rows: readonly AnyRow[]) {
  for (const row of rows) {
    const current = cursors[table];
    // Compared as instants: the first cursor is this client's own stamp, in another notation.
    if (!current || isLater(row.server_seq, current)) cursors[table] = row.server_seq;
  }
}

/** Puts rows the server answered a write with into the store. */
export function applyRows(table: TableName, rows: readonly unknown[]) {
  // An answer that arrives after the account changed belongs to the last one.
  const own = (rows as AnyRow[]).filter((row) => row.user_id === state.userId);
  const data = merge(state.data, table, own);
  if (data !== state.data) setState({ data });
}

async function countOf(table: TableName, userId: string) {
  const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true }).eq('user_id', userId);
  if (error) {
    if (isUpgradeRequired(error)) setState({ phase: 'upgrade-required' });
    throw new RequestError(error);
  }
  return count ?? 0;
}

/**
 * A brand-new account gets the same first workspace the app would give it:
 * `My Split` under the account's deterministic ID with a one-week Block 1,
 * stamped as untouched so anything a phone brings later wins. Each row is
 * inserted only when absent.
 */
async function bootstrapWorkspace(userId: string) {
  const now = stamp(serverNow());
  const splitId = defaultSplitId(userId);
  const blockId = legacyBlockId(splitId);
  const insert = async (table: TableName, row: Record<string, unknown>, onConflict: string) => {
    unwrap(await supabase.from(table).upsert(row, { onConflict, ignoreDuplicates: true }).select());
  };
  await insert(
    'splits',
    { id: splitId, user_id: userId, name: 'My Split', created_at: now, updated_at: now, deleted_at: null },
    'id',
  );
  await insert(
    'training_blocks',
    {
      id: blockId,
      user_id: userId,
      split_id: splitId,
      name: 'Block 1',
      position: 0,
      planned_week_count: 1,
      created_at: now,
      updated_at: EPOCH,
      deleted_at: null,
    },
    'id',
  );
  await insert(
    'training_weeks',
    {
      id: legacyWeekId(splitId, 1),
      user_id: userId,
      split_id: splitId,
      block_id: blockId,
      number: 1,
      created_at: now,
      updated_at: EPOCH,
      deleted_at: null,
    },
    'id',
  );
  await insert('split_preferences', { user_id: userId, active_split_id: splitId, updated_at: EPOCH }, 'user_id');
}

async function loadAll(userId: string, run: number) {
  // Rows written while the pages are read are picked up by the next refresh:
  // its cursor starts at the server's time before the first page.
  await measureServerClock();
  const startedAt = stamp(new Date(serverNow().getTime() - 5000));
  const tables = await Promise.all(TABLES.map((table) => readTable(table, userId)));
  if (run !== generation) return false;
  let data = emptyData();
  TABLES.forEach((table, index) => {
    data = merge(data, table, tables[index]);
    cursors[table] = startedAt;
  });
  setState({ data, syncedAt: Date.now() });
  return true;
}

/** Opens the signed-in account: checks it can be used here, then reads it. */
export async function openAccount(userId: string, email: string | null) {
  const run = ++generation;
  for (const table of TABLES) delete cursors[table];
  setState({ ...initial, phase: 'loading', userId, email });
  try {
    const capability = unwrap<{ minimum_training_schema: number } | null>(
      await supabase
        .from('account_training_capabilities')
        .select('minimum_training_schema')
        .eq('user_id', userId)
        .maybeSingle(),
    );
    if (run !== generation) return;
    if ((capability?.minimum_training_schema ?? 0) < ACCOUNT_SCHEMA) {
      // Older data is upgraded on the device that holds it. Only an account
      // with nothing in it yet is safe to start at the current level here.
      const counts = await Promise.all(
        (['splits', 'workout_plans', 'workout_sessions'] as const).map((table) => countOf(table, userId)),
      );
      if (run !== generation) return;
      if (counts.some((count) => count > 0)) {
        setState({ phase: 'needs-app' });
        return;
      }
      const level = unwrap<number>(
        await supabase.rpc('activate_training_schema').setHeader(SCHEMA_HEADER, String(ACCOUNT_SCHEMA)),
      );
      if (level !== ACCOUNT_SCHEMA) throw new Error('The account could not be prepared.');
    }
    if (!(await loadAll(userId, run))) return;
    if (!Object.values(state.data.splits).some((split) => split.deleted_at === null)) {
      await bootstrapWorkspace(userId);
      if (!(await loadAll(userId, run))) return;
    }
    setState({ phase: 'ready' });
  } catch (error) {
    if (run !== generation || state.phase === 'upgrade-required') return;
    setState({ phase: 'error', error: reasonOf(error) });
  }
}

export function closeAccount() {
  generation++;
  for (const table of TABLES) delete cursors[table];
  setState({ ...initial });
}

let refreshInFlight: { run: number; done: Promise<void> } | null = null;

/** Reads what changed on the server since the last read. Calls made meanwhile share one request. */
export function refresh(): Promise<void> {
  if (state.phase !== 'ready' || !state.userId) return Promise.resolve();
  const run = generation;
  if (refreshInFlight?.run === run) return refreshInFlight.done;
  const userId = state.userId;
  setState({ refreshing: true });
  const done = (async () => {
    try {
      const results = await Promise.all(TABLES.map((table) => readTable(table, userId, cursors[table])));
      if (run !== generation) return;
      let data = state.data;
      TABLES.forEach((table, index) => {
        data = merge(data, table, results[index]);
        advance(table, results[index]);
      });
      setState({ data, syncedAt: Date.now(), refreshing: false, error: null });
    } catch (error) {
      if (run !== generation) return;
      setState({ refreshing: false, error: reasonOf(error) ?? 'Could not reach the server.' });
    } finally {
      if (refreshInFlight?.run === run) refreshInFlight = null;
    }
  })();
  refreshInFlight = { run, done };
  return done;
}

/** Keeps the data current while the tab is open: on return to the tab and once a minute. */
export function startAutoRefresh() {
  const onVisible = () => {
    if (document.visibilityState === 'visible') void refresh();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onVisible);
  const timer = window.setInterval(onVisible, 60000);
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onVisible);
    window.clearInterval(timer);
  };
}
