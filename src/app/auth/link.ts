/**
 * Links from auth emails. Asking for one leaves a secret in this browser, and
 * the link comes back with a code that is worth nothing without it. The server
 * takes the two together once, and only for a few minutes after the request,
 * although the email itself says its link lasts longer.
 */
export const LINK_MINUTES = 5;

export const RESET_SENT = `If an account uses this email, you will receive a reset link. Open it in this browser within ${LINK_MINUTES} minutes to choose a new password.`;
export const LINK_FAILED = `That link can no longer be used. A link works once, within ${LINK_MINUTES} minutes, in the browser that asked for it. Ask for a new one, or sign in.`;
export const LINK_ELSEWHERE = `This link only works in the browser that asked for it. If it was to confirm a new account, you can sign in now. To reset a password, ask for a link here and open it in this browser within ${LINK_MINUTES} minutes.`;
export const LINK_OFFLINE = `Couldn't reach the server to check that link. Ask for a new one and open it in this browser within ${LINK_MINUTES} minutes.`;
export const ACCOUNT_CHANGED = 'Another account signed in to this browser, so the password was not changed. Ask for a new reset link.';

export type EmailLink = { code: string } | 'failed';

/** What an email link left in [address], or null when the page was opened any other way. */
export function readLink(address: string): EmailLink | null {
  const url = new URL(address);
  const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
  const has = (name: string) => url.searchParams.has(name) || fragment.has(name);
  if (has('error') || has('error_code') || has('error_description')) return 'failed';
  // A link that carries the session itself signs in whoever opens it, so it is never taken.
  if (has('access_token') || has('refresh_token')) return 'failed';
  const code = url.searchParams.get('code');
  return code ? { code } : null;
}

/** Why a code was not accepted, in words. */
export function linkMessage(error: unknown): string {
  const { name } = (error ?? {}) as { name?: string };
  if (name === 'AuthPKCECodeVerifierMissingError') return LINK_ELSEWHERE;
  if (name === 'AuthRetryableFetchError' || error instanceof TypeError) return LINK_OFFLINE;
  return LINK_FAILED;
}
