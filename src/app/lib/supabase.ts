import { createClient } from '@supabase/supabase-js';
import { patientFetch } from './patientFetch';

/**
 * The same project the Android app syncs with. This is the app's publishable
 * key (it ships in every APK); row-level security is the security boundary.
 * `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in `.env.local` point the dev
 * server and the tests at a local stack instead (see scripts/local-supabase.sh).
 * A production build ignores them, so a leftover `.env.local` can never ship.
 */
const override = import.meta.env.DEV ? import.meta.env : null;
/** `vercel.json` lets the pages reach this address and no other server. */
export const PROJECT_URL = 'https://uhvemfdgxlhpalmkulnv.supabase.co';
const url: string = override?.VITE_SUPABASE_URL || PROJECT_URL;
const key: string = override?.VITE_SUPABASE_ANON_KEY || 'sb_publishable_E31uJl-4yfbbAxihs_71KQ_GaKMlVEt';

/**
 * The training schema this client reads and writes. The server refuses a
 * client below the account's level (PT426), exactly as it does an old app.
 * Level 5 means the settings nested inside exercises survive an edit here
 * (see `ExerciseTemplate`); a server or account below it accepts it too.
 */
export const TRAINING_SCHEMA = 5;
/**
 * The level an account needs before it opens here, and the one a new account
 * starts at. The phone app raises it to 5 when it first syncs those settings.
 */
export const ACCOUNT_SCHEMA = 4;
export const SCHEMA_HEADER = 'x-opengym-training-schema';

/** Where the browser keeps who is signed in. */
export const AUTH_STORAGE_KEY = 'opengym-web-auth';

export const supabase = createClient(url, key, {
  global: { headers: { [SCHEMA_HEADER]: String(TRAINING_SCHEMA) }, fetch: patientFetch() },
  auth: {
    // Email links bring back a code that only the browser that asked for them
    // can use, never a session. `auth/session.ts` reads it from the address.
    flowType: 'pkce',
    detectSessionInUrl: false,
    persistSession: true,
    autoRefreshToken: true,
    storageKey: AUTH_STORAGE_KEY,
  },
});

/** Where auth emails send people back to: the web app's own root. */
export const authRedirectUrlOf = (origin: string) => new URL('/app/', origin).href;
export const authRedirectUrl = () => authRedirectUrlOf(window.location.origin);

export interface ApiError {
  code?: string;
  message: string;
  details?: string | null;
  hint?: string | null;
}

/** The server's "update required" answer, for an account past this client. */
export const isUpgradeRequired = (error: { code?: string } | null | undefined) => error?.code === 'PT426';
