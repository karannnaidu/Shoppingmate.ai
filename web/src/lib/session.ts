import { auth } from './auth';
import { db } from './db';
import { eq } from 'drizzle-orm';
import { merchantOwners, merchants } from '@shoppingmate/db/schema';
import { asRole, claimPendingInvite, type TeamRole } from './team-repo';

export type DashboardSession = {
  user: { id: string; email: string; name: string | null; image: string | null };
  session: { id: string; expiresAt: Date };
  /** This login's role on the store: owners manage team, billing and deletion. */
  role: TeamRole | null;
  merchant: {
    id: string;
    name: string | null;
    topupBalance: number;
    plan: string;
    billingStatus: string;
    status: string;
    domain: string | null;
    widgetPosition: string | null;
    widgetSize: string | null;
    widgetAccent: string | null;
    widgetLabel: string | null;
    widgetGreeting: string | null;
    persona: { voiceDescriptorId: string; brandVoiceNotes: string; toneValue: number } | null;
    leadWebhookUrl: string | null;
    knowledgeBaseStatus: string;
    lastWidgetPing: Date | null;
  } | null;
};

export async function getDashboardSession({ headers }: { headers: Headers }): Promise<DashboardSession | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;

  let ownerRow: { merchantId: string; role: string } | null | undefined = await db.query.merchantOwners.findFirst({
    where: eq(merchantOwners.userId, session.user.id),
  });
  // A teammate signing in for the first time joins the store that invited them.
  if (!ownerRow) ownerRow = await claimPendingInvite(session.user).catch(() => null);

  let merchant: DashboardSession['merchant'] = null;
  if (ownerRow) {
    const m = await db.query.merchants.findFirst({
      where: eq(merchants.id, ownerRow.merchantId),
    });
    if (m && !m.deletedAt) {
      merchant = {
        id: m.id,
        name: m.name ?? null,
        topupBalance: m.topupBalance ?? 0,
        plan: m.plan,
        billingStatus: m.billingStatus,
        status: m.status,
        domain: m.domain,
        widgetPosition: m.widgetPosition,
        widgetSize: m.widgetSize,
        widgetAccent: m.widgetAccent,
        widgetLabel: m.widgetLabel,
        widgetGreeting: m.widgetGreeting,
        persona: m.persona ?? null,
        leadWebhookUrl: m.leadWebhookUrl,
        knowledgeBaseStatus: m.knowledgeBaseStatus,
        lastWidgetPing: m.lastWidgetPing,
      };
    }
  }

  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name ?? null,
      image: session.user.image ?? null,
    },
    session: { id: session.session.id, expiresAt: session.session.expiresAt },
    role: merchant && ownerRow ? asRole(ownerRow.role) : null,
    merchant,
  };
}

export function resolveOnboardingStep(merchant: DashboardSession['merchant']): string {
  if (!merchant) return '/app/onboarding?step=2';
  if (merchant.billingStatus === 'pending') return '/app/onboarding?step=2';
  if (merchant.status === 'suspended') return '/app/billing';
  // Route by what's actually DONE, not the worker's catalog status. Using the
  // worker's 'onboarding' status here bounced merchants back to step 3 the
  // moment they connected a store (the store-URL form sets status='onboarding'),
  // creating a loop out of step 4. The two real gates are: is a store connected
  // (domain set) and has the widget been seen live (lastWidgetPing).
  if (!merchant.domain) return '/app/onboarding?step=3';
  if (!merchant.lastWidgetPing) return '/app/onboarding?step=4';
  return '/app';
}
