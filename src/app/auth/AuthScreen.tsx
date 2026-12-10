import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { config } from '../../config';
import { authRedirectUrl, supabase } from '../lib/supabase';
import { Button, Field, IconButton, TextInput } from '../ui/kit';
import { authMessage, clearLinkError, endRecovery, signOut, useAuth } from './session';

type Mode = 'signIn' | 'signUp' | 'resetEmail' | 'newPassword';

const TITLE: Record<Mode, string> = {
  signIn: 'Sign in',
  signUp: 'Create account',
  resetEmail: 'Reset password',
  newPassword: 'Choose a new password',
};
const LEDE: Record<Mode, string> = {
  signIn: 'Use your OpenGym account to see and edit the training on your phone.',
  signUp: 'One account keeps your plans and workouts in step between the app and this site.',
  resetEmail: 'Enter your account email to receive a reset link.',
  newPassword: 'Save a new password for your account.',
};
const ACTION: Record<Mode, string> = {
  signIn: 'Sign in',
  signUp: 'Create account',
  resetEmail: 'Send reset email',
  newPassword: 'Save password',
};

/** Sign in, create an account, ask for a reset email, or choose a new password after a reset link. */
export function AuthScreen() {
  const auth = useAuth();
  const [chosen, setMode] = useState<Mode>('signIn');
  const mode: Mode = auth.recovery ? 'newPassword' : chosen;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const change = (next: Mode) => {
    setMode(next);
    setError(null);
    setMessage(null);
    setPassword('');
    setConfirmation('');
    clearLinkError();
  };

  const validate = (): string | null => {
    if (mode !== 'newPassword') {
      if (!email.trim()) return 'Enter your email.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
    }
    if (mode === 'resetEmail') return null;
    if (!password) return 'Enter your password.';
    if (mode !== 'signIn' && password.length < 6) return 'Use at least 6 characters.';
    if (mode !== 'signIn' && password !== confirmation) return 'Passwords do not match.';
    return null;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const problem = validate();
    setError(problem);
    setMessage(null);
    if (problem) return;
    setBusy(true);
    try {
      if (mode === 'signIn') {
        const { error: failed } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (failed) throw failed;
      } else if (mode === 'signUp') {
        const { data, error: failed } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: authRedirectUrl() },
        });
        if (failed) throw failed;
        // An email that already has an account answers like a new one, without identities.
        if (data.user && data.user.identities?.length === 0) {
          setError('An account already uses this email. Sign in instead.');
        } else if (!data.session) {
          setMode('signIn');
          setPassword('');
          setConfirmation('');
          setMessage('Check your email to confirm your account, then sign in.');
        }
      } else if (mode === 'resetEmail') {
        const { error: failed } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirectUrl() });
        if (failed) throw failed;
        setMessage('If an account uses this email, you will receive a reset link. Open it to choose a new password.');
      } else {
        const { error: failed } = await supabase.auth.updateUser({ password });
        if (failed) throw failed;
        endRecovery();
      }
    } catch (failed) {
      setError(authMessage(failed));
    } finally {
      setBusy(false);
    }
  };

  const cancelRecovery = async () => {
    setBusy(true);
    try {
      await signOut();
    } catch {
      // Signed out or not, the reset is abandoned.
    }
    endRecovery();
    setBusy(false);
    change('signIn');
  };

  return (
    <main className="og-auth">
      <a className="og-auth__home" href="/">
        <ArrowLeft size={16} aria-hidden="true" />
        {config.brand.name} home
      </a>
      <form className="og-auth__card" onSubmit={submit} noValidate>
        <p className="og-wordmark" aria-label={config.brand.name}>
          <span aria-hidden="true">&gt;</span> {config.brand.name}
        </p>
        <h1>{TITLE[mode]}</h1>
        <p className="og-auth__lede">{LEDE[mode]}</p>

        {auth.linkError && mode === 'signIn' && !error && !message && (
          <p className="og-auth__error" role="alert">
            That link can no longer be used. {mode === 'signIn' ? 'Ask for a new one, or sign in.' : ''}
          </p>
        )}

        {mode !== 'newPassword' && (
          <Field label="Email">
            <TextInput
              type="email"
              name="email"
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={busy}
            />
          </Field>
        )}
        {mode !== 'resetEmail' && (
          <Field label={mode === 'newPassword' ? 'New password' : 'Password'}>
            <div className="og-auth__password">
              <TextInput
                type={reveal ? 'text' : 'password'}
                name="password"
                autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={busy}
              />
              <IconButton label={reveal ? 'Hide password' : 'Show password'} onClick={() => setReveal((value) => !value)}>
                {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
              </IconButton>
            </div>
          </Field>
        )}
        {(mode === 'signUp' || mode === 'newPassword') && (
          <Field label="Confirm password">
            <TextInput
              type={reveal ? 'text' : 'password'}
              name="confirm-password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              disabled={busy}
            />
          </Field>
        )}

        {error && (
          <p className="og-auth__error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="og-auth__message" role="status">
            {message}
          </p>
        )}

        <Button type="submit" variant="primary" busy={busy} className="og-auth__submit">
          {ACTION[mode]}
        </Button>

        <div className="og-auth__links">
          {mode === 'signIn' && (
            <>
              <Button variant="text" onClick={() => change('signUp')} disabled={busy}>
                No account? Create one
              </Button>
              <Button variant="text" onClick={() => change('resetEmail')} disabled={busy}>
                Forgot password?
              </Button>
            </>
          )}
          {mode === 'signUp' && (
            <Button variant="text" onClick={() => change('signIn')} disabled={busy}>
              Have an account? Sign in
            </Button>
          )}
          {mode === 'resetEmail' && (
            <Button variant="text" onClick={() => change('signIn')} disabled={busy}>
              Back to sign in
            </Button>
          )}
          {mode === 'newPassword' && (
            <Button variant="text" onClick={() => void cancelRecovery()} disabled={busy}>
              Cancel password reset
            </Button>
          )}
        </div>
      </form>
      <p className="og-auth__note">
        The app works without an account. An account is only for keeping devices in step, and this site reads the same
        data.
      </p>
    </main>
  );
}
