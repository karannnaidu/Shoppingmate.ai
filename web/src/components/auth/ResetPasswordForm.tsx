'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: password, token }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(
          /short/i.test(body?.message ?? '')
            ? 'Use at least 8 characters.'
            : 'That link has expired or was already used. Request a new one from the sign-in page.',
        );
      }
      window.location.assign('/login?reset=1');
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-[2rem] font-semibold leading-tight tracking-[-0.035em]">
        Set your <span className="serif-em">password.</span>
      </h1>
      <p className="mt-2.5 text-[15px] text-text-secondary">Next time, sign in with your email and this password.</p>
      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-3">
        <label htmlFor="rp-new" className="text-sm font-medium text-text-secondary">
          New password
        </label>
        <Input
          id="rp-new"
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <label htmlFor="rp-confirm" className="text-sm font-medium text-text-secondary">
          Confirm password
        </label>
        <Input
          id="rp-confirm"
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        <p className="text-xs text-text-muted">At least 8 characters.</p>
        {error && (
          <p className="text-sm text-rose-500" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={loading} className="mt-1">
          {loading ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </div>
  );
}
