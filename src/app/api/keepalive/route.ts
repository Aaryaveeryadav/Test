import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Daily ping (scheduled in vercel.json) that keeps the free-tier Supabase
 * project "active" — Supabase auto-pauses projects after a week of inactivity,
 * which takes the whole site down until someone restores it manually.
 *
 * Security: when CRON_SECRET is configured, Vercel Cron sends
 * `Authorization: Bearer <CRON_SECRET>` — anything else is rejected. Responses
 * are generic and never include database or infrastructure error details.
 * MANUAL STEP: set CRON_SECRET in the Vercel project env so the check is
 * active in production (until then the endpoint answers only the platform
 * scheduler with a generic body and logs a reminder).
 */

function unauthorized(): NextResponse {
  return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET

  if (secret) {
    const provided = req.headers.get('authorization') ?? ''
    const expected = `Bearer ${secret}`
    const a = Buffer.from(provided.slice(0, 256))
    const b = Buffer.from(expected.slice(0, 256))
    const matches = a.length === b.length && timingSafeEqual(a, b)
    if (!matches) return unauthorized()
  } else if (process.env.VERCEL_ENV === 'production') {
    // Defence in depth: with no CRON_SECRET configured, only the platform
    // scheduler (which marks its own invocations) may trigger the check —
    // arbitrary external callers are rejected. Vercel's docs recommend
    // setting CRON_SECRET; this header check is the fallback barrier.
    if (!req.headers.get('x-vercel-cron')) return unauthorized()
    console.warn('keepalive: CRON_SECRET is not configured — set it in the Vercel project env to require cron authorization.')
  }

  const admin = createAdminClient()
  const { error } = await admin.from('subjects').select('id').limit(1)

  if (error) {
    // Generic failure only — never echo the Supabase error message.
    console.error('keepalive_check_failed')
    return NextResponse.json({ ok: false }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
