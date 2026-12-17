import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { getSubjectChapters, getTopicOverrideMap, requireTeacherAssignment } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { attentionTopics, computeTopicProgress } from '@/lib/progress'
import { BackLink, Card, CardTitle, EmptyState, MasteryBadge, PageHeader, ProgressBar, StatCard, Th, Td } from '@/components/ui'
import { AddStudentForm, RemoveStudentButton } from '@/components/roster-forms'
import { teacherAddStudent, teacherRemoveStudent, setTopicDeadline } from '@/actions/teacher-actions'
import { ActionForm } from '@/components/action-form'
import { formatDateTime, truncate } from '@/lib/utils'

export const metadata = { title: 'Class dashboard' }

export default async function ClassDashboard({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params
  const profile = await requireRole('teacher')
  const assignment = await requireTeacherAssignment(profile, assignmentId)
  if (!assignment) notFound()

  const admin = createAdminClient()
  const [{ data: students }, { data: attempts }, chapters] = await Promise.all([
    admin
      .from('enrollments')
      .select('student_id, profiles(id, full_name, roll_number, email, status)')
      .eq('school_class_id', assignment.schoolClassId)
      .eq('status', 'active'),
    admin
      .from('practice_attempts')
      .select('student_id, topic_id, correct, created_at')
      .eq('subject_id', assignment.subjectId)
      .limit(2000),
    getSubjectChapters(assignment.subjectId)
  ])

  const { data: assignments } = await admin
    .from('assignments')
    .select('id, title, due_at, status, submissions(count)')
    .eq('school_class_id', assignment.schoolClassId)
    .eq('subject_id', assignment.subjectId)
    .eq('created_by', profile.id)
    .order('created_at', { ascending: false })
    .limit(10)

  const { data: flagged } = await admin
    .from('messages')
    .select('id, flag_note, chats!inner(student_id, school_class_id, subject_id)')
    .eq('flag_status', 'flagged')
    .eq('chats.school_class_id', assignment.schoolClassId)
    .eq('chats.subject_id', assignment.subjectId)
    .limit(50)

  const studentRows = (students ?? []).filter(
    (s) => (s.profiles as unknown as { status: string } | null)?.status === 'active'
  )
  const studentIds = new Set(studentRows.map((s) => s.student_id))
  const classAttempts = (attempts ?? []).filter((a) => studentIds.has(a.student_id))
  const classProgress = computeTopicProgress(classAttempts.map((a) => ({ topic_id: a.topic_id, correct: a.correct, created_at: a.created_at })))

  const perStudent = studentRows.map((s) => {
    const mine = classAttempts.filter((a) => a.student_id === s.student_id)
    const p = computeTopicProgress(mine.map((a) => ({ topic_id: a.topic_id, correct: a.correct, created_at: a.created_at })))
    const values = Object.values(p).filter((v) => v.attempts > 0)
    const avg = values.length ? Math.round(values.reduce((sum, v) => sum + (v.pct ?? 0), 0) / values.length) : null
    const topicIdsHere = new Set(chapters.flatMap((c) => c.topics.map((t) => t.id)))
    const masteredHere = masteredByStudent.get(s.student_id)
    const masteredCount = masteredHere ? [...masteredHere].filter((id) => topicIdsHere.has(id)).length : 0
    return {
      id: s.student_id,
      name: (s.profiles as unknown as { full_name: string } | null)?.full_name ?? '—',
      roll: (s.profiles as unknown as { roll_number: string | null } | null)?.roll_number ?? '—',
      email: (s.profiles as unknown as { email: string } | null)?.email ?? '—',
      attempts: mine.length,
      avg,
      masteredCount
    }
  })

  const allTopics = chapters.flatMap((c) => c.topics.map((t) => ({ ...t, chapter: c.title })))
  const overrides = await getTopicOverrideMap(assignment.schoolClassId, assignment.subjectId)
  const attention = attentionTopics(allTopics, classProgress)

  const { data: deadlineRows } = await admin
    .from('topic_deadlines')
    .select('topic_id, due_at')
    .eq('school_class_id', assignment.schoolClassId)
    .eq('subject_id', assignment.subjectId)
  const deadlineMap = new Map((deadlineRows ?? []).map((d) => [d.topic_id, d.due_at]))

  // Topic mastery ladder state for THIS class's students (same rows the
  // student dashboard reads — one source of truth for progress).
  const { data: ladderRows } = studentIds.size
    ? await admin
        .from('topic_progress')
        .select('student_id, topic_id, status, last_score')
        .eq('student_id', [...studentIds])
    : { data: [] as never[] }
  const masteredByStudent = new Map<string, Set<string>>()
  for (const r of ladderRows ?? []) {
    if (r.status !== 'mastered') continue
    const set = masteredByStudent.get(r.student_id) ?? new Set<string>()
    set.add(r.topic_id)
    masteredByStudent.set(r.student_id, set)
  }

  // Estimated chapter completion = latest deadline among a chapter's topics.
  const chapterCompletion = new Map<string, string>()
  for (const c of chapters) {
    const dues = c.topics.map((t) => deadlineMap.get(t.id)).filter((d): d is string => Boolean(d))
    if (dues.length === c.topics.length && dues.length > 0) {
      chapterCompletion.set(c.id, dues.sort().at(-1)!)
    }
  }
  const toLocalInput = (iso: string | null) => {
    if (!iso) return ''
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  return (
    <>
      <BackLink href="/teacher">All my classes</BackLink>
      <PageHeader
        title={`${assignment.subjectName} · Class ${assignment.grade} ${assignment.className} ${assignment.section}`}
        subtitle="Topic-level practice results and progress over time. Progress comes only from recorded practice and assignment results."
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Students" value={studentRows.length} />
        <StatCard label="Recorded attempts" value={classAttempts.length} hint="practice + assignments" />
        <StatCard label="Flagged answers" value={flagged?.length ?? 0} hint="awaiting your review" />
        <StatCard label="Assignments" value={assignments?.length ?? 0} hint="created by you" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle
            right={
              <Link href="/teacher/review" className="text-sm font-semibold text-rose-600 hover:underline">
                Review flags →
              </Link>
            }
          >
            Students
          </CardTitle>
          <table className="w-full">
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Roll</Th>
                <Th>Attempts</Th>
                <Th>Practice accuracy</Th>
                <Th>Topics mastered</Th>
                <Th>Manage</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {perStudent.map((s) => (
                <tr key={s.id}>
                  <Td className="font-medium">{s.name}</Td>
                  <Td>{s.roll}</Td>
                  <Td>{s.attempts}</Td>
                  <Td>
                    <div className="w-28">
                      <ProgressBar pct={s.avg} />
                    </div>
                  </Td>
                  <Td>
                    <span className="font-semibold text-emerald-700">{s.masteredCount}</span>
                    <span className="text-xs text-slate-400"> / {allTopics.length}</span>
                  </Td>
                  <Td>
                    <RemoveStudentButton
                      action={teacherRemoveStudent}
                      assignmentId={assignment.id}
                      studentId={s.id}
                      studentName={s.name}
                    />
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          {perStudent.length === 0 ? <EmptyState title="No students enrolled yet" /> : null}
          <p className="mt-3 text-xs text-slate-400">
            Practice accuracy = share of recorded answers that were correct. “Topics mastered” is from the mastery
            ladder (easy → medium → hard passed at the school&apos;s mastery bar) — the exact same numbers students see
            on their dashboard. Accuracy without mastery usually means the topic checks have not all been passed yet.
          </p>
        </Card>

        <Card>
          <CardTitle>Add a student to this class</CardTitle>
          <p className="mb-3 text-xs text-slate-500">
            Creates the student account immediately and gives you a one-time password to share in person. If the email
            already belongs to a student of your school, they are simply enrolled into this class.
          </p>
          <AddStudentForm action={teacherAddStudent} assignmentId={assignment.id} />
        </Card>

        <Card>
          <CardTitle
            right={
              <Link href={`/teacher/topics?a=${assignment.id}`} className="text-sm font-semibold text-rose-600 hover:underline">
                Plan topics →
              </Link>
            }
          >
            Topics to watch
          </CardTitle>
          {attention.length > 0 ? (
            <ul className="space-y-2">
              {attention.map((t) => (
                <li key={t.title} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate text-slate-700">{t.title}</span>
                  <div className="flex w-40 items-center gap-2">
                    <ProgressBar pct={t.pct} />
                    <MasteryBadge pct={t.pct} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">
              Not enough recorded practice yet to highlight topics. Encourage students to use the practice section.
            </p>
          )}
          <p className="mt-3 text-xs text-amber-700">
            ⚠ Estimate based on recorded practice results — not a prediction or guarantee of exam performance.
          </p>
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle>Topic deadlines</CardTitle>
        <p className="mb-3 text-xs text-slate-500">
          Set a completion deadline for each topic — students see upcoming and overdue work on their learning path and
          progress pages. Chapter tests unlock for a student only after every topic is mastered, so deadlines help pace
          the chapter.
        </p>
        {chapterCompletion.size > 0 ? (
          <div className="mb-3 rounded-xl bg-slate-50 p-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Estimated chapter completion</p>
            <ul className="mt-1 space-y-0.5">
              {chapters
                .filter((c) => chapterCompletion.has(c.id))
                .map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <span className="text-slate-600">
                      Ch {c.number}. {c.title}
                    </span>
                    <span className="font-semibold text-stone-700">≈ {formatDateTime(chapterCompletion.get(c.id)!)}</span>
                  </li>
                ))}
            </ul>
            <p className="mt-1 text-xs text-slate-400">
              Estimated from your topic deadlines — a chapter completes when its last topic deadline passes.
            </p>
          </div>
        ) : null}
        {allTopics.length === 0 ? (
          <EmptyState title="No topics yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px]">
              <thead>
                <tr>
                  <Th>Topic</Th>
                  <Th>Chapter</Th>
                  <Th>Current deadline</Th>
                  <Th>Set / update</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {allTopics.map((t) => (
                  <tr key={t.id}>
                    <Td className="font-medium">{truncate(t.title, 44)}</Td>
                    <Td>{truncate(t.chapter, 24)}</Td>
                    <Td>{deadlineMap.get(t.id) ? formatDateTime(deadlineMap.get(t.id)!) : <span className="text-slate-400">—</span>}</Td>
                    <Td>
                      <ActionForm action={setTopicDeadline} submitLabel="Save" className="flex items-center gap-2">
                        <input type="hidden" name="assignment_id" value={assignment.id} />
                        <input type="hidden" name="topic_id" value={t.id} />
                        <input
                          type="datetime-local"
                          name="due_at"
                          required
                          defaultValue={toLocalInput(deadlineMap.get(t.id) ?? null)}
                          className="input py-1.5 text-sm"
                          aria-label={`Deadline for ${t.title}`}
                        />
                      </ActionForm>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <CardTitle>Topic-level class results</CardTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead>
              <tr>
                <Th>Topic</Th>
                <Th>Chapter</Th>
                <Th>Teacher plan</Th>
                <Th>Attempts</Th>
                <Th>Class mastery</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {allTopics.map((t) => {
                const p = classProgress[t.id]
                const state = overrides.get(t.id)
                return (
                  <tr key={t.id}>
                    <Td className="font-medium">{truncate(t.title, 40)}</Td>
                    <Td>{truncate(t.chapter, 28)}</Td>
                    <Td>
                      {state === 'emphasized' ? <span className="text-xs font-semibold text-amber-700">emphasized</span> : null}
                      {state === 'excluded' ? <span className="text-xs text-rose-600">excluded</span> : null}
                      {!state ? <span className="text-xs text-slate-400">included</span> : null}
                    </Td>
                    <Td>{p?.attempts ?? 0}</Td>
                    <Td>
                      <div className="w-28">
                        <ProgressBar pct={p?.pct ?? null} />
                      </div>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {allTopics.length === 0 ? <EmptyState title="No topics in the master curriculum yet" /> : null}
      </Card>

      <Card className="mt-6">
        <CardTitle
          right={
            <Link href="/teacher/assignments" className="text-sm font-semibold text-rose-600 hover:underline">
              Manage assignments →
            </Link>
          }
        >
          Your assignments for this class
        </CardTitle>
        {assignments?.length ? (
          <ul className="space-y-2">
            {assignments.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                <Link href={`/teacher/assignments/${a.id}`} className="font-medium text-slate-700 hover:text-rose-600">
                  {truncate(a.title, 50)}
                </Link>
                <span className="text-xs text-slate-500">
                  {(a.submissions as unknown as { count: number }[] | null)?.[0]?.count ?? 0} submissions
                  {a.due_at ? ` · due ${formatDateTime(a.due_at)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No assignments created yet.</p>
        )}
      </Card>
    </>
  )
}
