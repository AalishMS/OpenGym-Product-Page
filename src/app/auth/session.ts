import { useSyncExternalStore } from 'react';
import { closeAccount, getState, openAccount } from '../data/store';
import { navigate } from '../lib/router';
import { supabase } from '../lib/supabase';

/**
 * Who is signed in to this browser. The account's data is opened when a
 * person signs in and dropped from memory the moment they sign out.
 */
export interface AuthState {
  status: 'loading' | 'signed-out' | 'signed-in';
  userId: string | null;
  email: string | null;
  /** A password-reset link was opened: the person has to choose a new password. */
  recovery: boolean;
  /** What an email link reported when it could not be used (expired, already used). */
  linkError: string | null;
}

let state: AuthState = { status: 'loading', userId: null, email: null, recovery: false, linkError: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};

let started = false;
function start() {
  if (started) return;
  started = true;
  // An expired or reused email link comes back with its reason in the URL.
  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  const problem = fragment.get('error_description') ?? query.get('error_description');
  if (problem) {
    set({ linkError: problem.replace(/\+/g, ' ') });
    window.history.replaceState(null, '', window.location.pathname);
  }
  supabase.auth.onAuthStateChange((event, session) => {
    // Never await the client inside this callback: it holds the client's lock.
    if (event === 'PASSWORD_RECOVERY') set({ recovery: true });
    if (!session) {
      if (state.status !== 'signed-out') closeAccount();
      set({ status: 'signed-out', userId: null, email: null });
      return;
    }
    const userId = session.user.id;
    const email = session.user.email ?? null;
    const changed = state.userId !== userId;
    set({ status: 'signed-in', userId, email });
    if (changed || getState().phase === 'idle') window.setTimeout(() => void openAccount(userId, email), 0);
  });
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (listener) => {
      start();
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

export const endRecovery = () => set({ recovery: false });
export const clearLinkError = () => set({ linkError: null });

export async function signOut() {
  // Leaving goes through the router, so unsaved work gets its question first,
  // and the next sign-in starts at the Overview.
  if (!(await navigate('/', { replace: true }))) return;
  // Local scope: other devices and the app stay signed in.
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

/** Copy for a failed auth request. A request that never got an answer is the network, whatever the SDK calls it. */
export function authMessage(error: unknown): string {
  const candidate = error as { message?: string; status?: number; name?: string; code?: string } | null;
  if (candidate?.name === 'AuthRetryableFetchError' || error instanceof TypeError) {
    return candidate?.status ? "Couldn't reach the server. Try again in a moment." : "You're offline. Check your connection and try again.";
  }
  if (candidate?.code === 'email_not_confirmed') return 'Confirm your email first: open the link we sent you, then sign in.';
  if (candidate?.code === 'invalid_credentials') return 'That email and password do not match an account.';
  if (candidate?.code === 'user_already_exists') return 'An account already uses this email. Sign in instead.';
  if (candidate?.code === 'over_email_send_rate_limit') return 'Too many emails were requested. Wait a minute and try again.';
  if (candidate?.code === 'same_password') return 'Choose a password different from your current one.';
  return candidate?.message || 'Something went wrong. Try again.';
}
