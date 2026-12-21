'use server';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { merchantInvites, merchantOwners, users } from '@shoppingmate/db/schema';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { getDashboardSession } from '@/lib/session';
import { sendTeamInvite } from '@/lib/resend';
import { countOwners, hasPassword, normalizeEmail, TEAM_ROLES, type TeamRole } from '@/lib/team-repo';

// Results come back as values (not throws) so the forms can show the reason.
export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

async function requireOwner() {
  const session = await getDashboardSession({ headers: await headers() });
  if (!session?.merchant) return { error: 'Please sign in again.' } as const;
  if (session.role !== 'owner') return { error: 'Only store owners can manage the team.' } as const;
  return { session, merchant: session.merchant } as const;
}

const InviteSchema = z.object({
  email: z.string().trim().email().max(200),
  role: z.enum(TEAM_ROLES as [TeamRole, ...TeamRole[]]),
});

export async function inviteTeammate(formData: FormData): Promise<ActionResult> {
  const ctx = await requireOwner();
  if ('error' in ctx) return { ok: false, error: ctx.error! };
  const parsed = InviteSchema.safeParse({ email: formData.get('email'), role: formData.get('role') ?? 'member' });
  if (!parsed.success) return { ok: false, error: 'Enter a valid email address.' };
  const email = normalizeEmail(parsed.data.email);
  const role = parsed.data.role;

  // Already on a store? One login = one store, so they can't be added here.
  const [existing] = await db
    .select({ merchantId: merchantOwners.merchantId })
    .from(merchantOwners)
    .innerJoin(users, eq(users.id, merchantOwners.userId))
    .where(eq(users.email, email))
    .limit(1);
  if (existing?.merchantId === ctx.merchant.id) return { ok: false, error: `${email} is already on your team.` };
  if (existing) {
    return {
      ok: false,
      error: `${email} already has its own shoppingmate store. Invite a different email address for them.`,
    };
  }

  await db
    .insert(merchantInvites)
    .values({ merchantId: ctx.merchant.id, email, role, invitedBy: ctx.session.user.id })
    .onConflictDoUpdate({
      target: [merchantInvites.merchantId, merchantInvites.email],
      set: { role, invitedBy: ctx.session.user.id, createdAt: new Date(), acceptedAt: null },
    });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.shoppingmate.shop';
  try {
    await sendTeamInvite({
      email,
      role,
      brand: ctx.merchant.name ?? ctx.merchant.domain ?? 'your store',
      inviter: ctx.session.user.name || ctx.session.user.email,
      loginUrl: `${appUrl}/login?email=${encodeURIComponent(email)}`,
    });
  } catch {
    revalidatePath('/app/settings');
    return { ok: true, message: `Invite saved, but the email didn't send. Ask ${email} to sign in at ${appUrl}/login.` };
  }
  revalidatePath('/app/settings');
  return { ok: true, message: `Invite sent to ${email}.` };
}

export async function cancelInvite(email: string): Promise<ActionResult> {
  const ctx = await requireOwner();
  if ('error' in ctx) return { ok: false, error: ctx.error! };
  await db
    .delete(merchantInvites)
    .where(
      and(
        eq(merchantInvites.merchantId, ctx.merchant.id),
        eq(merchantInvites.email, normalizeEmail(email)),
        isNull(merchantInvites.acceptedAt),
      ),
    );
  revalidatePath('/app/settings');
  return { ok: true };
}

export async function removeTeammate(userId: string): Promise<ActionResult> {
  const ctx = await requireOwner();
  if ('error' in ctx) return { ok: false, error: ctx.error! };
  const [row] = await db
    .select({ role: merchantOwners.role })
    .from(merchantOwners)
    .where(and(eq(merchantOwners.merchantId, ctx.merchant.id), eq(merchantOwners.userId, userId)));
  if (!row) return { ok: false, error: 'That person is not on your team.' };
  if (row.role === 'owner' && (await countOwners(ctx.merchant.id)) <= 1) {
    return { ok: false, error: 'Your store needs at least one owner. Make someone else an owner first.' };
  }
  await db
    .delete(merchantOwners)
    .where(and(eq(merchantOwners.merchantId, ctx.merchant.id), eq(merchantOwners.userId, userId)));
  // Let them be re-invited later.
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  if (u) {
    await db
      .delete(merchantInvites)
      .where(and(eq(merchantInvites.merchantId, ctx.merchant.id), eq(merchantInvites.email, normalizeEmail(u.email))));
  }
  revalidatePath('/app/settings');
  return { ok: true };
}

export async function changeTeammateRole(userId: string, role: TeamRole): Promise<ActionResult> {
  const ctx = await requireOwner();
  if ('error' in ctx) return { ok: false, error: ctx.error! };
  if (!TEAM_ROLES.includes(role)) return { ok: false, error: 'Unknown role.' };
  if (role === 'member' && userId === ctx.session.user.id && (await countOwners(ctx.merchant.id)) <= 1) {
    return { ok: false, error: 'Your store needs at least one owner. Make someone else an owner first.' };
  }
  await db
    .update(merchantOwners)
    .set({ role })
    .where(and(eq(merchantOwners.merchantId, ctx.merchant.id), eq(merchantOwners.userId, userId)));
  revalidatePath('/app/settings');
  return { ok: true };
}

// ---- Password -------------------------------------------------------------

const PasswordSchema = z.object({
  newPassword: z.string().min(8, 'Use at least 8 characters.').max(128, 'That password is too long.'),
  currentPassword: z.string().optional(),
});

export async function savePassword(formData: FormData): Promise<ActionResult> {
  const hdrs = await headers();
  const session = await getDashboardSession({ headers: hdrs });
  if (!session) return { ok: false, error: 'Please sign in again.' };
  const parsed = PasswordSchema.safeParse({
    newPassword: formData.get('newPassword'),
    currentPassword: formData.get('currentPassword') || undefined,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the password.' };
  const { newPassword, currentPassword } = parsed.data;

  try {
    if (await hasPassword(session.user.id)) {
      // Changing an existing password needs the current one — a borrowed
      // laptop with an open session shouldn't be enough to take the account.
      if (!currentPassword) return { ok: false, error: 'Enter your current password.' };
      await auth.api.changePassword({
        body: { currentPassword, newPassword, revokeOtherSessions: true },
        headers: hdrs,
      });
    } else {
      await auth.api.setPassword({ body: { newPassword }, headers: hdrs });
    }
  } catch (err) {
    const msg = (err as Error).message ?? '';
    if (/invalid password/i.test(msg)) return { ok: false, error: 'Your current password is wrong.' };
    return { ok: false, error: "We couldn't save that password. Please try again." };
  }
  revalidatePath('/app/settings');
  return { ok: true, message: 'Password saved. You can now sign in with your email and password.' };
}
