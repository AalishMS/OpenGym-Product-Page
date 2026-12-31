import { AuthApiError, AuthPKCECodeVerifierMissingError, AuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_CHANGED, LINK_ELSEWHERE, LINK_FAILED, LINK_OFFLINE, readLink, RESET_SENT } from './link';

/**
 * What the page does with an email link, on a stand-in for the client: the
 * exchange itself is tested against a real server in `link.test.ts`.
 */
const auth = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));
const store = vi.hoisted(() => ({ userId: null as string | null, phase: 'idle', openAccount: vi.fn(), closeAccount: vi.fn() }));
vi.mock('../lib/supabase', () => ({ AUTH_STORAGE_KEY: 'auth', supabase: { auth } }));
vi.mock('../lib/router', () => ({ navigate: async () => true }));
vi.mock('../data/store', () => ({
  getState: () => store,
  openAccount: store.openAccount,
  closeAccount: store.closeAccount,
}));

const APP = 'https://site.test/app/';
const sessionOf = (id: string, created_at = '2026-11-01T10:00:00.000000Z') =>
  ({ user: { id, email: `${id}@example.com`, created_at } }) as unknown as Session;
let emit: (event: string, session: Session | null) => void;
/** What the browser holds before the page opens: who is signed in. */
let signedIn: Session | null;
let storage: Map<string, string>;
/** What the browser keeps between visits, by key. */
let kept: Map<string, string>;
let address: string;

/** Opens the page at [url], in the tab whose storage is [storage]. */
async function openPage(url: string) {
  vi.resetModules();
  address = url;
  vi.stubGlobal('window', {
    get location() {
      return new URL(address);
    },
    history: { replaceState: (_state: unknown, _title: string, to: string) => (address = new URL(to, address).href) },
    localStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    },
    sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
    setTimeout: (run: () => void) => run(),
  });
  const page = await import('./session');
  page.startAuth();
  await vi.waitFor(() => expect(page.authState().status).not.toBe('loading'));
  return page;
}

beforeEach(() => {
  vi.clearAllMocks();
  storage = new Map();
  kept = new Map();
  signedIn = null;
  auth.onAuthStateChange.mockImplementation((listener: typeof emit) => {
    emit = (event, session) => {
      signedIn = session;
      listener(event, session);
    };
    listener('INITIAL_SESSION', signedIn);
  });
  auth.getSession.mockImplementation(async () => ({ data: { session: signedIn } }));
  auth.updateUser.mockResolvedValue({ error: null });
});

/** The server and this browser accept the link's code. */
const accept = (session: Session, redirectType: string | null) =>
  auth.exchangeCodeForSession.mockImplementation(async () => {
    signedIn = session;
    return { data: { session, user: session.user, redirectType }, error: null };
  });
const refuse = (error: Error) => auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error });

describe('reading a link', () => {
  it('takes a code, and nothing that carries a session', () => {
    expect(readLink(`${APP}?code=abc`)).toEqual({ code: 'abc' });
    expect(readLink(`${APP}#access_token=a&refresh_token=b&type=recovery`)).toBe('failed');
    expect(readLink(`${APP}?access_token=a`)).toBe('failed');
  });

  it('knows a refused link by its error, wherever that is written', () => {
    expect(readLink(`${APP}?error=access_denied&error_code=otp_expired&error_description=x#error=access_denied`)).toBe('failed');
    expect(readLink(`${APP}#error_code=otp_expired`)).toBe('failed');
    expect(readLink(`${APP}?error=server_error&code=abc`)).toBe('failed');
  });

  it('leaves every other address alone', () => {
    expect(readLink(APP)).toBeNull();
    expect(readLink(`${APP}plans/1`)).toBeNull();
    expect(readLink(`${APP}?code=`)).toBeNull();
  });

  it('is told both limits up front', () => {
    for (const text of [RESET_SENT, LINK_FAILED, LINK_ELSEWHERE, LINK_OFFLINE]) {
      expect(text).toContain('5 minutes');
      expect(text).toContain('browser');
    }
  });
});

describe('a password-reset link', () => {
  it('asks for a new password and leaves nothing in the address bar', async () => {
    accept(sessionOf('ann'), 'recovery');
    const page = await openPage(`${APP}?code=abc`);
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(page.authState()).toMatchObject({ status: 'signed-in', email: 'ann@example.com', recovery: true, linkError: null });
    expect(address).toBe(APP);
  });

  it('still asks after a reload, until a password is saved', async () => {
    accept(sessionOf('ann'), 'recovery');
    await openPage(`${APP}?code=abc`);
    const reloaded = await openPage(address);
    expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(reloaded.authState().recovery).toBe(true);
    await reloaded.saveNewPassword('a new password');
    expect(reloaded.authState().recovery).toBe(false);
    expect((await openPage(address)).authState()).toMatchObject({ status: 'signed-in', recovery: false });
  });

  it('opens its own account when another one was signed in', async () => {
    signedIn = sessionOf('bob');
    accept(sessionOf('ann'), 'recovery');
    const page = await openPage(`${APP}?code=abc`);
    expect(page.authState()).toMatchObject({ email: 'ann@example.com', recovery: true });
    expect(store.openAccount).toHaveBeenCalledWith('ann', 'ann@example.com');
    expect(store.openAccount).not.toHaveBeenCalledWith('bob', expect.anything());
  });

  it('never sets the password of an account that signed in meanwhile', async () => {
    accept(sessionOf('ann'), 'recovery');
    const page = await openPage(`${APP}?code=abc`);
    // Another tab signed in; this one has not heard yet.
    signedIn = sessionOf('bob');
    await expect(page.saveNewPassword('a new password')).rejects.toThrow(ACCOUNT_CHANGED);
    expect(auth.updateUser).not.toHaveBeenCalled();
    // Now it has.
    emit('SIGNED_IN', signedIn);
    expect(page.authState()).toMatchObject({ email: 'bob@example.com', recovery: false, linkError: ACCOUNT_CHANGED });
  });

  it('ends when another tab signs out', async () => {
    accept(sessionOf('ann'), 'recovery');
    const page = await openPage(`${APP}?code=abc`);
    emit('SIGNED_OUT', null);
    expect(page.authState()).toMatchObject({ status: 'signed-out', recovery: false });
    expect(storage.size).toBe(0);
  });

  it('asks only in the tab that opened it', async () => {
    signedIn = sessionOf('ann');
    const other = await openPage(`${APP}plans/1`);
    emit('PASSWORD_RECOVERY', sessionOf('ann'));
    expect(other.authState()).toMatchObject({ status: 'signed-in', recovery: false });
  });
});

describe('a link that cannot be used', () => {
  it('says so and cleans the address, whether it was used, late or an old one', async () => {
    for (const url of [`${APP}?error=access_denied&error_code=otp_expired#error=access_denied`, `${APP}#access_token=a&type=recovery`]) {
      const page = await openPage(url);
      expect(page.authState()).toMatchObject({ status: 'signed-out', linkError: LINK_FAILED });
      expect(address).toBe(APP);
    }
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('says it when the server refuses the code', async () => {
    refuse(new AuthApiError('invalid flow state, flow state has expired', 404, 'flow_state_expired'));
    const page = await openPage(`${APP}?code=abc`);
    expect(page.authState()).toMatchObject({ status: 'signed-out', linkError: LINK_FAILED });
    expect(address).toBe(APP);
  });

  it('explains one opened in another browser, and one opened offline', async () => {
    refuse(new AuthPKCECodeVerifierMissingError());
    expect((await openPage(`${APP}?code=abc`)).authState().linkError).toBe(LINK_ELSEWHERE);
    refuse(new AuthRetryableFetchError('Failed to fetch', 0));
    expect((await openPage(`${APP}?code=abc`)).authState().linkError).toBe(LINK_OFFLINE);
  });

  it('leaves the account that is signed in alone', async () => {
    signedIn = sessionOf('bob');
    refuse(new AuthApiError('invalid flow state', 404, 'flow_state_not_found'));
    const page = await openPage(`${APP}?code=abc`);
    expect(page.authState()).toMatchObject({ status: 'signed-in', email: 'bob@example.com', recovery: false, linkError: LINK_FAILED });
  });
});

describe('a confirmation link', () => {
  it('opens the account without asking for a password', async () => {
    accept(sessionOf('ann'), null);
    const page = await openPage(`${APP}?code=abc`);
    expect(page.authState()).toMatchObject({ status: 'signed-in', email: 'ann@example.com', recovery: false, linkError: null });
  });
});

describe('the unit and week a browser starts on', () => {
  const MADE_SINCE = '2027-03-01T10:00:00.000000Z';
  const settings = () => {
    const { unit, weekStart } = JSON.parse(kept.get('opengym-web-settings') ?? '{}') as { unit?: string; weekStart?: number };
    return { unit, weekStart };
  };
  beforeEach(() => void vi.stubGlobal('navigator', { languages: ['en', 'en-US', 'en-GB'] }));
  afterEach(() => vi.unstubAllGlobals());

  it('come from its region for a new account, and stay when the region changes', async () => {
    await openPage(APP);
    // Nobody is known yet, so nothing is decided.
    expect(kept.size).toBe(0);
    emit('SIGNED_IN', sessionOf('ann', MADE_SINCE));
    expect(settings()).toEqual({ unit: 'lbs', weekStart: 7 });

    vi.stubGlobal('navigator', { languages: ['de-DE'] });
    await openPage(APP);
    expect(settings()).toEqual({ unit: 'lbs', weekStart: 7 });
  });

  it('are kilograms and Monday for a new account whose browser names no region', async () => {
    vi.stubGlobal('navigator', { languages: ['en'] });
    await openPage(APP);
    emit('SIGNED_IN', sessionOf('ann', MADE_SINCE));
    expect(settings()).toEqual({ unit: 'kg', weekStart: 1 });
  });

  it('stay as they were for someone still signed in, whatever their account', async () => {
    kept.set('auth', 'a session');
    signedIn = sessionOf('ann', MADE_SINCE);
    await openPage(APP);
    expect(settings()).toEqual({ unit: 'kg', weekStart: 1 });
  });

  it('stay as they were for someone who may have signed out here before', async () => {
    await openPage(APP);
    emit('SIGNED_IN', sessionOf('ann'));
    expect(settings()).toEqual({ unit: 'kg', weekStart: 1 });
  });

  it('are never changed once stored', async () => {
    kept.set('opengym-web-settings', JSON.stringify({ unit: 'kg', weekStart: 6, theme: 'dark', accent: 'Teal' }));
    await openPage(APP);
    emit('SIGNED_IN', sessionOf('ann', MADE_SINCE));
    expect(settings()).toEqual({ unit: 'kg', weekStart: 6 });
  });
});
