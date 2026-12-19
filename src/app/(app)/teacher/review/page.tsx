import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getTeacherAssignments } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { resolveFlag, resolveQuestionFlag, reviewAiAnswer } from '@/actions/teacher-actions'
import { formatDateTime, truncate } from '@/lib/utils'

export const metadata = { title: 'Review' }

const LABEL_TEXT: Record<string, string> = {
  board_aligned: 'Board-aligned',
  competitive: 'Competitive-exam focused',
  supplementary: 'Supplementary / outside the board'
}

function ReviewForm({ target }: { target: { messageId?: string; answerKey?: string } }) {
  return (
    <ActionForm action={reviewAiAnswer} submitLabel="Save review">
      {target.messageId ? <input type="hidden" name="message_id" value={target.messageId} /> : null}
      {target.answerKey ? <input type="hidden" name="answer_key" value={target.answerKey} /> : null}
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`verdict_${target.messageId ?? target.answerKey}`}>
            Is the answer correct?
          </label>
          <select id={`verdict_${target.messageId ?? target.answerKey}`} name="verdict" className="input" required>
            <option value="">Choose…</option>
            <option value="approved">Correct as-is — approve it</option>
            <option value="corrected">Right idea — needs a correction</option>
            <option value="rejected">Wrong / misleading</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`label_${target.messageId ?? target.answerKey}`}>
            Label (for approved methods)
          </label>
          <select id={`label_${target.messageId ?? target.answerKey}`} name="label" className="input">
            <option value="">No label</option>
            <option value="board_aligned">Board-aligned (matches the syllabus)</option>
            <option value="competitive">Competitive-exam focused</option>
            <option value="supplementary">Supplementary / outside the board</option>
          </select>
        </div>
      </div>
      <div className="mt-2">
        <label className="label" htmlFor={`corr_${target.messageId ?? target.answerKey}`}>
          Correction (required when the answer needs fixing)
        </label>
        <textarea
          id={`corr_${target.messageId ?? target.answerKey}`}
          name="correction"
          rows={2}
          maxLength={1000}
          className="input"
          placeholder="What should it say instead?"
        />
      </div>
      <div className="mt-2">
        <label className="label" htmlFor={`note_${target.messageId ?? target.answerKey}`}>
          Private note (kept in the review record)
        </label>
        <input
          id={`note_${target.messageId ?? target.answerKey}`}
          name="note"
          maxLength={300}
          className="input"
          placeholder="e.g. verified against textbook p.12"
        />
      </div>
    </ActionForm>
  )
}

function ReviewBadge({ review }: { review: { verdict: string; label: string | null } }) {
  const tone = review.verdict === 'approved' ? 'green' : review.verdict === 'corrected' ? 'amber' : 'rose'
  const text =
    review.verdict === 'approved'
      ? `Approved${review.label ? ` · ${LABEL_TEXT[review.label]}` : ''}`
      : review.verdict === 'corrected'
        ? 'Corrected by teacher'
        : 'Marked wrong'
  return <Badge tone={tone}>{text}</Badge>
}

const STATUS_META: Record<string, { label: string; tone: 'slate' | 'amber' | 'green' | 'rose' | 'indigo' }> = {
  draft: { label: 'Draft (prepared answer)', tone: 'slate' },
  awaiting: { label: 'Awaiting review', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  corrected: { label: 'Corrected', tone: 'amber' },
  rejected: { label: 'Rejected', tone: 'rose' }
}

function statusOf(hasReview: boolean, verdict: string | null | undefined, prepared: boolean, verifiedDraft: boolean): string {
  if (hasReview && verdict) return verdict
  if (prepared && !verifiedDraft) return 'draft'
  return 'awaiting'
}

function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? STATUS_META.awaiting
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'awaiting', label: 'Awaiting review' },
  { key: 'approved', label: 'Approved' },
  { key: 'corrected', label: 'Corrected' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'draft', label: 'Drafts' }
] as const

const LABEL_FILTERS = [
  { key: '', label: 'Any method type' },
  { key: 'board_aligned', label: 'Board-aligned' },
  { key: 'competitive', label: 'Competitive-exam' },
  { key: 'supplementary', label: 'Supplementary' }
] as const

export default async function ReviewPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string; subject?: string; class?: string; label?: string }>
}) {
  const params = await searchParams
  const profile = await requireRole('teacher')
  const assignments = await getTeacherAssignments(profile)

  if (assignments.length === 0) {
    return (
      <>
        <PageHeader title="Review" />
        <EmptyState title="No class assignments yet" />
      </>
    )
  }

  const admin = createAdminClient()
  const pairs = new Set(assignments.map((a) => `${a.schoolClassId}:${a.subjectId}`))
  const subjectIds = [...new Set(assignments.map((a) => a.subjectId))]

  const [{ data: flagged }, { data: recent }, { data: storeRows }, { data: questionFlags }] = await Promise.all([
    admin
      .from('messages')
      .select(
        `id, content, flag_note, created_at, chat_id,
       chats!inner(student_id, school_class_id, subject_id, title, profiles(full_name, roll_number))`
      )
      .eq('flag_status', 'flagged')
      .order('created_at', { ascending: false })
      .limit(100),
    admin
      .from('messages')
      .select(
        `id, content, created_at, flag_status, chat_id,
       chats!inner(school_class_id, subject_id, title, profiles(full_name))`
      )
      .eq('role', 'assistant')
      .order('created_at', { ascending: false })
      .limit(60),
    admin
      .from('answer_store')
      .select('question_key, question_text, summary, status, subject_id, updated_at')
      .in('subject_id', subjectIds)
      .order('updated_at', { ascending: false })
      .limit(30),
    admin
      .from('question_flags')
      .select('id, question_text, note, status, created_at, review_note, source_type, subject_id, profiles(full_name, roll_number)')
      .in('school_id', [...new Set(assignments.map((a) => a.schoolId))])
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(50)
  ])

  const myFlagged = (flagged ?? []).filter((m) => {
    const chat = m.chats as unknown as { school_class_id: string; subject_id: string } | null
    return chat && pairs.has(`${chat.school_class_id}:${chat.subject_id}`)
  })
  const myRecentAll = (recent ?? []).filter((m) => {
    const chat = m.chats as unknown as { school_class_id: string; subject_id: string; title: string; profiles: { full_name: string } | null } | null
    return chat && pairs.has(`${chat.school_class_id}:${chat.subject_id}`)
  })
  const messageIds = myRecentAll.map((m) => m.id)
  const [{ data: messageReviews }, { data: keyReviews }] = await Promise.all([
    messageIds.length
      ? admin.from('teacher_reviews').select('message_id, verdict, label, correction').in('message_id', messageIds).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as never[] }),
    storeRows?.length
      ? admin.from('teacher_reviews').select('answer_key, verdict, label').in('answer_key', storeRows.map((s) => s.question_key)).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as never[] })
  ])

  // latest review per target
  const reviewByMessage = new Map<string, { verdict: string; label: string | null }>()
  for (const r of messageReviews ?? []) {
    if (r.message_id && !reviewByMessage.has(r.message_id)) reviewByMessage.set(r.message_id, { verdict: r.verdict, label: r.label })
  }
  const reviewByKey = new Map<string, { verdict: string; label: string | null }>()
  for (const r of keyReviews ?? []) {
    if (r.answer_key && !reviewByKey.has(r.answer_key)) reviewByKey.set(r.answer_key, { verdict: r.verdict, label: r.label })
  }
  const subjectName = (id: string) => assignments.find((a) => a.subjectId === id)?.subjectName ?? 'subject'

  // ---- Filters (status / subject / class / method type) via query params ----
  const statusFilter = STATUS_META[params.status ?? ''] ? params.status! : 'all'
  const subjectFilter = assignments.some((a) => a.subjectId === params.subject) ? params.subject! : null
  const classFilter = assignments.some((a) => a.id === params.class) ? params.class! : null
  const labelFilter = LABEL_FILTERS.some((l) => l.key && l.key === params.label) ? params.label! : null

  const matches = (st: string, label: string | null, subjectId: string | null, classIdOf?: string | null) =>
    (statusFilter === 'all' || statusFilter === st) &&
    (!labelFilter || label === labelFilter) &&
    (!subjectFilter || subjectId === subjectFilter) &&
    (!classFilter || (classIdOf ? classIdOf === classFilter : true))

  const myRecent = myRecentAll.filter((m) => {
    const chat = m.chats as unknown as { school_class_id: string; subject_id: string } | null
    if (!chat) return false
    const review = reviewByMessage.get(m.id)
    const st = statusOf(Boolean(review), review?.verdict, false, false)
    return matches(st, review?.label ?? null, chat.subject_id, chat.school_class_id)
  })
  const storeFiltered = (storeRows ?? []).filter((s) => {
    const review = reviewByKey.get(s.question_key)
    const st = statusOf(Boolean(review), review?.verdict, true, s.status === 'verified')
    return matches(st, review?.label ?? null, s.subject_id)
  })


  return (
    <>
      <PageHeader
        title="Review"
        subtitle="Resolve student flags, verify AI answers and methods, and label the approved ones. Only answers you approve get shown to students as reviewed — nothing is ever labelled board-aligned without your sign-off."
      />

      {/* ---- Filters ---- */}
      <div className="mb-4 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter by review status">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Status</span>
          {FILTERS.map((f) => {
            const q = new URLSearchParams()
            if (f.key !== 'all') q.set('status', f.key)
            if (subjectFilter) q.set('subject', subjectFilter)
            if (classFilter) q.set('class', classFilter)
            if (labelFilter) q.set('label', labelFilter)
            return (
              <Link
                key={f.key}
                href={`/teacher/review${q.toString() ? `?${q.toString()}` : ''}`}
                className={
                  statusFilter === f.key || (statusFilter === 'all' && f.key === 'all')
                    ? 'pill-active'
                    : 'pill-idle'
                }
              >
                {f.label}
              </Link>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter by class and subject">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Class</span>
          <Link
            href={`/teacher/review${params.status ? `?status=${params.status}` : ''}`}
            className={!classFilter ? 'pill-active' : 'pill-idle'}
          >
            All
          </Link>
          {assignments.map((a) => {
            const q = new URLSearchParams()
            if (statusFilter !== 'all') q.set('status', statusFilter)
            q.set('class', a.id)
            if (labelFilter) q.set('label', labelFilter)
            return (
              <Link
                key={a.id}
                href={`/teacher/review?${q.toString()}`}
                className={classFilter === a.id ? 'pill-active' : 'pill-idle'}
              >
                Cl {a.grade}{a.className ? ` ${a.className}` : ''} {a.section} · {a.subjectName}
              </Link>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter by method type">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Method</span>
          {LABEL_FILTERS.map((f) => {
            const q = new URLSearchParams()
            if (statusFilter !== 'all') q.set('status', statusFilter)
            if (subjectFilter) q.set('subject', subjectFilter)
            if (classFilter) q.set('class', classFilter)
            if (f.key) q.set('label', f.key)
            return (
              <Link
                key={f.key || 'any'}
                href={`/teacher/review${q.toString() ? `?${q.toString()}` : ''}`}
                className={(labelFilter ?? '') === f.key ? 'pill-active' : 'pill-idle'}
              >
                {f.label}
              </Link>
            )
          })}
        </div>
        <p className="text-xs text-slate-400">
          States: <strong>Draft</strong> = prepared reusable answer not yet reviewed · <strong>Awaiting review</strong> = new AI answer
          no teacher has signed off · <strong>Approved / Corrected / Rejected</strong> = reviewed by you. Method labels show only
          after you approve them.
        </p>
      </div>

      {/* ---- Student-flagged QUESTIONS (practice/paper quality triage) ---- */}
      <Card className="mb-6">
        <CardTitle right={<Badge tone={questionFlags?.length ? 'amber' : 'slate'}>{questionFlags?.length ?? 0} open</Badge>}>
          Question flags (practice &amp; papers)
        </CardTitle>
        {(questionFlags ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">No questions are flagged right now. Students flag practice questions, PYQs and paper questions that look wrong or unclear.</p>
        ) : (
          <div className="space-y-3">
            {(questionFlags ?? []).map((f) => {
              const student = f.profiles as unknown as { full_name: string; roll_number: string | null } | null
              return (
                <div key={f.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-bold text-stone-800">{student?.full_name ?? 'Student'}</span>
                    {student?.roll_number ? <span>({student.roll_number})</span> : null}
                    <Badge tone="slate">{f.source_type === 'pyq' ? 'Board question' : f.source_type === 'teacher_question' ? 'Teacher question' : f.source_type === 'paper_question' ? 'Paper question' : 'Quiz question'}</Badge>
                    <span>· flagged {formatDateTime(f.created_at)}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-sm text-stone-800">{f.question_text}</p>
                  {f.note ? <p className="mt-1 text-xs text-slate-600">Student note: {f.note}</p> : null}
                  <div className="mt-2">
                    <ActionForm action={resolveQuestionFlag} submitLabel="Mark handled" variant="secondary" quiet compact>
                      <input type="hidden" name="flag_id" value={f.id} />
                      <input name="review_note" maxLength={300} className="input mt-1 text-sm" placeholder="What you fixed / decided (kept in the record)" />
                    </ActionForm>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {/* ---- Student-flagged answers ---- */}
      <Card>
        <CardTitle right={<Badge tone={myFlagged.length ? 'amber' : 'slate'}>{myFlagged.length} open</Badge>}>
          Student-flagged answers
        </CardTitle>
        {myFlagged.length === 0 ? (
          <EmptyState title="Nothing flagged right now 🎉" hint="When a student flags a tutor answer, it appears here." />
        ) : (
          <div className="space-y-4">
            {myFlagged.map((m) => {
              const chat = m.chats as unknown as {
                student_id: string
                title: string
                profiles: { full_name: string; roll_number: string | null } | null
              } | null
              return (
                <div key={m.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                  <p className="text-sm font-bold text-stone-800">
                    {chat?.profiles?.full_name ?? 'Student'} {chat?.profiles?.roll_number ? `(${chat.profiles.roll_number})` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    Chat: {truncate(chat?.title ?? '', 60)} · flagged {formatDateTime(m.created_at)}
                  </p>
                  {m.flag_note ? <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">Student said: {m.flag_note}</p> : null}
                  <div className="mt-2 rounded-lg bg-white p-3 text-sm text-slate-700">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Flagged tutor answer</p>
                    <p className="whitespace-pre-line">{truncate(m.content, 1200)}</p>
                  </div>
                  <div className="mt-3 max-w-xl">
                    <ActionForm action={resolveFlag} submitLabel="Mark reviewed & resolve">
                      <input type="hidden" name="message_id" value={m.id} />
                      <label className="label" htmlFor={`rn_${m.id}`}>
                        Your review note (kept with the answer)
                      </label>
                      <textarea
                        id={`rn_${m.id}`}
                        name="review_note"
                        rows={2}
                        maxLength={500}
                        className="input"
                        placeholder="e.g. Verified with textbook — answer was correct; clarified in class."
                      />
                    </ActionForm>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {/* ---- Recent AI answers to verify + label ---- */}
      <Card className="mt-4">
        <CardTitle right={<Badge tone="slate">{myRecent.length} recent</Badge>}>
          Verify & label AI answers
        </CardTitle>
        <p className="mb-3 text-xs text-slate-500">
          Review the latest tutor answers for your classes. Approve the correct ones with a label students will see
          (board-aligned / competitive-exam / supplementary), or record a correction — the tutor treats your correction
          as verified guidance and your record stays traceable in the audit log.
        </p>
        {myRecent.length === 0 ? (
          <EmptyState title="No AI answers yet" hint="Answers appear once students use the tutor in your classes." />
        ) : (
          <div className="space-y-4">
            {myRecent.slice(0, 15).map((m) => {
              const chat = m.chats as unknown as {
                title: string
                profiles: { full_name: string } | null
              } | null
              const review = reviewByMessage.get(m.id)
              const st = statusOf(Boolean(review), review?.verdict, false, false)
              return (
                <div key={m.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-stone-800">{chat?.profiles?.full_name ?? 'Student'}</p>
                    <span className="text-xs text-slate-500">· {truncate(chat?.title ?? '', 50)}</span>
                    <span className="text-xs text-slate-400">{formatDateTime(m.created_at)}</span>
                    <StatusBadge status={st} />
                    {review ? <ReviewBadge review={review} /> : null}
                  </div>
                  <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    <p className="whitespace-pre-line">{truncate(m.content, 900)}</p>
                  </div>
                  {!review ? (
                    <div className="mt-3 max-w-xl">
                      <ReviewForm target={{ messageId: m.id }} />
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {/* ---- Answer store (reusable answers) ---- */}
      {(storeRows ?? []).length > 0 ? (
        <Card className="mt-4">
          <CardTitle right={<Badge tone="slate">{storeFiltered.length} shown</Badge>}>Reusable prepared answers (answer store)</CardTitle>
          <p className="mb-3 text-xs text-slate-500">
            Pre-built answers served instantly to students — different from the fresh AI answers above. Review them the
            same way; only your approval puts a method label on them.
          </p>
          <div className="space-y-3">
            {storeFiltered.map((s) => {
              const review = reviewByKey.get(s.question_key)
              const st = statusOf(Boolean(review), review?.verdict, true, s.status === 'verified')
              return (
                <div key={s.question_key} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-stone-800">{truncate(s.question_text, 110)}</p>
                    <Badge tone="slate">{subjectName(s.subject_id)}</Badge>
                    <StatusBadge status={st} />
                    {review ? <ReviewBadge review={review} /> : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{truncate(s.summary ?? '', 160)}</p>
                  {!review ? (
                    <div className="mt-2 max-w-xl">
                      <ReviewForm target={{ answerKey: s.question_key }} />
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </Card>
      ) : null}
    </>
  )
}
