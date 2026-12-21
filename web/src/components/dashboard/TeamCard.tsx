'use client';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  cancelInvite,
  changeTeammateRole,
  inviteTeammate,
  removeTeammate,
  type ActionResult,
} from '@/app/app/settings/team-actions';

type Role = 'owner' | 'member';
type Member = { userId: string; email: string; name: string | null; role: Role };
type Invite = { email: string; role: Role };

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', member: 'Member' };

// Team access: owners invite teammates by email; members see who's on the team.
export function TeamCard({
  members,
  invites,
  currentUserId,
  isOwner,
}: {
  members: Member[];
  invites: Invite[];
  currentUserId: string;
  isOwner: boolean;
}) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    setResult(null);
    startTransition(async () => {
      const r = await action();
      setResult(r);
      if (r.ok) after?.();
    });
  }

  return (
    <Card id="team">
      <CardHeader>
        <CardTitle>Team</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-text-secondary">
          Give your team their own login to this dashboard. <strong className="text-text-primary">Owners</strong> can manage
          the team, billing and the store; <strong className="text-text-primary">members</strong> can use everything else.
        </p>

        <ul className="divide-y divide-border rounded-xl border border-border">
          {members.map((m) => {
            const isMe = m.userId === currentUserId;
            return (
              <li key={m.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-text-primary">
                    {m.name || m.email}
                    {isMe && <span className="ml-1.5 text-text-muted">(you)</span>}
                  </p>
                  {m.name && <p className="truncate text-xs text-text-muted">{m.email}</p>}
                </div>
                {isOwner ? (
                  <select
                    aria-label={`Role for ${m.email}`}
                    className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
                    value={m.role}
                    disabled={pending}
                    onChange={(e) => run(() => changeTeammateRole(m.userId, e.target.value as Role))}
                  >
                    <option value="owner">Owner</option>
                    <option value="member">Member</option>
                  </select>
                ) : (
                  <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs text-text-secondary">{ROLE_LABEL[m.role]}</span>
                )}
                {isOwner && !isMe && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm(`Remove ${m.email} from your team? They'll lose access right away.`)) {
                        run(() => removeTeammate(m.userId));
                      }
                    }}
                  >
                    Remove
                  </Button>
                )}
              </li>
            );
          })}
          {invites.map((i) => (
            <li key={i.email} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-text-primary">{i.email}</p>
                <p className="text-xs text-text-muted">Invited as {ROLE_LABEL[i.role].toLowerCase()} · joins when they sign in</p>
              </div>
              {isOwner && (
                <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => cancelInvite(i.email))}>
                  Cancel invite
                </Button>
              )}
            </li>
          ))}
        </ul>

        {isOwner ? (
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData();
              fd.set('email', email);
              fd.set('role', role);
              run(() => inviteTeammate(fd), () => setEmail(''));
            }}
          >
            <label htmlFor="invite-email" className="sr-only">
              Teammate email
            </label>
            <Input
              id="invite-email"
              type="email"
              required
              placeholder="teammate@yourbrand.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="sm:flex-1"
            />
            <select
              aria-label="Role"
              className="h-10 rounded-lg border border-border bg-surface px-2 text-sm"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              <option value="member">Member</option>
              <option value="owner">Owner</option>
            </select>
            <Button type="submit" disabled={pending || !email}>
              {pending ? 'Working…' : 'Send invite'}
            </Button>
          </form>
        ) : (
          <p className="text-xs text-text-muted">Ask an owner to add or remove teammates.</p>
        )}

        {result && (
          <p role={result.ok ? 'status' : 'alert'} className={`text-sm ${result.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
            {result.ok ? (result.message ?? 'Saved') : result.error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
