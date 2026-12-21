'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// Password sign-in for owners and teammates who set a password (Settings, or
// "Forgot password?" below, which also works to set a first one).
export function PasswordSignIn({ callbackURL, initialEmail = '' }: { callbackURL: string; initialEmail?: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-center text-sm text-text-muted underline-offset-4 hover:text-text-secondary hover:underline"
      >
        Sign in with a password instead
      </button>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, callbackURL }),
      });
      if (res.status === 429) throw new Error('Too many attempts. Wait a few minutes, or use an email link above.');
      if (!res.ok) throw new Error('That email and password don’t match. No password yet? Use “Forgot password?” to set one.');
      window.location.assign(callbackURL);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  async function forgot() {
    if (!email) {
      setError('Enter your email first, then tap “Forgot password?”.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/forget-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, redirectTo: '/reset-password' }),
      });
      if (!res.ok) throw new Error("We couldn't send the email. Try again in a few minutes.");
      setResetSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-xl border border-border p-4" aria-label="Sign in with password">
      <label htmlFor="pw-email" className="text-sm font-medium text-text-secondary">
        Email
      </label>
      <Input id="pw-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <div className="flex items-baseline justify-between">
        <label htmlFor="pw-password" className="text-sm font-medium text-text-secondary">
          Password
        </label>
        <button
          type="button"
          onClick={forgot}
          disabled={loading}
          className="text-xs text-text-muted underline-offset-4 hover:text-text-secondary hover:underline"
        >
          Forgot password?
        </button>
      </div>
      <Input
        id="pw-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      {resetSent && (
        <p className="text-sm text-text-secondary" role="status">
          If {email} has an account, we&apos;ve emailed a link to set a new password. It lasts 1 hour.
        </p>
      )}
      {error && (
        <p className="text-sm text-rose-500" role="alert" aria-live="polite">
          {error}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={loading}>
        {loading ? 'Please wait…' : 'Sign in'}
      </Button>
    </form>
  );
}
