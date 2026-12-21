import Link from 'next/link';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

// Landing page for the "Forgot password?" email. The emailed link verifies the
// token server-side and redirects here with ?token= (or ?error=INVALID_TOKEN).
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await searchParams) ?? {};
  const token = typeof sp.token === 'string' ? sp.token : null;
  if (!token || sp.error) {
    return (
      <div>
        <h1 className="font-display text-[2rem] font-semibold leading-tight tracking-[-0.035em]">Link expired</h1>
        <p className="mt-2.5 text-[15px] text-text-secondary">
          That password link has already been used or has expired. Links last 1 hour.
        </p>
        <Link href="/login" className="mt-6 inline-block text-sm font-medium underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} />;
}
