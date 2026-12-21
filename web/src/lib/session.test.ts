import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDashboardSession } from './session';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { claimPendingInvite } from './team-repo';

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn().mockResolvedValue(null),
    },
  },
}));

vi.mock('@/lib/db', () => ({
  db: {
    query: { merchantOwners: { findFirst: vi.fn() }, merchants: { findFirst: vi.fn() } },
  },
}));

vi.mock('./team-repo', async (orig) => ({
  ...(await orig<typeof import('./team-repo')>()),
  claimPendingInvite: vi.fn(),
}));

const user = { id: 'u1', email: 'sam@brand.com', name: null, image: null, emailVerified: true };
const merchantRow = { id: 'SM-TEAM01', name: 'Brand', plan: 'starter', billingStatus: 'active', status: 'active', deletedAt: null };

describe('getDashboardSession', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns null when no session', async () => {
    const result = await getDashboardSession({ headers: new Headers() });
    expect(result).toBeNull();
  });

  it('an invited teammate joins the store on first sign-in, as a member', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValueOnce({ user, session: { id: 's1', expiresAt: new Date() } } as never);
    vi.mocked(db.query.merchantOwners.findFirst).mockResolvedValueOnce(undefined as never);
    vi.mocked(claimPendingInvite).mockResolvedValueOnce({ merchantId: 'SM-TEAM01', role: 'member' });
    vi.mocked(db.query.merchants.findFirst).mockResolvedValueOnce(merchantRow as never);
    const s = await getDashboardSession({ headers: new Headers() });
    expect(claimPendingInvite).toHaveBeenCalledWith(user);
    expect(s?.merchant?.id).toBe('SM-TEAM01');
    expect(s?.role).toBe('member');
  });

  it('existing owners keep their store and never touch invites', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValueOnce({ user, session: { id: 's1', expiresAt: new Date() } } as never);
    vi.mocked(db.query.merchantOwners.findFirst).mockResolvedValueOnce({ merchantId: 'SM-TEAM01', role: 'owner' } as never);
    vi.mocked(db.query.merchants.findFirst).mockResolvedValueOnce(merchantRow as never);
    const s = await getDashboardSession({ headers: new Headers() });
    expect(claimPendingInvite).not.toHaveBeenCalled();
    expect(s?.role).toBe('owner');
  });

  it('no store and no invite → no merchant, no role', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValueOnce({ user, session: { id: 's1', expiresAt: new Date() } } as never);
    vi.mocked(db.query.merchantOwners.findFirst).mockResolvedValueOnce(undefined as never);
    vi.mocked(claimPendingInvite).mockResolvedValueOnce(null);
    const s = await getDashboardSession({ headers: new Headers() });
    expect(s?.merchant).toBeNull();
    expect(s?.role).toBeNull();
  });
});
