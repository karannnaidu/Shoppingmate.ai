import { Resend } from 'resend';

let _resend: Resend | null = null;

function getResend(): Resend {
  if (_resend) return _resend;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY is not set');
  _resend = new Resend(apiKey);
  return _resend;
}

export const resend = new Proxy({} as Resend, {
  get(_target, prop) {
    const c = getResend();
    const v = (c as unknown as Record<string | symbol, unknown>)[prop];
    return typeof v === 'function' ? (v as (...args: unknown[]) => unknown).bind(c) : v;
  },
});

export async function sendMagicLink(email: string, url: string) {
  await resend.emails.send({
    from: process.env.RESEND_FROM ?? 'shoppingmate <onboarding@resend.dev>',
    to: email,
    subject: 'Sign in to shoppingmate',
    html: `<p>Click to sign in:</p><p><a href="${url}">${url}</a></p><p>This link expires in 15 minutes.</p>`,
  });
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export async function sendPasswordReset(email: string, url: string) {
  await resend.emails.send({
    from: process.env.RESEND_FROM ?? 'shoppingmate <onboarding@resend.dev>',
    to: email,
    subject: 'Set your shoppingmate password',
    html: `<p>Use this link to set a new password for your shoppingmate dashboard:</p><p><a href="${url}">${url}</a></p><p>It expires in 1 hour. If you didn't ask for this, you can ignore this email.</p>`,
  });
}

export async function sendTeamInvite(opts: { email: string; brand: string; inviter: string; role: 'owner' | 'member'; loginUrl: string }) {
  const brand = esc(opts.brand);
  const inviter = esc(opts.inviter);
  const access = opts.role === 'owner' ? 'full owner access (team, billing and settings)' : 'access to the dashboard';
  await resend.emails.send({
    from: process.env.RESEND_FROM ?? 'shoppingmate <onboarding@resend.dev>',
    to: opts.email,
    subject: `${opts.inviter} invited you to ${opts.brand} on shoppingmate`,
    html: `<p>${inviter} gave you ${access} for <strong>${brand}</strong> on shoppingmate.</p><p>Sign in with this email address (${esc(opts.email)}) to join:</p><p><a href="${opts.loginUrl}">${opts.loginUrl}</a></p><p>We'll email you a one-time sign-in link. Once you're in, you can set a password under Settings.</p>`,
  });
}
