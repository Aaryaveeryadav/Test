'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { audit } from '@/lib/audit'
import { num, optStr, str } from '@/lib/form'
import { syncPyqChunk, removePyqChunk, indexDocumentPages } from '@/lib/rag-sync'
import { chapterMetaFromFilename, detectChapterMeta, extractPdfPages, topicTitlesFromPages } from '@/lib/pdf'
import { extractDocumentIntelligence } from '@/lib/ai/doc-intel'
import type { ActionState, BeginChapterUploadResult } from '@/lib/types'

// ---------------------------------------------------------------------------
// Schools (master administrator only)
// ---------------------------------------------------------------------------

export async function upsertSchool(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const id = optStr(formData, 'school_id')
  const name = str(formData, 'name')
  const code = str(formData, 'code').toUpperCase()
  const boardId = optStr(formData, 'board_id')
  const address = optStr(formData, 'address')

  if (name.length < 3) return { error: 'School name is too short.' }
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) {
    return { error: 'School code must be 3–20 characters (letters, numbers, dashes).' }
  }

  const admin = createAdminClient()
  if (id) {
    const { error } = await admin.from('schools').update({ name, code, board_id: boardId, address }).eq('id', id)
    if (error) return { error: 'Could not update the school (code may be taken).' }
    await audit({ actorId: profile.id, schoolId: id, action: 'schools.updated', entity: 'schools', entityId: id })
    revalidatePath('/master/schools')
    return { success: 'School updated.' }
  }

  const { data, error } = await admin
    .from('schools')
    .insert({ name, code, board_id: boardId, address })
    .select('id')
    .single()
  if (error) return { error: 'Could not create the school (code may be taken).' }
  await audit({ actorId: profile.id, schoolId: data.id, action: 'schools.created', entity: 'schools', entityId: data.id, details: { code } })
  revalidatePath('/master/schools')
  return { success: `School created. Its signup code is ${code}.` }
}

/** Suspend or reactivate a school. Suspension revokes access, including live sessions. */
export async function setSchoolStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const schoolId = str(formData, 'school_id')
  const suspend = str(formData, 'status') === 'suspended'
  const admin = createAdminClient()

  const { data: school } = await admin.from('schools').select('id, name, status').eq('id', schoolId).maybeSingle()
  if (!school) return { error: 'School not found.' }
  const targetStatus = suspend ? 'suspended' : 'active'
  if (school.status === targetStatus) return { error: `School is already ${targetStatus}.` }

  // Ban/unban all members so their auth sessions stop working immediately.
  const { data: members } = await admin
    .from('profiles')
    .select('id')
    .eq('school_id', schoolId)
  let banned = 0
  for (const m of members ?? []) {
    try {
      await admin.auth.admin.updateUserById(m.id, { ban_duration: suspend ? '876000h' : 'none' })
      banned++
    } catch {
      /* profile.status check still applies on next request */
    }
  }

  await admin.from('schools').update({ status: targetStatus }).eq('id', schoolId)
  await audit({
    actorId: profile.id,
    schoolId,
    action: suspend ? 'schools.suspended' : 'schools.reactivated',
    entity: 'schools',
    entityId: schoolId,
    details: { sessions_revoked: banned }
  })
  revalidatePath('/master/schools')
  revalidatePath('/master')
  return {
    success: suspend
      ? `${school.name} suspended. ${banned} users lost access, including existing sessions.`
      : `${school.name} reactivated.`
  }
}

export async function updateSchoolSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const schoolId = str(formData, 'school_id')
  const retentionDays = num(formData, 'retention_days') ?? 90
  const admin = createAdminClient()
  // Merge with existing settings so mastery rules set by the school admin stay.
  const { data: school } = await admin.from('schools').select('id, settings').eq('id', schoolId).maybeSingle()
  if (!school) return { error: 'School not found.' }
  const next = { ...((school.settings ?? {}) as Record<string, unknown>) }
  delete next.ranking_enabled // retired feature
  next.retention_days = Math.min(Math.max(retentionDays, 7), 3650)
  const { error } = await admin.from('schools').update({ settings: next }).eq('id', schoolId)
  if (error) return { error: 'Could not save the settings.' }
  await audit({
    actorId: profile.id,
    schoolId,
    action: 'schools.settings_updated',
    entity: 'schools',
    entityId: schoolId,
    details: { retention_days: next.retention_days }
  })
  revalidatePath('/master/schools')
  return { success: 'Settings saved.' }
}

/** Invite a school administrator (secret link). */
export async function inviteSchoolAdmin(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const schoolId = str(formData, 'school_id')
  const email = str(formData, 'email').toLowerCase()
  if (!email.includes('@')) return { error: 'Please enter a valid email.' }
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('invitations')
    .insert({ school_id: schoolId, role: 'school_admin', email, created_by: profile.id })
    .select('token')
    .single()
  if (error || !data) return { error: 'Could not create the invitation.' }
  await audit({
    actorId: profile.id,
    schoolId,
    action: 'invitations.created',
    entity: 'invitations',
    entityId: data.token,
    details: { role: 'school_admin' }
  })
  revalidatePath('/master/schools')
  return {
    success: 'School-admin invitation created. Share this secret link (expires in 7 days):',
    data: { invite_path: `/signup?invite=${data.token}` }
  }
}

// ---------------------------------------------------------------------------
// Master curriculum CRUD: boards, classes, subjects, chapters, topics,
// formulas, textbooks, PYQs. PYQ edits also refresh their search chunk.
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function fail(message: string): ActionState {
  return { error: message }
}

export async function upsertCurriculumEntity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const entity = str(formData, 'entity')
  const id = optStr(formData, 'id')
  const admin = createAdminClient()
  const uuid = (key: string, required: boolean) => {
    const v = optStr(formData, key)
    if (!v) {
      if (required) throw new Error(`Please choose the required field.`)
      return null
    }
    if (!UUID_RE.test(v)) throw new Error(`Invalid selection for ${key}.`)
    return v
  }
  const text = (key: string, required: boolean, max = 200) => {
    const v = str(formData, key)
    if (!v && required) throw new Error(`Please fill in "${key.replace(/_/g, ' ')}".`)
    if (v.length > max) throw new Error(`"${key.replace(/_/g, ' ')}" is too long.`)
    return v || null
  }
  const int = (key: string, required: boolean, min: number, max: number) => {
    const n = num(formData, key)
    if (n === null) {
      if (required) throw new Error(`Please fill in "${key.replace(/_/g, ' ')}".`)
      return null
    }
    if (n < min || n > max) throw new Error(`"${key.replace(/_/g, ' ')}" must be between ${min} and ${max}.`)
    return Math.round(n)
  }

  try {
    let row: Record<string, unknown> | null = null
    switch (entity) {
      case 'boards': {
        const payload = { name: text('name', true) }
        row = id ? await admin.from('boards').update(payload).eq('id', id).select().single().then((r) => r.data)
          : await admin.from('boards').insert(payload).select().single().then((r) => r.data)
        break
      }
      case 'classes': {
        const payload = { board_id: uuid('board_id', true), grade: int('grade', true, 1, 14), label: text('label', false) }
        row = id ? await admin.from('classes').update(payload).eq('id', id).select().single().then((r) => r.data)
          : await admin.from('classes').insert(payload).select().single().then((r) => r.data)
        break
      }
      case 'subjects': {
        const payload = { class_id: uuid('class_id', true), name: text('name', true), code: text('code', true, 20) }
        row = id ? await admin.from('subjects').update(payload).eq('id', id).select().single().then((r) => r.data)
          : await admin.from('subjects').insert(payload).select().single().then((r) => r.data)
        break
      }
      case 'chapters': {
        const payload = { subject_id: uuid('subject_id', true), number: int('number', true, 0, 100), title: text('title', true) }
        row = id ? await admin.from('chapters').update(payload).eq('id', id).select().single().then((r) => r.data)
          : await admin.from('chapters').insert(payload).select().single().then((r) => r.data)
        break
      }
      case 'topics': {
        const payload = { chapter_id: uuid('chapter_id', true), title: text('title', true), description: text('description', false, 500) }
        row = id ? await admin.from('topics').update(payload).eq('id', id).select().single().then((r) => r.data)
          : await admin.from('topics').insert(payload).select().single().then((r) => r.data)
        break
      }
      case 'textbooks': {
        const payload = {
          subject_id: uuid('subject_id', true),
          title: text('title', true),
          author: text('author', false),
          publisher: text('publisher', false),
          edition: text('edition', false)
        }
        row = id ? await admin.from('textbooks').update(payload).eq('id', id).select().single().then((r) => r.data)
          : await admin.from('textbooks').insert(payload).select().single().then((r) => r.data)
        break
      }
      case 'pyqs': {
        const payload = {
          subject_id: uuid('subject_id', true),
          chapter_id: uuid('chapter_id', false),
          year: int('year', true, 1990, 2030),
          exam: text('exam', false, 100) ?? 'Board Exam',
          question_no: text('question_no', false, 20),
          question_text: text('question_text', true, 3000),
          marks: int('marks', false, 1, 100),
          answer_text: text('answer_text', false, 5000)
        }
        // Server-side ownership check: the chosen chapter must exist, be
        // active, and belong to the SAME subject — a mismatched or invalid
        // chapter_id is rejected here, never trusted from the client.
        if (payload.chapter_id) {
          const { data: pyqChapter } = await admin
            .from('chapters')
            .select('id, subject_id, status')
            .eq('id', payload.chapter_id)
            .maybeSingle()
          if (!pyqChapter) return fail('Selected chapter does not exist — refresh the list and try again.')
          if (pyqChapter.subject_id !== payload.subject_id) {
            return fail('That chapter belongs to a different subject — choose a chapter of the same subject.')
          }
          if (pyqChapter.status !== 'active') {
            return fail('That chapter is archived — choose an active chapter.')
          }
        }
        row = id ? await admin.from('pyqs').update(payload).eq('id', id).select().single().then((r) => r.data)
          : await admin.from('pyqs').insert(payload).select().single().then((r) => r.data)
        if (row) {
          await syncPyqChunk(row as unknown as Parameters<typeof syncPyqChunk>[0])
        }
        break
      }
      default:
        return fail('Unknown curriculum item.')
    }

    if (!row) {
      const msg = 'Could not save. Check for duplicate codes/numbers and that parents exist.'
      return fail(msg)
    }

    await audit({
      actorId: profile.id,
      action: `curriculum.${entity}.upsert`,
      entity,
      entityId: String((row as { id?: string }).id ?? id ?? ''),
      details: {}
    })
    revalidatePath(`/master/curriculum/${entity}`)
    return { success: id ? 'Updated.' : 'Created.' }
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Could not save.')
  }
}

export async function archiveCurriculumEntity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const entity = str(formData, 'entity')
  const id = str(formData, 'id')
  const archived = str(formData, 'archived') === '1'
  const allowed = ['boards', 'classes', 'subjects', 'chapters', 'topics', 'textbooks', 'pyqs']
  if (!allowed.includes(entity)) return fail('Unknown curriculum item.')
  if (!id) return fail('Missing item id.')
  try {
    const admin = createAdminClient()
    const { data: existing } = await admin.from(entity).select('id, status').eq('id', id).maybeSingle()
    if (!existing) return fail('Item not found — it may have been removed already.')
    if (existing.status === (archived ? 'archived' : 'active')) {
      return fail(archived ? 'This item is already archived.' : 'This item is already active.')
    }
    const { error } = await admin
      .from(entity)
      .update({ status: archived ? 'archived' : 'active' })
      .eq('id', id)
    if (error) return fail(`Could not update the status: ${error.message}`)
    if (entity === 'pyqs' && archived) {
      await removePyqChunk(id)
    }
    await audit({
      actorId: profile.id,
      action: `curriculum.${entity}.${archived ? 'archived' : 'restored'}`,
      entity,
      entityId: id
    })
    revalidatePath(`/master/curriculum/${entity}`)
    return { success: archived ? 'Archived (hidden from students, kept for records).' : 'Restored to active.' }
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Could not update the status.')
  }
}

// ---------------------------------------------------------------------------
// Document ingestion: upload → extract → review → approve & index
// ---------------------------------------------------------------------------

/** Hard content check: a PDF must actually start with the %PDF- magic bytes. */
function pdfMagicOk(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString('latin1') === '%PDF-'
}

/** Platform-wide document quota so uploads can never grow unbounded. */
async function documentQuotaOk(admin: ReturnType<typeof createAdminClient>): Promise<boolean> {
  const max = Number(process.env.MAX_DOCUMENT_COUNT || 300)
  const { count } = await admin.from('documents').select('id', { count: 'exact', head: true })
  return (count ?? 0) < max
}

export async function uploadDocument(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const title = str(formData, 'title')
  const subjectId = str(formData, 'subject_id')
  const chapterId = optStr(formData, 'chapter_id')
  const kind = str(formData, 'kind') || 'textbook'
  const file = formData.get('file')

  if (title.length < 3) return fail('Please give the document a title.')
  if (!subjectId) return fail('Please choose the subject.')
  if (!(file instanceof File) || file.size === 0) return fail('Please choose a PDF file.')
  const maxBytes = (Number(process.env.MAX_UPLOAD_MB || 25)) * 1024 * 1024
  if (file.size > maxBytes) return fail(`File is too large (max ${Math.round(maxBytes / 1024 / 1024)} MB).`)
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    return fail('Only PDF files are supported.')
  }

  const admin = createAdminClient()
  const buffer = Buffer.from(await file.arrayBuffer())
  if (!pdfMagicOk(buffer)) return fail('This file does not look like a valid PDF.')
  if (!(await documentQuotaOk(admin))) {
    return fail('Document storage quota reached — archive or delete old documents first.')
  }
  const path = `${crypto.randomUUID()}.pdf`
  const { error: upErr } = await admin.storage
    .from('documents')
    .upload(path, buffer, { contentType: 'application/pdf', upsert: false })
  if (upErr) return fail(`Upload failed: ${upErr.message}`)

  const { data, error } = await admin
    .from('documents')
    .insert({
      owner_scope: 'master',
      subject_id: subjectId,
      chapter_id: chapterId,
      kind: ['textbook', 'syllabus', 'teacher_notes', 'pyq', 'other'].includes(kind) ? kind : 'other',
      title,
      storage_path: path,
      uploaded_by: profile.id,
      status: 'uploaded'
    })
    .select('id')
    .single()
  if (error || !data) return fail('Could not record the document.')

  await audit({
    actorId: profile.id,
    action: 'documents.uploaded',
    entity: 'documents',
    entityId: data.id,
    details: { title, kind }
  })
  revalidatePath('/master/documents')
  return { success: 'Uploaded. Next: run "Extract text", review each page, then "Approve & index".' }
}

export async function extractDocument(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole('master_admin')
  const docId = str(formData, 'document_id')
  const admin = createAdminClient()
  const { data: doc } = await admin
    .from('documents')
    .select('id, storage_path, status, kind')
    .eq('id', docId)
    .maybeSingle()
  if (!doc) return fail('Document not found.')

  const { data: blob, error: dlErr } = await admin.storage.from('documents').download(doc.storage_path)
  if (dlErr || !blob) return fail('Could not download the file from storage.')

  let result: { pages: string[]; numpages: number }
  try {
    result = await extractPdfPages(Buffer.from(await blob.arrayBuffer()))
  } catch (err) {
    console.error('pdf_parse_failed', (err as Error).message)
    return fail('Text extraction failed. The PDF may be encrypted or malformed. (Scanned-image OCR is a known gap — see README.)')
  }
  const pages = result.pages

  const pageCount = result.numpages || pages.length
  if (pageCount === 0) return fail('No pages could be read from this PDF.')

  await admin.from('document_pages').delete().eq('document_id', doc.id)
  const rows = []
  for (let i = 0; i < pages.length; i++) {
    const content = pages[i].replace(/\u0000/g, '').trim()
    rows.push({
      document_id: doc.id,
      page_number: i + 1,
      content,
      status: content.length === 0 ? 'needs_ocr' : 'pending'
    })
  }
  await admin.from('document_pages').insert(rows)
  await admin.from('documents').update({ status: 'extracted', page_count: pageCount }).eq('id', doc.id)

  // Document intelligence: identify title / chapter / topics / (for PYQ papers)
  // questions with the local model, falling back to built-in detection when the
  // model is unavailable. Stored on the row (documents.ai_meta) for the review
  // screen; nothing is applied to the curriculum until a teacher confirms it.
  let intelNote = ''
  try {
    const intel = await extractDocumentIntelligence({
      pages,
      kind: doc.kind,
      subjectName: null
    })
    await admin.from('documents').update({ ai_meta: intel }).eq('id', doc.id)
    intelNote =
      intel.source === 'ai'
        ? ` AI identified ${intel.topics.length} topic${intel.topics.length === 1 ? '' : 's'}` +
          (intel.suggested_questions.length ? ` and ${intel.suggested_questions.length} question${intel.suggested_questions.length === 1 ? '' : 's'}` : '') +
          ' — review them on this page.'
        : ' (Local model unavailable — built-in heading detection used.)'
  } catch (err) {
    console.error('doc_intelligence_store_failed', (err as Error).message)
  }

  await audit({
    action: 'documents.extracted',
    entity: 'documents',
    entityId: doc.id,
    details: { pages: pageCount, needs_ocr: rows.filter((r) => r.status === 'needs_ocr').length }
  })
  revalidatePath(`/master/documents/${doc.id}`)
  revalidatePath('/master/documents')
  return {
    success: `Extracted ${pageCount} pages${intelNote}. Pages with no text layer were marked "needs OCR" — review and edit them or type the content before approving.`
  }
}

export async function savePageContent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole('master_admin')
  const pageId = str(formData, 'page_id')
  const content = str(formData, 'content')
  const admin = createAdminClient()
  await admin
    .from('document_pages')
    .update({ content, status: content.trim().length > 0 ? 'edited' : 'pending' })
    .eq('id', pageId)
  revalidatePath('/master/documents')
  return { success: 'Page saved.' }
}

export async function approveDocument(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole('master_admin')
  const docId = str(formData, 'document_id')
  const admin = createAdminClient()
  const { data: doc } = await admin
    .from('documents')
    .select('id, subject_id, chapter_id, kind, title, school_id')
    .eq('id', docId)
    .maybeSingle()
  if (!doc) return fail('Document not found.')

  const { data: pages } = await admin
    .from('document_pages')
    .select('page_number, content, status')
    .eq('document_id', docId)
    .order('page_number')
  const usable = (pages ?? []).filter((p) => p.status !== 'needs_ocr' && p.content.trim().length > 0)
  if (usable.length === 0) {
    return fail('No approved pages with content. Review/extract pages first (pages marked "needs OCR" are skipped).')
  }

  const { chunks } = await indexDocumentPages(
    {
      id: doc.id,
      school_id: doc.school_id,
      subject_id: doc.subject_id,
      chapter_id: doc.chapter_id,
      kind: doc.kind,
      title: doc.title
    },
    usable.map((p) => ({ page_number: p.page_number, content: p.content }))
  )

  await admin.from('documents').update({ status: 'indexed' }).eq('id', docId)
  await audit({
    action: 'documents.indexed',
    entity: 'documents',
    entityId: docId,
    details: { chunks }
  })
  revalidatePath(`/master/documents/${docId}`)
  revalidatePath('/master/documents')
  return {
    success: `Indexed ${chunks} chunks from ${usable.length} pages. The tutor can now cite this material (page numbers preserved).`
  }
}

export async function rejectDocument(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole('master_admin')
  const docId = str(formData, 'document_id')
  const admin = createAdminClient()
  await admin.from('documents').update({ status: 'rejected' }).eq('id', docId)
  await admin.from('chunks').delete().eq('document_id', docId)
  await audit({ action: 'documents.rejected', entity: 'documents', entityId: docId })
  revalidatePath('/master/documents')
  return { success: 'Document rejected and removed from the search index.' }
}

// ---------------------------------------------------------------------------
// Chapter PDF upload: picks the subject, stores the PDF, records the page
// count, and auto-creates draft topics from the chapter's section headings.
// The chapter itself can be auto-created: the chapter number/title are read
// from the PDF's opener pages (falling back to the filename), and if a chapter
// with the same number already exists in the subject the PDF attaches there.
// ---------------------------------------------------------------------------

type ChapterRow = { id: string; number: number; title: string; subject_id: string }

async function resolveOrCreateChapter(
  admin: ReturnType<typeof createAdminClient>,
  subjectId: string,
  number: number | null,
  title: string | null
): Promise<ChapterRow> {
  // Fall back to "next free number" when the PDF/filename gave no usable one.
  let resolved = number
  if (resolved == null) {
    const { data: sib } = await admin
      .from('chapters')
      .select('number')
      .eq('subject_id', subjectId)
      .order('number')
    const nums = (sib ?? []).map((c) => Number(c.number))
    resolved = nums.length > 0 ? Math.max(...nums) + 1 : 1
  }
  const resolvedTitle = title && title.trim().length >= 4 ? title.trim() : `Chapter ${resolved}`
  const { data, error } = await admin
    .from('chapters')
    .insert({ subject_id: subjectId, number: resolved, title: resolvedTitle })
    .select('id, number, title, subject_id')
    .single()
  if (!error && data) return data as ChapterRow
  // Unique (subject_id, number) race against another upload — attach instead.
  const { data: existing } = await admin
    .from('chapters')
    .select('id, number, title, subject_id')
    .eq('subject_id', subjectId)
    .eq('number', resolved)
    .maybeSingle()
  if (existing) return existing as ChapterRow
  throw new Error(error?.message ?? 'Could not create the chapter row.')
}

/**
 * Step 1 of the chapter-PDF upload: validate the subject/chapter choice and
 * hand the browser a ONE-TIME Supabase Storage signed upload URL, so the PDF
 * travels directly from the browser to storage. Vercel caps serverless
 * request bodies at ~4.5 MB, which crashed the old single-action upload for
 * larger PDFs — this path has no such limit (the advertised 25 MB is enforced
 * in step 2 after the bytes have landed in storage).
 */
export async function beginChapterPdfUpload(formData: FormData): Promise<BeginChapterUploadResult> {
  await requireRole('master_admin')
  const subjectId = str(formData, 'subject_id')
  const chapterChoice = str(formData, 'chapter_id')

  if (!subjectId) return { ok: false, error: 'Please choose the subject.' }
  const admin = createAdminClient()
  const { data: subject } = await admin
    .from('subjects')
    .select('id, status')
    .eq('id', subjectId)
    .maybeSingle()
  if (!subject) return { ok: false, error: 'Subject not found.' }
  if (chapterChoice && chapterChoice !== 'new') {
    const { data: chapter } = await admin
      .from('chapters')
      .select('id, subject_id')
      .eq('id', chapterChoice)
      .maybeSingle()
    if (!chapter) return { ok: false, error: 'Chapter not found.' }
    if (chapter.subject_id !== subjectId) {
      return {
        ok: false,
        error: 'That chapter belongs to a different subject — pick a matching subject or use auto-create.'
      }
    }
  }

  const path = `chapter/${crypto.randomUUID()}.pdf`
  const { data: signed, error } = await admin.storage.from('documents').createSignedUploadUrl(path)
  if (error || !signed) {
    return { ok: false, error: `Could not start the upload: ${error?.message ?? 'no signed URL returned'}` }
  }
  // signedUrl is already ABSOLUTE (storage-js resolves it against the storage
  // origin) and contains bucket + path + one-time token — the browser must
  // use it verbatim; rebuilding it from the token alone loses the bucket and
  // storage answers 400.
  return { ok: true, path, signedUrl: signed.signedUrl }
}

/**
 * Step 2: the browser has already PUT the file into storage. Download it
 * server-side (no request-body limit applies to downloads) and run the
 * chapter ingest pipeline.
 */
export async function completeChapterPdfUpload(input: {
  path: string
  filename: string
  subjectId: string
  chapterChoice: string
}): Promise<ActionState> {
  const profile = await requireRole('master_admin')
  const subjectId = String(input?.subjectId ?? '')
  const chapterChoice = String(input?.chapterChoice ?? '')
  const filename = String(input?.filename ?? 'chapter.pdf')
  const path = String(input?.path ?? '')
  if (!subjectId) return fail('Please choose the subject.')
  // Only paths issued by beginChapterPdfUpload are accepted.
  if (!/^chapter\/[0-9a-f-]{36}\.pdf$/i.test(path)) return fail('Invalid upload reference.')
  if (!filename.toLowerCase().endsWith('.pdf')) return fail('Only PDF files are supported.')

  const admin = createAdminClient()
  const { data: blob, error: dlErr } = await admin.storage.from('documents').download(path)
  if (dlErr || !blob) {
    return fail(`Could not read the uploaded file: ${dlErr?.message ?? 'not found'}. Please try again.`)
  }
  const buffer = Buffer.from(await blob.arrayBuffer())
  const maxBytes = Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024
  if (buffer.length === 0) {
    await admin.storage.from('documents').remove([path])
    return fail('The uploaded file arrived empty — please try again.')
  }
  if (buffer.length > maxBytes) {
    await admin.storage.from('documents').remove([path])
    return fail(`File is too large (max ${Math.round(maxBytes / 1024 / 1024)} MB).`)
  }
  return ingestChapterPdfBuffer(admin, profile.id, { subjectId, chapterChoice, filename, buffer, path })
}

/**
 * Shared pipeline: bytes are already in storage at opts.path. Validates,
 * parses, creates/matches the chapter, records the document + pages, drafts
 * topics and returns the user-facing result.
 */
async function ingestChapterPdfBuffer(
  admin: ReturnType<typeof createAdminClient>,
  profileId: string,
  opts: { subjectId: string; chapterChoice: string; filename: string; buffer: Buffer; path: string }
): Promise<ActionState> {
  const { subjectId, chapterChoice, filename, buffer, path } = opts

  const { data: subject } = await admin
    .from('subjects')
    .select('id, name, status')
    .eq('id', subjectId)
    .maybeSingle()
  if (!subject) {
    await admin.storage.from('documents').remove([path])
    return fail('Subject not found.')
  }

  // Existing chapter is optional. Empty or "new" = create it from the PDF.
  let chapter: ChapterRow | null = null
  if (chapterChoice && chapterChoice !== 'new') {
    const { data } = await admin
      .from('chapters')
      .select('id, number, title, subject_id')
      .eq('id', chapterChoice)
      .maybeSingle()
    if (!data) {
      await admin.storage.from('documents').remove([path])
      return fail('Chapter not found.')
    }
    if (data.subject_id !== subjectId) {
      await admin.storage.from('documents').remove([path])
      return fail('That chapter belongs to a different subject — pick a matching subject or use auto-create.')
    }
    chapter = data as ChapterRow
  }

  if (!pdfMagicOk(buffer)) {
    await admin.storage.from('documents').remove([path])
    return fail('This file does not look like a valid PDF.')
  }
  if (!(await documentQuotaOk(admin))) {
    await admin.storage.from('documents').remove([path])
    return fail('Document storage quota reached — archive or delete old documents first.')
  }

  const fromFilename = chapterMetaFromFilename(filename)

  let result: { pages: string[]; numpages: number }
  try {
    result = await extractPdfPages(buffer)
  } catch (err) {
    console.error('chapter_pdf_parse_failed', (err as Error).message)
    // Keep the file (still reviewable in Books & documents) but mark it
    // uploaded. In auto-create mode the chapter still gets created from the
    // filename so the document is not orphaned without a chapter.
    if (!chapter) chapter = await resolveOrCreateChapter(admin, subjectId, fromFilename.number, fromFilename.title)
    await admin.from('documents').insert({
      owner_scope: 'master',
      subject_id: subjectId,
      chapter_id: chapter.id,
      kind: 'textbook',
      title: `${chapter.number}. ${chapter.title} — chapter PDF`,
      storage_path: path,
      uploaded_by: profileId,
      status: 'uploaded'
    })
    return fail('Stored the PDF, but text extraction failed (encrypted or scanned PDF?). You can review it under Books & documents.')
  }

  const pageCount = result.numpages || result.pages.length
  if (pageCount === 0) return fail('No pages could be read from this PDF.')
  // Real text content (whitespace excluded) — gates the AI pass and drives
  // the "scanned PDF" warning in the result message.
  const textChars = result.pages.reduce((sum, p) => sum + p.replace(/\s/g, '').length, 0)
  const blankPages = result.pages.filter((p) => p.trim().length === 0).length

  // Auto-create (or match) the chapter from the PDF text / filename.
  let chapterNote = ''
  if (!chapter) {
    const meta = detectChapterMeta(result.pages, filename)
    const { data: siblings } = await admin
      .from('chapters')
      .select('id, number, title, subject_id')
      .eq('subject_id', subjectId)
      .order('number')
    const list = (siblings ?? []) as ChapterRow[]
    const match = meta.number != null ? list.find((c) => c.number === meta.number) : undefined
    if (match) {
      chapter = match
      chapterNote = `Matched to existing Chapter ${chapter.number} “${chapter.title}”. `
    } else {
      chapter = await resolveOrCreateChapter(admin, subjectId, meta.number, meta.title)
      chapterNote = `Created Chapter ${chapter.number} “${chapter.title}” automatically. `
    }
  }

  const { data: doc, error: docErr } = await admin
    .from('documents')
    .insert({
      owner_scope: 'master',
      subject_id: subjectId,
      chapter_id: chapter.id,
      kind: 'textbook',
      title: `${chapter.number}. ${chapter.title} — chapter PDF`,
      storage_path: path,
      page_count: pageCount,
      uploaded_by: profileId,
      status: 'extracted'
    })
    .select('id')
    .single()
  if (docErr || !doc) return fail('Could not record the document.')

  // Same document-intelligence pass as the master upload flow (best-effort).
  // Capped at 25 s here so the upload button never hangs on a slow model —
  // the heuristic result is used when the AI call fails or times out.
  try {
    const intel = await extractDocumentIntelligence({
      pages: result.pages,
      kind: 'textbook',
      knownChapterTitle: `${chapter.number}. ${chapter.title}`,
      timeoutMs: 25_000
    })
    await admin.from('documents').update({ ai_meta: intel }).eq('id', doc.id)
  } catch (err) {
    console.error('chapter_doc_intelligence_failed', (err as Error).message)
  }

  const pageRows = result.pages.map((content, i) => ({
    document_id: doc.id,
    page_number: i + 1,
    content: content.replace(/\u0000/g, '').trim(),
    status: content.trim().length === 0 ? 'needs_ocr' : 'pending'
  }))
  if (pageRows.length > 0) await admin.from('document_pages').insert(pageRows)

  await admin.from('chapters').update({ page_count: pageCount }).eq('id', chapter.id)

  // Auto-fill topics from detected section headings (never duplicates).
  const { data: existingTopics } = await admin
    .from('topics')
    .select('title')
    .eq('chapter_id', chapter.id)
  const existingTitles = new Set((existingTopics ?? []).map((t) => String(t.title).toLowerCase()))
  const detected = topicTitlesFromPages(result.pages)
  const newTitles = detected.filter((t) => !existingTitles.has(t.toLowerCase()))
  if (newTitles.length > 0) {
    await admin.from('topics').insert(newTitles.map((title) => ({ chapter_id: chapter.id, title })))
  }

  await audit({
    actorId: profileId,
    action: 'curriculum.chapters.pdf_uploaded',
    entity: 'chapters',
    entityId: chapter.id,
    details: {
      pages: pageCount,
      topics_created: newTitles.length,
      document_id: doc.id,
      chapter_created: chapterNote.startsWith('Created'),
      text_chars: textChars
    }
  })
  revalidatePath('/master/curriculum/chapters')
  revalidatePath('/master/curriculum/topics')
  revalidatePath('/master/documents')
  const head =
    `Chapter ${chapter.number} “${chapter.title}” (${subject.name}): stored ${pageCount} pages. ` +
    chapterNote
  if (textChars < 200) {
    return {
      success:
        head +
        `This PDF has no readable text layer (${blankPages} of ${pageCount} pages were empty — likely scanned images), so the chapter title came from the filename and no topics could be extracted. ` +
        'Add topics manually in the Topics tab (or rename the chapter via Edit), or upload an OCR\u2019d / text-based PDF to auto-fill them.'
    }
  }
  return {
    success:
      head +
      (newTitles.length > 0
        ? `Created ${newTitles.length} draft topic${newTitles.length === 1 ? '' : 's'} from the chapter's headings — review them in Topics. `
        : 'The PDF has text but no section headings were detected, so no topics were auto-created — add topics manually. ') +
      'Approve & index the PDF under Books & documents so the tutor can cite it.'
  }
}

// ---------------------------------------------------------------------------
// Platform settings (master administrator): independent / open-access section.
// ---------------------------------------------------------------------------

export async function setOpenAccess(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole('master_admin')
  const enabled = str(formData, 'enabled') === '1'
  const admin = createAdminClient()
  const { data: settings } = await admin.from('platform_settings').select('id, open_access_enabled').eq('id', 1).maybeSingle()
  if (!settings) return fail('Platform settings are missing — run the migration.')
  if (settings.open_access_enabled === enabled) {
    return fail(enabled ? 'Open access is already on.' : 'Open access is already off.')
  }
  const { error } = await admin
    .from('platform_settings')
    .update({ open_access_enabled: enabled, updated_at: new Date().toISOString() })
    .eq('id', 1)
  if (error) return fail('Could not update the platform setting.')
  await audit({
    action: 'platform.open_access',
    entity: 'platform_settings',
    entityId: '1',
    details: { enabled }
  })
  revalidatePath('/master')
  revalidatePath('/signup')
  return { success: enabled ? 'Open access enabled — independent learners can sign up.' : 'Open access disabled — new independent signups are blocked (existing accounts keep working).' }
}
