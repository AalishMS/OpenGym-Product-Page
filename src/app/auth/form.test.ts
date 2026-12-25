import { AuthWeakPasswordError } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { authMessage, formProblem } from './form';

const form = (password: string, confirmation = password) => ({ email: 'someone@example.com', password, confirmation });

describe('the length of a password', () => {
  it('is at least 8 for a new account and after a reset, as the server requires', () => {
    for (const mode of ['signUp', 'newPassword'] as const) {
      expect(formProblem(mode, form('1234567')), mode).toBe('Use at least 8 characters.');
      expect(formProblem(mode, form('12345678')), mode).toBeNull();
      expect(formProblem(mode, form('12345678', '12345679')), mode).toBe('Passwords do not match.');
    }
  });

  it('is not judged when signing in: an older account may have a shorter one', () => {
    expect(formProblem('signIn', form('123456', ''))).toBeNull();
    expect(formProblem('signIn', form(''))).toBe('Enter your password.');
  });
});

describe('a password the server refuses', () => {
  const refused = (message: string, reasons: string[]) => authMessage(new AuthWeakPasswordError(message, 422, reasons as never));

  it('says how long it has to be, in the server’s own number', () => {
    expect(refused('Password should be at least 8 characters.', ['length'])).toBe('Use at least 8 characters.');
    expect(refused('Password should be at least 12 characters.', ['length'])).toBe('Use at least 12 characters.');
    expect(refused('', ['length'])).toBe('Use at least 8 characters.');
  });

  it('says what else is wrong with it', () => {
    expect(refused('Password is known to be weak and easy to guess, please choose a different one.', ['pwned'])).toBe(
      'That password has appeared in a data leak. Choose a different one.',
    );
    expect(refused('Password should contain at least one character of each: abc, 012.', ['characters'])).toContain('too simple');
    expect(refused('AuthWeakPassword', [])).toBe('That password is too easy to guess. Choose a longer one.');
  });
});
