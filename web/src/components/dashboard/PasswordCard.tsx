'use client';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { savePassword, type ActionResult } from '@/app/app/settings/team-actions';

// Sign-in: brands can add a password so they don't need an email link each time.
export function PasswordCard({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [result, setResult] = useState<ActionResult | null>(null);
  const [saved, setSaved] = useState(hasPassword);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== confirm) {
      setResult({ ok: false, error: "The two new passwords don't match." });
      return;
    }
    const fd = new FormData();
    fd.set('newPassword', next);
    if (saved) fd.set('currentPassword', current);
    setResult(null);
    startTransition(async () => {
      const r = await savePassword(fd);
      setResult(r);
      if (r.ok) {
        setSaved(true);
        setCurrent('');
        setNext('');
        setConfirm('');
      }
    });
  }

  return (
    <Card id="password">
      <CardHeader>
        <CardTitle>Sign-in &amp; password</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">
            {saved
              ? `You can sign in as ${email} with your password or an email link. Change your password here.`
              : `Set a password to sign in as ${email} without waiting for an email link. Email links keep working too.`}
          </p>
          {saved && (
            <>
              <label htmlFor="pw-current" className="text-sm font-medium">
                Current password
              </label>
              <Input
                id="pw-current"
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
              />
            </>
          )}
          <label htmlFor="pw-new" className="text-sm font-medium">
            {saved ? 'New password' : 'Password'}
          </label>
          <Input
            id="pw-new"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
          />
          <label htmlFor="pw-confirm" className="text-sm font-medium">
            Confirm password
          </label>
          <Input
            id="pw-confirm"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          <p className="text-xs text-text-muted">At least 8 characters.</p>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : saved ? 'Change password' : 'Set password'}
            </Button>
            {result && (
              <span role={result.ok ? 'status' : 'alert'} className={`text-sm ${result.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                {result.ok ? result.message : result.error}
              </span>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
