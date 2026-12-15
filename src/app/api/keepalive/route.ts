import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Daily ping (scheduled in vercel.json) that keeps the free-tier Supabase
 * project "active" — Supabase auto-pauses projects after a week of inactivity,
 * which takes the whole site down until someone restores it manually.
 */
export async function GET() {
  const admin = createAdminClient()
  const { error } = await admin.from('subjects').select('id').limit(1)
  return NextResponse.json(
    { ok: !error, at: new Date().toISOString(), error: error?.message ?? null },
    { status: error ? 502 : 200 }
  )
}
