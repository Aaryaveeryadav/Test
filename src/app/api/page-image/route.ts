import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

const querySchema = z.object({
  doc: z.string().uuid(),
  page: z.coerce.number().int().min(1).max(999)
})

/**
 * Serves a rendered page image from the private `page-images` bucket to
 * signed-in profiles. The browser never talks to storage directly: this route
 * checks the session, resolves `document_pages.image_path`, and streams the
 * object with the service-role key. Images of approved material are the same
 * content students already see cited ("page N") — this just makes the page
 * visible so diagrams/figures are not lost to text extraction.
 */
export async function GET(request: NextRequest) {
  const profile = await getProfile()
  if (!profile) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })

  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid doc/page.' }, { status: 400 })
  const { doc, page } = parsed.data

  const admin = createAdminClient()
  const { data: row, error } = await admin
    .from('document_pages')
    .select('image_path')
    .eq('document_id', doc)
    .eq('page_number', page)
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Lookup failed.' }, { status: 500 })
  if (!row?.image_path) {
    return NextResponse.json({ error: 'No page image available for this page.' }, { status: 404 })
  }

  const { data: blob, error: dlErr } = await admin.storage.from('page-images').download(row.image_path)
  if (dlErr || !blob) return NextResponse.json({ error: 'Page image not found.' }, { status: 404 })

  return new NextResponse(blob, {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      // image_path is content-addressed per document+page; re-renders use the
      // same path with upsert, so a bounded max-age keeps browsers fresh.
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    }
  })
}
