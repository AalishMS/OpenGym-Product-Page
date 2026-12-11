import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useState, type CSSProperties, type FormEvent } from 'react';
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
const LEDE: Record<Mode, string | null> = {
  signIn: 'Same account as the app.',
  signUp: 'One account for the app and this site.',
  resetEmail: 'We will email you a link.',
  newPassword: null,
};
const ACTION: Record<Mode, string> = {
  signIn: 'Sign in',
  signUp: 'Create account',
  resetEmail: 'Send reset email',
  newPassword: 'Save password',
};

const WEEKS = 30;

/** A made-up run of training days that grows steadier week by week, drawn the way Overview draws a year. */
const DAYS = Array.from({ length: WEEKS * 7 }, (_, index) => {
  const week = Math.floor(index / 7);
  const day = index % 7;
  const noise = Math.abs(Math.sin(index * 12.9898 + 4.1) * 43758.5453) % 1;
  const habit = [0, 2, 4].includes(day) ? 0.75 : day === 5 ? 0.35 : 0.08;
  const trained = noise < habit * (0.35 + (0.65 * week) / WEEKS);
  return trained ? 1 + Math.floor(((noise * 7) % 1) * 3) : 0;
});

function TrainingDays() {
  return (
    <div className="og-auth__days" aria-hidden="true">
      {DAYS.map((level, index) => (
        <span key={index} className={`og-auth__day og-auth__day--${level}`} style={{ '--i': Math.floor(index / 7) } as CSSProperties} />
      ))}
    </div>
  );
}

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
      <section className="og-auth__side">
        <a className="og-auth__home" href="/">
          <ArrowLeft size={16} aria-hidden="true" />
          {config.brand.name} home
        </a>
        <form className="og-auth__form" onSubmit={submit} noValidate>
          <div className="og-auth__brand">
            <img className="og-auth__logo" src="/applogo.png" alt="" width={56} height={56} />
            <span className="og-wordmark" aria-label={config.brand.name}>
              <span aria-hidden="true">&gt;</span> {config.brand.name}
            </span>
          </div>

          <div className="og-auth__body" key={mode}>
            <div className="og-auth__heading">
              <h1>{TITLE[mode]}</h1>
              {LEDE[mode] && <p className="og-auth__lede">{LEDE[mode]}</p>}
            </div>

            {auth.linkError && mode === 'signIn' && !error && !message && (
              <p className="og-auth__error" role="alert">
                That link can no longer be used. Ask for a new one, or sign in.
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
                    Create account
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
          </div>
        </form>
      </section>

      <aside className="og-auth__panel" aria-hidden="true">
        <p className="og-auth__headline">
          <span>Plan at your desk.</span>
          <span>Lift with your phone.</span>
        </p>
        <TrainingDays />
      </aside>
    </main>
  );
}
