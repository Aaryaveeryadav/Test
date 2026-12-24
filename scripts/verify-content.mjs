#!/usr/bin/env node
/**
 * Full-chain content audit for Sahayak — one read-only command that answers
 * "is everything available on the site and to the model?":
 *
 *   1. documents           — rows per kind, storage object present for each
 *   2. document_pages      — page count vs documents.page_count, thin pages,
 *                            page-image render coverage (image_path)
 *   3. chunks              — total, missing embeddings, orphans, pending
 *   4. pyqs                — active vs archived, chapter-less rows
 *   5. per-chapter table   — the Class X Science shelf at a glance
 *   6. verdict             — SITE-READY or the exact blocking gaps + commands
 *
 * Usage:
 *   node --env-file=.env.local scripts/verify-content.mjs
 */

import { createClient } from '@supabase/supabase-js'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_ || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/verify-content.mjs ...')
  process.exit(1)
}
const supabase = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })

async function fetchAll(table, select) {
  const out = []
  let from = 0
  for (;;) {
    const { data, error } = await supabase.from(table).select(select).range(from, from + 999)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < 1000) return out
    from += 1000
  }
}

async function main() {
  const [docs, chapters, pages, chunks, pyqs] = await Promise.all([
    fetchAll('documents', 'id, kind, title, storage_path, page_count, status, subject_id, chapter_id'),
    fetchAll('chapters', 'id, number, title'),
    fetchAll('document_pages', 'document_id, page_number, content, image_path'),
    fetchAll('chunks', 'id, subject_id, chapter_id, embedding, status, document_id'),
    fetchAll('pyqs', 'id, status, chapter_id, year, exam')
  ])

  // storage.objects: try PostgREST across schemas, fall back to the storage API list
  let objectsByName = null
  try {
    const { data: objRows, error: objErr } = await supabase.schema('storage').from('objects').select('bucket_id, name')
    if (!objErr) objectsByName = new Set((objRows ?? []).map((o) => o.name))
  } catch { /* fall through */ }
  if (!objectsByName) {
    try {
      const names = new Set()
      for (const prefix of ['', 'ingest/']) {
        const { data: listed } = await supabase.storage.from('documents').list(prefix, { limit: 1000 })
        for (const o of listed ?? []) {
          if (o.id) names.add(prefix ? `${prefix}${o.name}` : o.name) // o.id null ⇒ it's a folder
        }
      }
      objectsByName = names
    } catch {
      objectsByName = null // storage API also unreachable → report 'n/a'
    }
  }

  const chNumber = new Map(chapters.map((c) => [c.id, c.number]))
  const chTitle = new Map(chapters.map((c) => [c.id, c.title]))

  // ---- 1. documents ----
  const byKind = {}
  for (const d of docs) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1
  console.log('== Documents ==')
  console.log(`  total ${docs.length}` + Object.entries(byKind).map(([k, v]) => `  · ${k}: ${v}`).join(''))

  const noStorage = []
  for (const d of docs) {
    if (objectsByName && !objectsByName.has(d.storage_path)) noStorage.push(d)
  }
  // ---- 2. pages ----
  const pagesByDoc = new Map()
  for (const p of pages) {
    const cur = pagesByDoc.get(p.document_id) ?? { n: 0, thin: 0, images: 0 }
    cur.n++
    if ((p.content ?? '').length < 60) cur.thin++
    if (p.image_path) cur.images++
    pagesByDoc.set(p.document_id, cur)
  }
  let pagesTotal = 0, pagesThin = 0, pagesWithImage = 0, pageCountMismatches = 0
  for (const d of docs) {
    const s = pagesByDoc.get(d.id) ?? { n: 0, thin: 0, images: 0 }
    pagesTotal += s.n
    pagesThin += s.thin
    pagesWithImage += s.images
    if (d.page_count && s.n && s.n !== d.page_count) pageCountMismatches++
  }

  // ---- 3. chunks ----
  const noEmb = chunks.filter((c) => !c.embedding).length
  const orphan = chunks.filter((c) => !c.subject_id).length
  const pending = chunks.filter((c) => c.status !== 'approved').length
  const chunksByDoc = new Map()
  for (const c of chunks) chunksByDoc.set(c.document_id, (chunksByDoc.get(c.document_id) ?? 0) + 1)

  // ---- 4. pyqs ----
  const pyqActive = pyqs.filter((p) => p.status === 'active').length
  const pyqArchived = pyqs.filter((p) => p.status === 'archived').length
  const pyqNoChapter = pyqs.filter((p) => p.status === 'active' && !p.chapter_id).length

  // ---- 5. per-chapter shelf ----
  console.log('\n== Class X Science shelf ==')
  console.log('  ch  pages  images  chunks  storage  title')
  const textbooks = docs.filter((d) => d.kind === 'textbook')
  for (const d of textbooks.sort((a, b) => (chNumber.get(a.chapter_id) ?? 0) - (chNumber.get(b.chapter_id) ?? 0))) {
    const s = pagesByDoc.get(d.id) ?? { n: 0, thin: 0, images: 0 }
    const store = objectsByName ? (objectsByName.has(d.storage_path) ? '✓' : '✗ MISSING') : 'n/a'
    console.log(
      `  ${String(chNumber.get(d.chapter_id) ?? '?').padStart(2)}  ${String(s.n).padStart(5)}  ${String(s.images).padStart(6)}  ${String(chunksByDoc.get(d.id) ?? 0).padStart(6)}  ${store.padEnd(8)}  ${d.title.replace('Science — ', '')}`
    )
  }
  const syllabusDocs = docs.filter((d) => d.kind === 'syllabus')
  for (const d of syllabusDocs) {
    const store = objectsByName ? (objectsByName.has(d.storage_path) ? '✓' : '✗ MISSING') : 'n/a'
    console.log(`  SY  ${String((pagesByDoc.get(d.id) ?? {}).n ?? 0).padStart(5)}  ${String((pagesByDoc.get(d.id) ?? {}).images ?? 0).padStart(6)}  ${String(chunksByDoc.get(d.id) ?? 0).padStart(6)}  ${store.padEnd(8)}  ${d.title}`)
  }

  // ---- 6. verdict ----
  console.log('\n== Totals ==')
  console.log(`  pages          : ${pagesTotal} (thin <60 chars: ${pagesThin}, page-count mismatches: ${pageCountMismatches})`)
  console.log(`  page images    : ${pagesWithImage}/${pagesTotal} rendered`)
  console.log(`  chunks         : ${chunks.length} (missing embeddings: ${noEmb}, orphaned: ${orphan}, not approved: ${pending})`)
  console.log(`  pyqs           : ${pyqActive} active, ${pyqArchived} archived (figure-dependent), chapter-less active: ${pyqNoChapter}`)
  console.log(`  storage objects: ${objectsByName ? objectsByName.size : 'UNREADABLE'} object(s)`)

  const blockers = []
  if (noStorage.length) blockers.push(`storage bucket 'documents' is missing ${noStorage.length}/${docs.length} PDFs → reupload-chapters.mjs + reupload-pdfs.mjs --match-text`)
  if (noEmb) blockers.push(`${noEmb} chunks have no embedding → the tutor cannot retrieve them`)
  if (orphan) blockers.push(`${orphan} orphaned chunks (subject null)`)
  if (pending) blockers.push(`${pending} chunks not approved`)
  const docsNoPages = docs.filter((d) => !pagesByDoc.get(d.id)).length
  if (docsNoPages) blockers.push(`${docsNoPages} documents have no extracted pages yet (not through Extract)`)
  if (pyqArchived && pagesWithImage === 0) blockers.push(`${pyqArchived} figure-dependent PYQs are archived because 0 page images are rendered → render-page-images.mjs after PDFs are restored, then insert-pyqs --replace --activate-figures`)
  if (pyqNoChapter) blockers.push(`${pyqNoChapter} active PYQ rows have no chapter`)
  if (syllabusDocs.length === 0) blockers.push('no syllabus document registered (CBSE 2026-27 Science curriculum) → ingest-syllabus.mjs')

  console.log('\n== Verdict ==')
  if (blockers.length === 0) {
    console.log('  SITE-READY — every layer of the chain checks out.')
  } else {
    console.log(`  ${blockers.length} gap(s):`)
    for (const b of blockers) console.log(`  · ${b}`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
