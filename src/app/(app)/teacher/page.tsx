import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getTeacherAssignments } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { Badge, Card, CardTitle, EmptyState, PageHeader, ProgressBar } from '@/components/ui'
import { displayAcademicYear, truncate } from '@/lib/utils'

export const metadata = { title: 'My classes' }

interface StudentNeed {
  name: string
  roll: string
  className: string
  subjectName: string
  accuracy: number | null
  needsReview: number
  assignmentId: string
}

export default async function TeacherHome() {
  const profile = await requireRole('teacher')
  const assignments = await getTeacherAssignments(profile)

  const admin = createAdminClient()
  const perClass = await Promise.all(
    assignments.map(async (a) => {
      const [{ data: enrollments }, { data: attempts }, { data: ladder }] = await Promise.all([
        admin
          .from('enrollments')
          .select('student_id, profiles(full_name, roll_number)')
          .eq('school_class_id', a.schoolClassId)
          .eq('status', 'active'),
        admin
          .from('practice_attempts')
          .select('student_id, topic_id, correct, created_at')
          .eq('subject_id', a.subjectId)
          .limit(1500),
        admin
          .from('topic_progress')
          .select('student_id, topic_id, status, last_score')
          .eq('subject_id', a.subjectId)
          .limit(1500)
      ])

      const students = (enrollments ?? []).filter(
        (e) => (e.profiles as unknown as { full_name: string } | null) != null
      )
      const studentIds = new Set(students.map((s) => s.student_id))
      const classAttempts = (attempts ?? []).filter((x) => studentIds.has(x.student_id))
      const ladderRows = (ladder ?? []).filter((x) => studentIds.has(x.student_id))

      const needsReviewByStudent = new Map<string, number>()
      for (const r of ladderRows) {
        if (r.status !== 'needs_review') continue
        needsReviewByStudent.set(r.student_id, (needsReviewByStudent.get(r.student_id) ?? 0) + 1)
      }

      const topicIds = new Set<string>()
      const { data: chapters } = await admin
        .from('chapters')
        .select('id, title, number, status, topics(id, title, status)')
        .eq('subject_id', a.subjectId)
        .eq('status', 'active')
      const chapterList = (chapters ?? []).filter((c) => c.status === 'active')
      for (const c of chapterList) {
        for (const t of (c.topics ?? []) as { id: string; title: string; status: string }[]) {
          if (t.status === 'active') topicIds.add(t.id)
        }
      }

      // Low-mastery topics: class accuracy below 60% among recorded attempts.
      const perTopic = new Map<string, { correct: number; total: number }>()
      for (const x of classAttempts) {
        if (!x.topic_id) continue
        const cur = perTopic.get(x.topic_id) ?? { correct: 0, total: 0 }
        cur.total += 1
        if (x.correct) cur.correct += 1
        perTopic.set(x.topic_id, cur)
      }
      const lowTopics = [...perTopic.entries()]
        .map(([topicId, v]) => {
          const title = chapterList.flatMap((c) => (c.topics ?? []) as { id: string; title: string }[]).find((t) => t.id === topicId)?.title ?? 'Topic'
          return { topicId, title, pct: Math.round((v.correct / v.total) * 100), total: v.total }
        })
        .filter((t) => t.total >= 3 && t.pct < 60)
        .sort((x, y) => x.pct - y.pct)
        .slice(0, 4)

      const studentsNeedingHelp: StudentNeed[] = students
        .map((s) => {
          const mine = classAttempts.filter((x) => x.student_id === s.student_id)
          const accuracy = mine.length > 0 ? Math.round((mine.filter((x) => x.correct).length / mine.length) * 100) : null
          const p = (s.profiles as unknown as { full_name: string; roll_number: string | null } | null) ?? { full_name: '—', roll_number: null }
          return {
            name: p.full_name,
            roll: p.roll_number ?? '—',
            className: `Cl ${a.grade} ${a.className} ${a.section}`,
            subjectName: a.subjectName,
            accuracy,
            needsReview: needsReviewByStudent.get(s.student_id) ?? 0,
            assignmentId: a.id
          }
        })
        .filter((s) => (s.accuracy !== null && s.accuracy < 55) || s.needsReview > 0)
        .sort((x, y) => (x.accuracy ?? 100) - (y.accuracy ?? 100))
        .slice(0, 4)

      const avg =
        classAttempts.length > 0
          ? Math.round((classAttempts.filter((x) => x.correct).length / classAttempts.length) * 100)
          : null
      const masteredTopics = new Set(ladderRows.filter((r) => r.status === 'mastered').map((r) => r.topic_id))
      const classMastered = [...studentIds].reduce((sum, id) => {
        let count = 0
        for (const t of topicIds) {
          // mastered rows are per (student, topic)
          if (ladderRows.some((r) => r.student_id === id && r.topic_id === t && r.status === 'mastered')) count += 1
        }
        return sum + count
      }, 0)

      return {
        assignment: a,
        students: students.length,
        avg,
        masteredTopics: masteredTopics.size,
        classMastered,
        topicCount: topicIds.size,
        lowTopics,
        studentsNeedingHelp,
        chapterCount: chapterList.length
      }
    })
  )

  const allNeedingHelp = perClass.flatMap((c) => c.studentsNeedingHelp.map((s) => ({ ...s, assignment: c.assignment })))

  return (
    <>
      <PageHeader
        title="My classes"
        subtitle="Everything is scoped to a class + subject. Progress numbers come from recorded quizzes and practice — the same values students see."
      />

      {allNeedingHelp.length > 0 ? (
        <Card className="mb-4 border-amber-200 bg-amber-50/60">
          <CardTitle right={<Badge tone="amber">{allNeedingHelp.length} signals</Badge>}>
            Students who may need help
          </CardTitle>
          <p className="mb-2 text-xs text-slate-500">
            Estimated from recorded results only (low practice accuracy or topics marked “needs review” after a missed
            check). A signal is a prompt to check in — never a verdict about the student.
          </p>
          <ul className="space-y-1">
            {allNeedingHelp.map((s, i) => (
              <li key={`${s.assignment.id}-${i}`} className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm">
                <span className="font-medium text-stone-700">{s.name}</span>
                <span className="text-xs text-slate-400">
                  {s.className} · {s.subjectName} · roll {s.roll}
                </span>
                <span className="ml-auto flex items-center gap-2 text-xs">
                  {s.accuracy !== null ? (
                    <span className={s.accuracy < 55 ? 'font-semibold text-rose-600' : 'text-slate-500'}>
                      accuracy {s.accuracy}%
                    </span>
                  ) : null}
                  {s.needsReview > 0 ? <span className="font-semibold text-amber-700">{s.needsReview} topic(s) to review</span> : null}
                  <Link href={`/teacher/class/${s.assignmentId}`} className="font-semibold text-rose-600 hover:underline">
                    Open class →
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {assignments.length === 0 ? (
        <EmptyState
          title="No class assignments yet"
          hint="Your school administrator assigns teachers to class-subject pairs. Once assigned, your classes appear here."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {perClass.map((c) => (
            <div key={c.assignment.id} className="card flex flex-col">
              <p className="text-xs font-semibold uppercase tracking-wide text-rose-600">
                Class {c.assignment.grade} {c.assignment.className} · Section {c.assignment.section}
              </p>
              <p className="mt-1 text-lg font-bold text-slate-800">{c.assignment.subjectName}</p>
              <p className="text-xs text-slate-400">
                Academic year {displayAcademicYear(c.assignment.academicYear)} · {c.chapterCount} chapters
              </p>

              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-50 py-2">
                  <dt className="text-slate-400">Students</dt>
                  <dd className="text-base font-bold text-stone-800">{c.students}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 py-2">
                  <dt className="text-slate-400">Accuracy</dt>
                  <dd className="text-base font-bold text-stone-800">{c.avg === null ? '—' : `${c.avg}%`}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 py-2">
                  <dt className="text-slate-400">Mastered</dt>
                  <dd className="text-base font-bold text-stone-800">
                    {c.classMastered}
                    <span className="text-xs font-medium text-slate-400">/{c.topicCount}</span>
                  </dd>
                </div>
              </dl>

              {c.lowTopics.length > 0 ? (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">Topics with low mastery</p>
                  <ul className="mt-1 space-y-1">
                    {c.lowTopics.map((t) => (
                      <li key={t.topicId} className="flex items-center gap-2 text-xs">
                        <span className="min-w-0 flex-1 truncate text-stone-600">{truncate(t.title, 30)}</span>
                        <div className="w-16">
                          <ProgressBar pct={t.pct} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-400">No topic is struggling across the whole class right now.</p>
              )}

              <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3 text-xs font-semibold">
                <Link href={`/teacher/class/${c.assignment.id}`} className="text-rose-600 hover:underline">
                  Class dashboard →
                </Link>
                <Link href={`/teacher/assignments?a=${c.assignment.id}`} className="text-stone-500 hover:text-rose-600">
                  + Assignment
                </Link>
                <Link href={`/teacher/topics?a=${c.assignment.id}`} className="text-stone-500 hover:text-rose-600">
                  Plan topics
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
