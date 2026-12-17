import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Postgres-backed sliding-window rate limiter (atomic via SQL function).
 *
 * `failClosed` controls what happens when the rate-limit service itself is
 * unavailable (DB error/pause):
 *  - fail-open  (default): allow the request, log the error. For non-critical
 *    conveniences only.
 *  - fail-closed: DENY the request with a retry-later message. Required for
 *    account creation and AI generation so a limiter outage can never open an
 *    unlimited abuse window.
 */
export async function rateLimit(
  key: string,
  max: number,
  windowSeconds: number,
  opts?: { failClosed?: boolean }
): Promise<{ ok: boolean }> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.rpc('rate_limit_hit', {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max: max
    })
    if (error) {
      console.error('rate_limit_error', error.message)
      return { ok: !opts?.failClosed }
    }
    return { ok: Boolean(data) }
  } catch (err) {
    console.error('rate_limit_error', err)
    // Fail closed where callers pass failClosed — account creation and AI
    // generation must not run unbounded while the limiter is down.
    return { ok: opts?.failClosed ? false : true }
  }
}
