/** What the account form asks for, and how it words what the server says back. */
export type Mode = 'signIn' | 'signUp' | 'resetEmail' | 'newPassword';

/** The shortest new password the server takes. */
export const MIN_PASSWORD = 8;

/**
 * What is wrong with the form, or null. The length is a rule for new passwords
 * only: an account made when a shorter one was allowed still signs in with it.
 */
export function formProblem(mode: Mode, form: { email: string; password: string; confirmation: string }): string | null {
  const email = form.email.trim();
  if (mode !== 'newPassword') {
    if (!email) return 'Enter your email.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  }
  if (mode === 'resetEmail') return null;
  if (!form.password) return 'Enter your password.';
  if (mode === 'signIn') return null;
  if (form.password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (form.password !== form.confirmation) return 'Passwords do not match.';
  return null;
}

/** Why the server refused a new password. Its own rules decide, so its number is used when it names one. */
function weakPassword(reasons: readonly string[], message: string): string {
  if (reasons.includes('pwned')) return 'That password has appeared in a data leak. Choose a different one.';
  if (reasons.includes('characters')) return 'That password is too simple. Mix upper and lower case letters, numbers and symbols.';
  const least = /at least (\d+) characters/i.exec(message)?.[1];
  if (least || reasons.includes('length')) return `Use at least ${least ?? MIN_PASSWORD} characters.`;
  return 'That password is too easy to guess. Choose a longer one.';
}

/** Copy for a failed auth request. A request that never got an answer is the network, whatever the SDK calls it. */
export function authMessage(error: unknown): string {
  const candidate = error as { message?: string; status?: number; name?: string; code?: string; reasons?: string[] } | null;
  if (candidate?.name === 'AuthRetryableFetchError' || error instanceof TypeError) {
    return candidate?.status ? "Couldn't reach the server. Try again in a moment." : "You're offline. Check your connection and try again.";
  }
  if (candidate?.code === 'email_not_confirmed') return 'Confirm your email first: open the link we sent you, then sign in.';
  if (candidate?.code === 'invalid_credentials') return 'That email and password do not match an account.';
  if (candidate?.code === 'user_already_exists') return 'An account already uses this email. Sign in instead.';
  if (candidate?.code === 'over_email_send_rate_limit') return 'Too many emails were requested. Wait a minute and try again.';
  if (candidate?.code === 'same_password') return 'Choose a password different from your current one.';
  if (candidate?.name === 'AuthSessionMissingError') return 'You were signed out. Sign in, or ask for a new reset link.';
  if (candidate?.code === 'weak_password') return weakPassword(candidate.reasons ?? [], candidate.message ?? '');
  return candidate?.message || 'Something went wrong. Try again.';
}
