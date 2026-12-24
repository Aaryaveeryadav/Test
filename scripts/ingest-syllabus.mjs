#!/usr/bin/env node
/**
 * Register the CBSE Class X Science curriculum PDF (2026-27, subject code
 * 086 — CGs, LOs, pedagogy) as a `syllabus` document so the tutor's RAG can
 * cite the new learning outcomes alongside the textbook.
 *
 * The doc enters the SAME pipeline as every other document:
 *   status 'uploaded' → master → Books & documents → Extract → Approve & index
 * (extraction, chunking and nomic-embed vectors are the app's own steps).
 *
 * Idempotent: if a syllabus document for the same subject already exists
 * (kind='syllabus', same resolved subject), the PDF bytes are re-uploaded to
 * it instead of creating a duplicate. The subject is resolved from the
 * existing Science textbook chapter documents, so it cannot land on the
 * wrong subject; override with --subject <uuid> if needed.
 *
 * Usage (user machine):
 *   node --env-file=.env.local scripts/ingest-syllabus.mjs --dry-run --pdf "D:\\path\\Science_SecP1_2026-27.pdf"
 *   node --env-file=.env.local scripts/ingest-syllabus.mjs --pdf "D:\\path\\Science_SecP1_2026-27.pdf"
 *
 * After registering: open the master documents page, run Extract, review and
 * Approve & index — then it is live for generation.
 */

import { existsSync, readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const pdfIdx = argv.indexOf('--pdf')
const subjectIdx = argv.indexOf('--subject')
const titleIdx = argv.indexOf('--title')

const PDF_PATH = pdfIdx >= 0 ? resolve(argv[pdfIdx + 1]) : null
const SUBJECT_OVERRIDE = subjectIdx >= 0 ? argv[subjectIdx + 1] : null
const TITLE_OVERRIDE = titleIdx >= 0 ? argv[titleIdx + 1] : null

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_ || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/ingest-syllabus.mjs ...')
  process.exit(1)
}
const supabase = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })

async function pdfPageCount(pdfPath) {
  const mod = await import('pdf-parse')
  const pdfParse = mod.default ?? mod
  return (await pdfParse(readFileSync(pdfPath))).numpages
}

async function main() {
  if (!PDF_PATH || !existsSync(PDF_PATH)) {
    console.error(`PDF not found: ${PDF_PATH ?? '(no --pdf given)'} — pass --pdf <path to Science_SecP1_2026-27.pdf>`)
    process.exit(1)
  }
  const pc = await pdfPageCount(PDF_PATH)
  const bytes = readFileSync(PDF_PATH)
  const bufSizeMB = (bytes.length / 1024 / 1024).toFixed(1)

  // resolve subject from the Science textbook chapters already in the DB
  let subjectId = SUBJECT_OVERRIDE
  let subjectLabel = SUBJECT_OVERRIDE ? 'override' : null
  if (!subjectId) {
    const { data: docs, error } = await supabase
      .from('documents')
      .select('subject_id, title')
      .eq('kind', 'textbook')
      .limit(20)
    if (error) throw error
    if (!docs?.length) {
      console.error('No textbook documents found to derive the subject from — pass --subject <uuid>')
      process.exit(1)
    }
    // the chapter docs all share one subject for Class X Science
    subjectId = docs[0].subject_id
    subjectLabel = `derived from textbook doc "${docs[0].title}" (${docs.length} chapters checked)`
    const distinct = new Set(docs.map((d) => d.subject_id))
    if (distinct.size !== 1) {
      console.error(`Textbook documents span ${distinct.size} subjects — pass --subject <uuid> explicitly`)
      process.exit(1)
    }
  }
  const { data: subj } = await supabase.from('subjects').select('id, name, code').eq('id', subjectId).maybeSingle()
  console.log(`PDF       : ${basename(PDF_PATH)} (${pc} pages, ${bufSizeMB} MB)`)
  console.log(`Subject   : ${subj ? `${subj.name} (code ${subj.code ?? '—'})` : subjectId} — ${subjectLabel ?? 'override'}`)

  const title = TITLE_OVERRIDE ?? 'Science — Curriculum 2026-27 (CBSE, code 086)'

  // idempotency: existing syllabus doc for this subject?
  const { data: existing } = await supabase
    .from('documents')
    .select('id, title, storage_path, page_count')
    .eq('kind', 'syllabus')
    .eq('subject_id', subjectId)
    .limit(5)
  if (existing?.length) {
    const doc = existing[0]
    if (dryRun) {
      console.log(`Existing syllabus document: ${doc.id} "${doc.title}" — would re-upload bytes to ${doc.storage_path}`)
      console.log('\nDRY RUN — nothing written. Re-run without --dry-run to upload.')
      return
    }
    const { error } = await supabase.storage.from('documents').upload(doc.storage_path, bytes, { contentType: 'application/pdf', upsert: true })
    if (error) throw error
    console.log(`Existing syllabus document found: ${doc.id} "${doc.title}" — PDF bytes re-uploaded (${bufSizeMB} MB)`)
    console.log('\nNext: master → Books & documents → Extract → review → Approve & index')
    return
  }

  // create the document row (same shape the site uploader creates)
  const storagePath = `ingest/${crypto.randomUUID()}.pdf`
  if (dryRun) {
    console.log(`Would insert document row: "${title}", kind syllabus, status uploaded, ${pc} pages`)
    console.log(`Would upload PDF to bucket 'documents' key ${storagePath}`)
    console.log('\nDRY RUN — nothing written. Re-run without --dry-run to register.')
    return
  }
  const { data: inserted, error: insErr } = await supabase
    .from('documents')
    .insert({
      owner_scope: 'master',
      subject_id: subjectId,
      chapter_id: null,
      kind: 'syllabus',
      title,
      storage_path: storagePath,
      page_count: pc,
      status: 'uploaded'
    })
    .select('id, title')
    .single()
  if (insErr) throw insErr
  const { error: upErr } = await supabase.storage.from('documents').upload(storagePath, bytes, { contentType: 'application/pdf', upsert: true })
  if (upErr) {
    console.error(`Document row ${inserted.id} created but PDF upload FAILED: ${upErr.message}`)
    console.error('Delete the row or re-run the script (it will find the existing row) once storage is writable.')
    process.exit(1)
  }
  console.log(`✓ Registered "${inserted.title}" → ${inserted.id} (${pc} pages, ${bufSizeMB} MB)`)
  console.log('\nNext: master → Books & documents → Extract → review → Approve & index')
  console.log('Then: node --env-file=.env.local scripts/verify-content.mjs')
}

main().catch((e) => { console.error(e); process.exit(1) })
