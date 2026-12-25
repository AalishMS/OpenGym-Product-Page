import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { authRedirectUrlOf, supabase } from '../lib/supabase';
import { LINK_ELSEWHERE, LINK_FAILED, linkMessage, readLink } from './link';

/**
 * Follows real reset emails on a local Supabase stack (its mail is at port
 * 54824). Skipped without one, like the account tests.
 */
const url: string = import.meta.env.VITE_SUPABASE_URL ?? '';
const key: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';
const mail = 'http://127.0.0.1:54824';
const reachable =
  /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) &&
  (await fetch(`${mail}/api/v1/info`, { signal: AbortSignal.timeout(2000) }).then(
    (response) => response.ok,
    () => false,
  ));

const REDIRECT = authRedirectUrlOf('http://127.0.0.1:5173');

/** Where the newest email to [email] leads once its link is opened. */
async function openNewestLink(email: string) {
  for (let tries = 0; tries < 40; tries++) {
    const search = await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const { messages } = (await search.json()) as { messages: { ID: string }[] };
    if (messages.length > 0) {
      const { HTML } = (await (await fetch(`${mail}/api/v1/message/${messages[0].ID}`)).json()) as { HTML: string };
      const href = /href="([^"]+\/verify[^"]+)"/.exec(HTML)![1].replace(/&amp;/g, '&');
      const open = async () => (await fetch(href, { redirect: 'manual' })).headers.get('location')!;
      return { address: await open(), openAgain: open };
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('No email arrived.');
}

describe.skipIf(!reachable)('a reset link from a real server', () => {
  /** A new account that is signed out here and has asked for a reset email. */
  async function forgotten() {
    const email = `link-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
    expect((await supabase.auth.signUp({ email, password: 'the first password' })).error).toBeNull();
    await supabase.auth.signOut({ scope: 'local' });
    expect((await supabase.auth.resetPasswordForEmail(email, { redirectTo: REDIRECT })).error).toBeNull();
    const link = await openNewestLink(email);
    const read = readLink(link.address);
    if (!read || read === 'failed') throw new Error(`The link brought no code: ${link.address}`);
    return { email, ...link, code: read.code };
  }

  it('works once, in the browser that asked, and carries no session', async () => {
    const { email, address, openAgain, code } = await forgotten();
    expect(address.startsWith(REDIRECT)).toBe(true);
    expect(address).not.toContain('access_token');

    // Another browser has the code and not the secret.
    const other = createClient(url, key, { auth: { flowType: 'pkce', persistSession: false } });
    expect(linkMessage((await other.auth.exchangeCodeForSession(code)).error)).toBe(LINK_ELSEWHERE);

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    expect(error).toBeNull();
    expect(data.user?.email).toBe(email);
    expect((data as { redirectType?: string }).redirectType).toBe('recovery');

    expect(readLink(await openAgain())).toBe('failed');
  });

  it('is refused with the secret of a different request', async () => {
    const { code } = await forgotten();
    await supabase.auth.resetPasswordForEmail('nobody@example.test', { redirectTo: REDIRECT });
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    expect(data.session).toBeNull();
    expect(linkMessage(error)).toBe(LINK_FAILED);
  });
});
