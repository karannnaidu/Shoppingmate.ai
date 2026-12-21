import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDashboardSession } from '@/lib/session';
import { countOwners } from '@/lib/team-repo';
import { inviteTeammate, removeTeammate, savePassword } from './team-actions';

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/session', () => ({ getDashboardSession: vi.fn() }));
vi.mock('@/lib/resend', () => ({ sendTeamInvite: vi.fn() }));
vi.mock('@/lib/auth', () => ({ auth: { api: { setPassword: vi.fn(), changePassword: vi.fn() } } }));
vi.mock('@/lib/team-repo', async (orig) => ({
  ...(await orig<typeof import('@/lib/team-repo')>()),
  countOwners: vi.fn(),
  hasPassword: vi.fn(),
}));

// Chainable stand-in for drizzle: every builder call returns itself and the
// chain resolves to `rows`.
let rows: unknown[] = [];
const chain: Record<string, unknown> = {};
for (const k of ['select', 'from', 'innerJoin', 'where', 'limit', 'orderBy', 'insert', 'values', 'onConflictDoUpdate', 'delete', 'update', 'set']) {
  chain[k] = vi.fn(() => chain);
}
chain.then = (res: (v: unknown) => unknown) => Promise.resolve(rows).then(res);
vi.mock('@/lib/db', () => ({ db: new Proxy({}, { get: (_t, k) => chain[k as string] }) }));

const merchant = { id: 'SM-TEAM01', name: 'Brand', domain: 'brand.com' };
const as = (role: 'owner' | 'member') =>
  vi.mocked(getDashboardSession).mockResolvedValue({
    user: { id: 'u1', email: 'owner@brand.com', name: 'Owner', image: null },
    session: { id: 's', expiresAt: new Date() },
    role,
    merchant,
  } as never);

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe('team actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rows = [];
  });

  it('members cannot invite teammates', async () => {
    as('member');
    const r = await inviteTeammate(fd({ email: 'new@brand.com', role: 'member' }));
    expect(r).toEqual({ ok: false, error: 'Only store owners can manage the team.' });
  });

  it('owners can invite a new email', async () => {
    as('owner');
    const r = await inviteTeammate(fd({ email: 'New@Brand.com ', role: 'member' }));
    expect(r.ok).toBe(true);
    expect(chain.values).toHaveBeenCalledWith(expect.objectContaining({ email: 'new@brand.com', role: 'member', merchantId: 'SM-TEAM01' }));
  });

  it('refuses an email that already runs another store', async () => {
    as('owner');
    rows = [{ merchantId: 'SM-OTHER1' }];
    const r = await inviteTeammate(fd({ email: 'taken@x.com', role: 'member' }));
    expect(r.ok).toBe(false);
  });

  it('cannot remove the last owner', async () => {
    as('owner');
    rows = [{ role: 'owner' }];
    vi.mocked(countOwners).mockResolvedValue(1);
    const r = await removeTeammate('u2');
    expect(r).toMatchObject({ ok: false });
  });

  it('rejects a short password', async () => {
    as('member');
    const r = await savePassword(fd({ newPassword: 'short' }));
    expect(r).toEqual({ ok: false, error: 'Use at least 8 characters.' });
  });
});
