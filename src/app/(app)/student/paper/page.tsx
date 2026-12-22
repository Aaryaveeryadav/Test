import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSubjectChapters, getSchoolSettings } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { PaperBuilderFields } from '@/components/paper-builder-fields'
import { createPaper } from '@/actions/paper-actions'
import { resolveDefaultSubjectId } from '@/lib/subject-scope-server'
import { PAPER_DISCLAIMER } from '@/lib/paper'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { formatDateTime } from '@/lib/utils'

export const metadata = { title: 'Practice paper' }

/**
 * Board-aware practice paper builder. "Board-aware" comes from the student's
 * OWN class section: the paper is assembled from that board's enabled subjects
 * and chapters, using board PYQ marks where the uploaded paper lists them.
 * No board paper-pattern table exists in Sahayak, so NO weightage or section
 * pattern is invented — questions, marks and types come from the sources.
 */
export default async function PaperBuilderPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  if (!ctx || ctx.subjects.length === 0) {
    return (
      <>
        <PageHeader title="Practice paper" />
        <EmptyState title="No subjects enabled yet" hint="Your school admin needs to add subjects to your class section." />
      </>
    )
  }

  const admin = createAdminClient()
  // Site-wide subject scope: honour ?subject= / the TopBar subject cookie
  // instead of always defaulting to the first enabled subject.
  const subjectId = (await resolveDefaultSubjectId(ctx.subjects)) ?? ctx.subjects[0].id
  // Chapters for EVERY enabled subject — the picker swaps the list when the
  // subject changes without a server round-trip.
  const chapterLists = await Promise.all(ctx.subjects.map(async (s) => [s.id, await getSubjectChapters(s.id)] as const))
  const chaptersBySubject: Record<string, { id: string; number: number; title: string; topicCount: number }[]> = {}
  for (const [sid, chapters] of chapterLists) {
    chaptersBySubject[sid] = chapters.map((c) => ({ id: c.id, number: c.number, title: c.title, topicCount: c.topics.length }))
  }
  await getSchoolSettings(ctx.schoolId)

  const { data: papers } = await admin
    .from('practice_papers')
    .select('id, title, subject_id, status, total_marks, max_score, score, duration_minutes, ai_question_count, created_at, completed_at, subjects(name)')
    .eq('student_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(20)
  const subjectNameOf = (id: string) => ctx.subjects.find((s) => s.id === id)?.name ?? ''

  const active = (papers ?? []).filter((p) => p.status === 'active')
  const completed = (papers ?? []).filter((p) => p.status === 'completed')

  return (
    <>
      <PageHeader
        title="Practice paper"
        subtitle={`Build a timed practice paper from your ${ctx.boardName} ${ctx.className} syllabus. Teacher-approved questions come first; AI fill is optional and always labelled.`}
      />

      <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{PAPER_DISCLAIMER}</p>

      <Card className="mb-6">
        <CardTitle>New paper</CardTitle>
        <ActionForm action={createPaper} submitLabel="Build paper">
          <PaperBuilderFields subjects={ctx.subjects.map((s) => ({ id: s.id, name: s.name }))} chaptersBySubject={chaptersBySubject} defaultSubjectId={subjectId} />
        </ActionForm>
      </Card>

      {active.length > 0 ? (
        <Card className="mb-6">
          <CardTitle>Papers waiting to be taken</CardTitle>
          <ul className="space-y-2">
            {active.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 p-3">
                <div className="min-w-0">
                  <p className="font-medium text-stone-800">{p.title}</p>
                  <p className="text-xs text-stone-400">
                    {p.total_marks} marks (suggested) · {p.duration_minutes} min · created {formatDateTime(p.created_at)}
                    {p.ai_question_count > 0 ? ` · includes ${p.ai_question_count} AI-labelled question${p.ai_question_count === 1 ? '' : 's'}` : ''}
                  </p>
                </div>
                <Link href={`/student/paper/${p.id}`} className="btn-primary px-4 py-1.5 text-sm">
                  Take the paper →
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardTitle right={<Badge tone="slate">{completed.length}</Badge>}>Completed papers</CardTitle>
        {completed.length === 0 ? (
          <p className="text-sm text-stone-500">Take your first paper — results are broken down by topic and misses go to your mistake notebook.</p>
        ) : (
          <ul className="space-y-2">
            {completed.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 p-3">
                <div className="min-w-0">
                  <p className="font-medium text-stone-800">{p.title}</p>
                  <p className="text-xs text-stone-400">
                    {subjectNameOf(p.subject_id)} · auto-checked {p.score}/{p.max_score ?? '—'} · {formatDateTime(p.completed_at ?? p.created_at)}
                  </p>
                </div>
                <Link href={`/student/paper/${p.id}`} className="btn-secondary px-3 py-1.5 text-sm">
                  Review →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
