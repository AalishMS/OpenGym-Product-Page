import { useSyncExternalStore } from 'react';
import { closeAccount, getState, openAccount } from '../data/store';
import { navigate } from '../lib/router';
import { REGION_DEFAULTS_SINCE, settleSettings } from '../lib/settings';
import { AUTH_STORAGE_KEY, supabase } from '../lib/supabase';
import { ACCOUNT_CHANGED, LINK_FAILED, linkMessage, readLink, type EmailLink } from './link';

/**
 * Who is signed in to this browser. The account's data is opened when a
 * person signs in and dropped from memory the moment they sign out.
 */
export interface AuthState {
  status: 'loading' | 'signed-out' | 'signed-in';
  userId: string | null;
  email: string | null;
  /** A password-reset link was opened in this tab: the person has to choose a new password. */
  recovery: boolean;
  /** Why an email link could not be used, or why a reset ended early. */
  linkError: string | null;
}

let state: AuthState = { status: 'loading', userId: null, email: null, recovery: false, linkError: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};
export const authState = () => state;

/**
 * The account whose password this tab is resetting. Kept for the tab, so a
 * reload asks for the new password again instead of opening the account.
 */
const RECOVERY_KEY = 'opengym-web-recovery';
const recovering = {
  get: () => {
    try {
      return window.sessionStorage.getItem(RECOVERY_KEY);
    } catch {
      return null;
    }
  },
  set: (userId: string | null) => {
    try {
      if (userId) window.sessionStorage.setItem(RECOVERY_KEY, userId);
      else window.sessionStorage.removeItem(RECOVERY_KEY);
    } catch {
      // Without storage a reload forgets the reset, and nothing else.
    }
  },
};

/** Whether this browser was left signed in: read before the page signs anyone in itself. */
function wasSignedIn(): boolean {
  try {
    return window.localStorage.getItem(AUTH_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/** Trades the link's code for a session. An account that is already signed in stays when the link is no good. */
async function openLink(link: EmailLink) {
  if (link === 'failed') {
    set({ linkError: LINK_FAILED });
    return;
  }
  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(link.code);
    if (error) throw error;
    const isReset = (data as { redirectType?: string | null }).redirectType === 'recovery';
    recovering.set(isReset ? data.user.id : null);
    set({ recovery: isReset, userId: data.user.id, email: data.user.email ?? null });
  } catch (error) {
    set({ linkError: linkMessage(error) });
  }
}

function follow() {
  // PASSWORD_RECOVERY also reaches the other tabs of this browser, where nobody
  // opened a link, so the tab's own note decides who is asked for a password.
  supabase.auth.onAuthStateChange((_event, session) => {
    // Never await the client inside this callback: it holds the client's lock.
    if (!session) {
      recovering.set(null);
      if (state.status !== 'signed-out') closeAccount();
      set({ status: 'signed-out', userId: null, email: null, recovery: false });
      return;
    }
    const userId = session.user.id;
    const email = session.user.email ?? null;
    const recovery = recovering.get() === userId || (state.recovery && state.userId === userId);
    if (state.recovery && !recovery) set({ linkError: ACCOUNT_CHANGED });
    if (!recovery) recovering.set(null);
    settleSettings(!(Date.parse(session.user.created_at) >= REGION_DEFAULTS_SINCE));
    const opened = getState();
    set({ status: 'signed-in', userId, email, recovery });
    if (opened.userId !== userId || opened.phase === 'idle') window.setTimeout(() => void openAccount(userId, email), 0);
  });
}

let started = false;
export function startAuth() {
  if (started) return;
  started = true;
  if (wasSignedIn()) settleSettings(true);
  const link = readLink(window.location.href);
  if (!link) {
    follow();
    return;
  }
  // The code goes at once: not into the history, a bookmark or a reload.
  window.history.replaceState(null, '', window.location.pathname);
  void openLink(link).then(follow);
}

export function useAuth(): AuthState {
  return useSyncExternalStore((listener) => {
    startAuth();
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, authState);
}

export function endRecovery() {
  recovering.set(null);
  set({ recovery: false });
}
export const clearLinkError = () => set({ linkError: null });

/** Saves the new password for the account the reset link was for, and for no other. */
export async function saveNewPassword(password: string) {
  const { data } = await supabase.auth.getSession();
  if (!state.userId || data.session?.user.id !== state.userId) throw new Error(ACCOUNT_CHANGED);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  endRecovery();
}

export async function signOut() {
  // Leaving goes through the router, so unsaved work gets its question first,
  // and the next sign-in starts at the Overview.
  if (!(await navigate('/', { replace: true }))) return;
  // Local scope: other devices and the app stay signed in.
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}
