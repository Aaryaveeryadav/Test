import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { resolveDefaultSubjectId } from '@/lib/subject-scope-server'

export const metadata = { title: 'Question papers' }

/**
 * Student-facing library of the platform's question papers (kind='pyq',
 * status='indexed'): previous-year papers, compartment/supplementary sets and
 * the latest session — the SAME documents the tutor cites. Each paper opens a
 * reader with the original page images (private bucket, served per-session by
 * /api/page-image) and a PDF download (/api/paper-pdf).
 */
export default async function PapersPage({
  searchParams
}: {
  searchParams: Promise<{ subject?: string }>
}) {
  const params = await searchParams
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  if (!ctx || ctx.subjects.length === 0) {
    return (
      <>
        <PageHeader title="Question papers" />
        <EmptyState title="No subjects enabled yet" />
      </>
    )
  }

  const subjectId = (await resolveDefaultSubjectId(ctx.subjects, params.subject)) ?? ctx.subjects[0].id
  const subject = ctx.subjects.find((s) => s.id === subjectId)!

  const admin = createAdminClient()
  const { data: docs } = await admin
    .from('documents')
    .select('id, title, page_count, created_at')
    .eq('subject_id', subjectId)
    .eq('kind', 'pyq')
    .eq('status', 'indexed')
    .order('created_at', { ascending: false })

  const papers = docs ?? []

  return (
    <>
      <PageHeader
        title="Question papers"
        subtitle="Every approved previous-year paper for your subject — read the original pages with diagrams, or download the PDF. Questions from these papers also appear in Practice and the tutor."
      >
        {ctx.subjects.length > 1 ? (
          <div className="flex flex-wrap gap-1.5">
            {ctx.subjects.map((s) => (
              <Link
                key={s.id}
                href={`/student/papers?subject=${s.id}`}
                className={s.id === subjectId ? 'rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white' : 'rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200'}
              >
                {s.name}
              </Link>
            ))}
          </div>
        ) : null}
      </PageHeader>

      {papers.length === 0 ? (
        <EmptyState
          title="No papers here yet"
          hint="Approved question papers for this subject will appear here once your school's master adds them."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {papers.map((d) => (
            <Card key={d.id}>
              <CardTitle>
                <Link href={`/student/papers/${d.id}`} className="hover:text-rose-700">
                  {d.title}
                </Link>
              </CardTitle>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <Badge tone="slate">{d.page_count ?? '?'} pages</Badge>
                <Link
                  href={`/student/papers/${d.id}`}
                  className="font-semibold text-rose-600 hover:text-rose-700"
                >
                  Read pages →
                </Link>
                <a
                  href={`/api/paper-pdf?doc=${d.id}`}
                  className="font-semibold text-slate-600 hover:text-slate-800"
                >
                  Download PDF
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
