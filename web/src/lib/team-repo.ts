import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { accounts, merchantInvites, merchantOwners, merchants, users } from '@shoppingmate/db/schema';
import { db } from './db';

// Team access. Owners run the store (team, billing, deleting it); members use
// the dashboard day to day. One login belongs to one store (see session.ts).
export type TeamRole = 'owner' | 'member';

export const TEAM_ROLES: readonly TeamRole[] = ['owner', 'member'];

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export type TeamMember = { userId: string; email: string; name: string | null; role: TeamRole; joinedAt: Date };
export type PendingInvite = { email: string; role: TeamRole; invitedAt: Date };

export async function listTeam(merchantId: string): Promise<{ members: TeamMember[]; invites: PendingInvite[] }> {
  const members = await db
    .select({
      userId: merchantOwners.userId,
      email: users.email,
      name: users.name,
      role: merchantOwners.role,
      joinedAt: merchantOwners.createdAt,
    })
    .from(merchantOwners)
    .innerJoin(users, eq(users.id, merchantOwners.userId))
    .where(eq(merchantOwners.merchantId, merchantId))
    .orderBy(asc(merchantOwners.createdAt));
  const invites = await db
    .select({ email: merchantInvites.email, role: merchantInvites.role, invitedAt: merchantInvites.createdAt })
    .from(merchantInvites)
    .where(and(eq(merchantInvites.merchantId, merchantId), isNull(merchantInvites.acceptedAt)))
    .orderBy(asc(merchantInvites.createdAt));
  return {
    members: members.map((m) => ({ ...m, role: asRole(m.role) })),
    invites: invites.map((i) => ({ ...i, role: asRole(i.role) })),
  };
}

export function asRole(role: string | null | undefined): TeamRole {
  return role === 'member' ? 'member' : 'owner';
}

/**
 * First sign-in of an invited teammate: turn their open invite into a
 * merchant_owners row. Only for verified emails (magic link / Google), so
 * nobody can claim an invite for an address they don't control.
 */
export async function claimPendingInvite(user: { id: string; email: string; emailVerified?: boolean | null }) {
  if (!user.emailVerified) return null;
  const email = normalizeEmail(user.email);
  const [invite] = await db
    .select({ merchantId: merchantInvites.merchantId, role: merchantInvites.role })
    .from(merchantInvites)
    .innerJoin(merchants, eq(merchants.id, merchantInvites.merchantId))
    .where(and(eq(merchantInvites.email, email), isNull(merchantInvites.acceptedAt), isNull(merchants.deletedAt)))
    .orderBy(asc(merchantInvites.createdAt))
    .limit(1);
  if (!invite) return null;
  await db
    .insert(merchantOwners)
    .values({ userId: user.id, merchantId: invite.merchantId, role: asRole(invite.role) })
    .onConflictDoNothing();
  await db
    .update(merchantInvites)
    .set({ acceptedAt: new Date() })
    .where(and(eq(merchantInvites.merchantId, invite.merchantId), eq(merchantInvites.email, email)));
  return { merchantId: invite.merchantId, role: asRole(invite.role) };
}

export async function countOwners(merchantId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(merchantOwners)
    .where(and(eq(merchantOwners.merchantId, merchantId), eq(merchantOwners.role, 'owner')));
  return row?.n ?? 0;
}

/** True when this login can sign in with a password (has a credential account). */
export async function hasPassword(userId: string): Promise<boolean> {
  const rows = await db
    .select({ password: accounts.password })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, 'credential')));
  return rows.some((r) => !!r.password);
}
