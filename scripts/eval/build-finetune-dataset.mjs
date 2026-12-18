#!/usr/bin/env node
/**
 * Build a fine-tuning DATASET (JSONL) from teacher-reviewed tutor answers.
 *
 * HARD RULES (docs/rag-quality.md → fine-tuning policy):
 *   1. ONLY approved or teacher-corrected answers are included
 *      (teacher_reviews verdict IN ('approved','corrected')). For 'corrected',
 *      the teacher's correction text is the assistant target — the model's
 *      original answer is NEVER used as a target. Unreviewed answers are never
 *      included. This script does NOT start a training run.
 *   2. Student-identifying information is scrubbed (emails, phone numbers,
 *      URLs, long digit runs). A scrub report is written to the manifest.
 *   3. Board / class / subject / academic-year labels are preserved as
 *      metadata on every row so style can be conditioned per curriculum.
 *   4. A deterministic holdout split (~10%) is kept OUT of train and reserved
 *      for evaluation. Never train on the holdout.
 *   5. PURPOSE: response STYLE and FORMAT only. Curriculum facts stay in the
 *      approved retrieval corpus (documents, PYQs, teacher corrections) — a
 *      fine-tuned model must still answer through retrieval, not from weights.
 *
 * DATA GATE: refuses to build unless there are at least MIN_REVIEWED (=50)
 * reviewed answers, unless --allow-small is passed (for inspecting the format).
 * A compatible training environment (local, offline) must be set up separately;
 * nothing in this repository trains anything.
 *
 * Usage (on a machine with Supabase access):
 *   node --env-file=.env.local scripts/eval/build-finetune-dataset.mjs
 *        [--min-reviewed 50] [--allow-small] [--out eval/finetune]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { requireEnv, hashSplit, flag, hasFlag } from './lib.mjs'

const MIN_REVIEWED = Number(flag('min-reviewed', 50))
const allowSmall = hasFlag('allow-small')
const outDir = flag('out', 'eval/finetune')

const admin = requireEnv()

// Reviewed answers come from two anchors: a chat message (message_id) or an
// answer-store entry (answer_key). Joins are resolved with simple sequential
// reads (no nested FK embeds) to keep this robust against constraint names.
const { data: reviews, error } = await admin
  .from('teacher_reviews')
  .select('id, verdict, label, correction, note, created_at, answer_key, message_id, subject_id')
  .in('verdict', ['approved', 'corrected'])
  .order('created_at')
if (error) {
  console.error(`Could not read teacher_reviews: ${error.message}`)
  process.exit(1)
}

// Curriculum labels per subject (board → class → subject are hierarchical).
const subjectLabels = new Map()
{
  const { data: subjects } = await admin
    .from('subjects')
    .select('id, name, classes(grade, boards(name))')
    .limit(2000)
  for (const s of subjects ?? []) {
    subjectLabels.set(s.id, {
      subject: s.name,
      class_grade: s.classes?.grade ?? null,
      board: s.classes?.boards?.name ?? null
    })
  }
}

const rows = []
const scrubReport = { emails: 0, phones: 0, urls: 0, digit_runs: 0, rows_changed: 0 }

function scrub(text) {
  let s = String(text ?? '')
  s = s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, () => { scrubReport.emails++; return '[email removed]' })
  s = s.replace(/(\+?91[\s-]?)?\b[6-9]\d{9}\b/g, () => { scrubReport.phones++; return '[phone removed]' })
  s = s.replace(/https?:\/\/\S+/g, () => { scrubReport.urls++; return '[link removed]' })
  s = s.replace(/\b\d{8,}\b/g, (m) => { scrubReport.digit_runs++; return '[number removed]' })
  return s
}

function track(fn) {
  const before = `${scrubReport.emails}/${scrubReport.phones}/${scrubReport.urls}/${scrubReport.digit_runs}`
  const out = fn()
  if (`${scrubReport.emails}/${scrubReport.phones}/${scrubReport.urls}/${scrubReport.digit_runs}` !== before) scrubReport.rows_changed++
  return out
}

for (const r of reviews ?? []) {
  const labels = subjectLabels.get(r.subject_id) ?? { subject: null, class_grade: null, board: null }

  let questionText = null
  let assistantText = null

  // Resolve the reviewed chat message (if any) with a direct read.
  let reviewedMessage = null
  if (r.message_id) {
    const { data: msg } = await admin
      .from('messages')
      .select('id, content, role, created_at, chat_id')
      .eq('id', r.message_id)
      .maybeSingle()
    reviewedMessage = msg ?? null
  }

  const questionBefore = async (msg) => {
    if (!msg?.chat_id) return null
    const { data: q } = await admin
      .from('messages')
      .select('content')
      .eq('chat_id', msg.chat_id)
      .eq('role', 'user')
      .lt('created_at', msg.created_at)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    return q?.content ?? null
  }

  if (r.verdict === 'corrected' && r.correction?.trim()) {
    // The teacher's correction is the authoritative target.
    assistantText = r.correction
    questionText = await questionBefore(reviewedMessage)
    if (!questionText && r.answer_key) {
      const { data: stored } = await admin.from('answer_store').select('question_text').eq('question_key', r.answer_key).maybeSingle()
      questionText = stored?.question_text ?? null
    }
  } else if (r.verdict === 'approved' && reviewedMessage?.content) {
    // Teacher approved this exact answer — it may be used as a target.
    assistantText = reviewedMessage.content
    questionText = await questionBefore(reviewedMessage)
  } else if (r.verdict === 'approved' && r.answer_key) {
    const { data: stored } = await admin
      .from('answer_store')
      .select('question_text, summary, approaches, citations')
      .eq('question_key', r.answer_key)
      .maybeSingle()
    if (stored) {
      questionText = stored.question_text
      assistantText = [stored.summary, ...(stored.approaches ?? []).map((a) => `Approach — ${a.label} (${a.kind}): ${(a.steps ?? []).join(' ')} Answer: ${a.answer}`)].join('\n')
    }
  }

  if (!questionText?.trim() || !assistantText?.trim()) continue
  const q = track(() => scrub(questionText))
  const a = track(() => scrub(assistantText))
  rows.push({
    id: r.id,
    metadata: {
      review_id: r.id,
      review_verdict: r.verdict,
      review_label: r.label ?? null,
      board: labels.board,
      class_grade: labels.class_grade,
      subject: labels.subject,
      academic_year_label: 'per school_class (academic_year) — see manifest note',
      reviewed_at: r.created_at
    },
    messages: [
      { role: 'user', content: q },
      { role: 'assistant', content: a }
    ]
  })
}

if (rows.length < MIN_REVIEWED && !allowSmall) {
  console.error(
    `REFUSING TO BUILD: only ${rows.length} usable reviewed answers (need ≥ ${MIN_REVIEWED}).\n` +
    `Fine-tuning on less data risks memorising noise instead of style. Collect more\n` +
    `teacher reviews first, or pass --allow-small to inspect the format only.`
  )
  process.exit(1)
}

const train = []
const val = []
for (const row of rows) (hashSplit(row.id) === 'val' ? val : train).push(row)

mkdirSync(dirname(`${outDir}/train.jsonl`), { recursive: true })
writeFileSync(`${outDir}/train.jsonl`, train.map((r) => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(`${outDir}/val.jsonl`, val.map((r) => JSON.stringify(r)).join('\n') + '\n')

const manifest = {
  built_at: new Date().toISOString(),
  total_reviewed_answers: rows.length,
  train: train.length,
  val_holdout: val.length,
  by_verdict: {
    approved: rows.filter((r) => r.metadata.review_verdict === 'approved').length,
    corrected: rows.filter((r) => r.metadata.review_verdict === 'corrected').length
  },
  distribution_board_class: groupBy(rows, (r) => `${r.metadata.board ?? '?'} · class ${r.metadata.class_grade ?? '?'} · ${r.metadata.subject ?? '?'}`),
  pii_scrub: scrubReport,
  purpose: 'response style and format ONLY — curriculum facts stay in the approved retrieval corpus',
  holdout_rule: 'sha256(id) % 10 === 0 → val; never train on val',
  note:
    'academic_year lives on school_classes (per school+class+section); chats carry school_class_id, so per-row AY can be joined by the training environment if needed. This manifest lists board/class/subject which are the stable curriculum labels.'
}
writeFileSync(`${outDir}/manifest.json`, JSON.stringify(manifest, null, 2))
console.log(`Wrote ${outDir}/train.jsonl (${train.length}) and ${outDir}/val.jsonl (${val.length})`)
console.log(JSON.stringify(manifest, null, 2))

function groupBy(rows, key) {
  const out = {}
  for (const r of rows) {
    const k = key(r)
    out[k] = (out[k] ?? 0) + 1
  }
  return out
}
