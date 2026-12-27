import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { Badge, BackLink, Card, CardTitle, PageHeader } from '@/components/ui'

export const metadata = { title: 'Question paper' }

/**
 * Paper reader: the original pages (rendered images from the private bucket,
 * streamed per-session by /api/page-image) plus every approved question
 * extracted from this paper, with its marks and chapter. Questions link into
 * the tutor via the standard "Ask a question" flow.
 */
export default async function PaperDetailPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  const admin = createAdminClient()

  const { data: doc } = await admin
    .from('documents')
    .select('id, title, kind, status, page_count, subject_id')
    .eq('id', docId)
    .maybeSingle()
  if (!doc || doc.kind !== 'pyq' || doc.status !== 'indexed') notFound()
  // keep the paper inside the student's enabled subjects
  if (!ctx?.subjects.some((s) => s.id === doc.subject_id)) notFound()

  const { data: pages } = await admin
    .from('document_pages')
    .select('page_number, image_path')
    .eq('document_id', docId)
    .order('page_number')
  const imagePages = (pages ?? []).filter((p) => p.image_path)

  // pyqs rows carry the exam label ("E2 May 2026 Exam (set 31-8-1)"); match the
  // paper by its set code from the title ("Science E2 May 2026 (set 31-8-1)")
  const setM = doc.title.match(/\(set\s+([^)]+)\)/i)
  const { data: questions } = setM
    ? await admin
        .from('pyqs')
        .select('id, question_no, marks, question_text, exam, status, chapter_id, chapters(number, title)')
        .eq('subject_id', doc.subject_id)
        .eq('status', 'active')
        .ilike('exam', `%${setM[1]}%`)
        .order('question_no')
    : { data: null }

  return (
    <>
      <BackLink href="/student/papers">All question papers</BackLink>
      <PageHeader title={doc.title} subtitle={`Original paper · ${doc.page_count ?? '?'} pages · questions extracted with marks and chapters`}>
        <a
          href={`/api/paper-pdf?doc=${doc.id}`}
          className="rounded-full bg-rose-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
        >
          Download PDF
        </a>
      </PageHeader>

      {imagePages.length === 0 ? (
        <Card>
          <CardTitle>Page images not rendered yet</CardTitle>
          <p className="mt-1 text-sm text-slate-500">The pages are indexed; images will appear here once rendered.</p>
        </Card>
      ) : (
        <section aria-label="Original pages" className="space-y-4">
          {imagePages.map((p) => (
            <figure key={p.page_number} className="rounded-lg border border-slate-200 bg-white p-2">
              <figcaption className="px-1 pb-1 text-xs font-semibold text-slate-400">Page {p.page_number}</figcaption>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/page-image?doc=${doc.id}&page=${p.page_number}`}
                alt={`Page ${p.page_number} of ${doc.title}`}
                loading="lazy"
                className="mx-auto block w-auto max-w-full rounded-md border border-slate-100"
              />
            </figure>
          ))}
        </section>
      )}

      {questions && questions.length > 0 ? (
        <section aria-label="Questions in this paper" className="mt-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-800">Questions in this paper ({questions.length})</h2>
          {questions.map((q) => {
            const chapter = Array.isArray(q.chapters) ? q.chapters[0] : q.chapters
            return (
              <Card key={q.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="rose">{q.question_no}</Badge>
                  {q.marks != null ? <Badge tone="slate">{q.marks} {q.marks === 1 ? 'mark' : 'marks'}</Badge> : null}
                  {chapter ? <Badge tone="emerald">Ch {chapter.number}. {chapter.title}</Badge> : null}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{q.question_text}</p>
                <p className="mt-2 text-xs text-slate-400">
                  Ask the tutor about this question from {chapter ? `Ch ${chapter.number}` : 'the chapter menu'} in{" "}
                  <a className="font-semibold text-rose-600 hover:text-rose-700" href="/student/tutor">Ask a question</a>.
                </p>
              </Card>
            )
          })}
        </section>
      ) : (
        <Card>
          <CardTitle>Questions not extracted for this paper</CardTitle>
          <p className="mt-1 text-sm text-slate-500">The pages are readable above; structured questions will appear here once extracted.</p>
        </Card>
      )}
    </>
  )
}
