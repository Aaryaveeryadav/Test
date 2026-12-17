import 'server-only'

/**
 * Best-effort client IP for ABUSE LIMITS ONLY (never for identity).
 *
 * Trust model: on Vercel, the platform sets `x-real-ip` / `x-forwarded-for`
 * from the actual TCP peer and always sends `x-vercel-id`; a client cannot
 * inject values ahead of the platform. We therefore only trust these headers
 * when the request carries a Vercel platform marker. Without it (local dev,
 * self-hosted, direct curl) every caller shares the "unknown" bucket — limits
 * still work, they are just coarse. A client-supplied `x-forwarded-for` chain
 * is NEVER followed: only the FIRST entry is read, and only on Vercel.
 */
export function clientIp(hdrs: { get(name: string): string | null }): string {
  const h = hdrs
  const onVercel = Boolean(h.get('x-vercel-id'))
  if (!onVercel) return 'unknown'

  const real = h.get('x-real-ip')?.trim()
  if (real) return real.slice(0, 64)

  const forwarded = h.get('x-vercel-forwarded-for') ?? h.get('x-forwarded-for')
  const first = forwarded?.split(',')[0]?.trim()
  if (first) return first.slice(0, 64)

  return 'unknown'
}
