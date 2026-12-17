import { requireProfile } from '@/lib/auth'
import { VerificationResendForm } from '@/app/signup/signup-form'

export const metadata = { title: 'Verify your email' }

/**
 * Shown when a signed-in account's email is not confirmed yet. Unconfirmed
 * users normally cannot sign in at all (Supabase blocks it); this page is the
 * backstop plus a resend helper for accounts created before delivery was set
 * up. No account detail is revealed here beyond what the session already has.
 */
export default async function VerifyEmailPage() {
  const profile = await requireProfile()

  return (
    <div className="mx-auto my-16 max-w-lg px-4">
      <div className="card text-center">
        <h1 className="font-serif text-2xl font-bold text-stone-900">Verify your email</h1>
        <p className="mt-2 text-sm text-stone-600">
          One quick step left: confirm <strong>{profile.email}</strong> to activate your account. If you signed up
          earlier, open the verification link from your inbox (check the spam folder too).
        </p>
        <div className="mt-4">
          <VerificationResendForm />
        </div>
        <p className="mt-4 text-xs text-stone-400">
          Need help? Your school office can confirm the account for you, or contact the platform administrator.
        </p>
      </div>
    </div>
  )
}
