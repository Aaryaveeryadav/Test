import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

const querySchema = z.object({
  doc: z.string().uuid()
})

/**
 * Streams the ORIGINAL question-paper PDF from the private `documents` bucket
 * to signed-in profiles. Only indexed papers are served — the same visibility
 * rule as every student surface (the tutor cites these documents; students can
 * read their page images via /api/page-image). The browser never talks to
 * storage directly.
 */
export async function GET(request: NextRequest) {
  const profile = await getProfile()
  if (!profile) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })

  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid doc id.' }, { status: 400 })
  const { doc: docId } = parsed.data

  const admin = createAdminClient()
  const { data: doc, error } = await admin
    .from('documents')
    .select('title, kind, status, storage_path')
    .eq('id', docId)
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Lookup failed.' }, { status: 500 })
  if (!doc?.storage_path || doc.kind !== 'pyq' || doc.status !== 'indexed') {
    return NextResponse.json({ error: 'Paper not available.' }, { status: 404 })
  }

  const { data: file, error: dlErr } = await admin.storage.from('documents').download(doc.storage_path)
  if (dlErr || !file) {
    return NextResponse.json({ error: 'PDF not found in storage.' }, { status: 404 })
  }

  const buf = Buffer.from(await file.arrayBuffer())
  const safeName = (doc.title || 'question-paper').replace(/[^\w .()-]+/g, '_').slice(0, 120)
  return new NextResponse(buf, {
    status: 200,
    headers: {
      'content-type': 'application/pdf',
      'content-length': String(buf.length),
      'content-disposition': `attachment; filename="${safeName}.pdf"`,
      'cache-control': 'private, max-age=3600'
    }
  })
}
