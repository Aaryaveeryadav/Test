import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { setSavedQuestionTags, toggleSavedQuestion } from '@/actions/paper-actions'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { formatDate } from '@/lib/utils'

export const metadata = { title: 'Saved questions' }

const TAGS: { value: string; label: string }[] = [
  { value: 'important', label: 'Important' },
  { value: 'revisit', label: 'Revisit' },
  { value: 'exam', label: 'Exam' }
]

/**
 * Saved questions — the student's own revision set with small tags
 * (Important / Revisit / Exam). Stored per student, scoped to their subjects;
 * removing one only touches the student's own row.
 */
export default async function SavedQuestionsPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)

  const admin = createAdminClient()
  const { data: rows } = await admin
    .from('saved_questions')
    .select('id, question_text, answer_text, tags, note, source_type, source_id, subject_id, chapter_id, topic_id, created_at')
    .eq('student_id', profile.id)
    .order('updated_at', { ascending: false })
    .limit(200)
  const all = rows ?? []
  const subjectName = (id: string | null) => ctx?.subjects.find((s) => s.id === id)?.name ?? null

  return (
    <>
      <PageHeader
        title="Saved questions"
        subtitle="Questions you saved while practising, with your own tags. Save more from the Practice page or a paper review."
      />

      {all.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            title="No saved questions yet"
            hint="When practising, use “Save” on a question you want to revisit — tag the important ones before exams."
            action={{ href: '/student/practice', label: 'Open practice' }}
          />
        </Card>
      ) : (
        <div className="mt-4 space-y-3">
          {all.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={r.source_type === 'pyq' ? 'amber' : r.source_type === 'teacher_question' ? 'indigo' : 'rose'}>
                  {r.source_type === 'pyq' ? 'Board question' : r.source_type === 'teacher_question' ? 'Teacher practice question' : 'Paper question'}
                </Badge>
                {subjectName(r.subject_id) ? <span className="text-xs font-semibold text-stone-500">{subjectName(r.subject_id)}</span> : null}
                <span className="text-xs text-stone-400">saved {formatDate(r.created_at)}</span>
                {(r.tags as string[]).map((tg) => (
                  <Badge key={tg} tone={tg === 'exam' ? 'rose' : tg === 'important' ? 'amber' : 'indigo'}>
                    {TAGS.find((x) => x.value === tg)?.label ?? tg}
                  </Badge>
                ))}
              </div>
              <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-stone-800">{r.question_text}</p>
              {r.answer_text ? (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-stone-500">Reveal expected answer (for study)</summary>
                  <p className="mt-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{r.answer_text}</p>
                </details>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {r.topic_id ? (
                  <Link href={`/student/learn?topic=${r.topic_id}`} className="btn-secondary px-3 py-1.5 text-xs">
                    Learn the topic
                  </Link>
                ) : r.chapter_id ? (
                  <Link href={`/student/practice?subject=${r.subject_id}&chapter=${r.chapter_id}`} className="btn-secondary px-3 py-1.5 text-xs">
                    Open in practice
                  </Link>
                ) : null}
                <Link
                  href={`/student/tutor?subject=${r.subject_id}${r.chapter_id ? `&chapter=${r.chapter_id}` : ''}&q=${encodeURIComponent(r.question_text.slice(0, 400))}`}
                  className="text-sm font-semibold text-rose-600 hover:underline"
                >
                  Solve every way →
                </Link>
              </div>
              <div className="mt-3 border-t border-stone-100 pt-3">
                <ActionForm action={setSavedQuestionTags} submitLabel="Save tags" variant="secondary" quiet compact>
                  <input type="hidden" name="saved_id" value={r.id} />
                  <div className="flex flex-wrap items-center gap-3">
                    {TAGS.map((tg) => (
                      <label key={tg.value} className="flex items-center gap-1.5 text-xs font-medium text-stone-600">
                        <input type="checkbox" name="tags" value={tg.value} defaultChecked={(r.tags as string[]).includes(tg.value)} className="h-3.5 w-3.5 accent-rose-600" />
                        {tg.label}
                      </label>
                    ))}
                  </div>
                </ActionForm>
                <div className="mt-2">
                  <ActionForm action={toggleSavedQuestion} submitLabel="Remove" variant="secondary" quiet compact className="inline">
                    <input type="hidden" name="source_type" value={r.source_type} />
                    <input type="hidden" name="source_id" value={r.source_id} />
                    <input type="hidden" name="subject_id" value={r.subject_id ?? ''} />
                    <input type="hidden" name="remove" value="1" />
                  </ActionForm>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
