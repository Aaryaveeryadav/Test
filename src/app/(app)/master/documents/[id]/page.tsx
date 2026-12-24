import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { BackLink, Badge, Card, CardTitle, PageHeader } from '@/components/ui'
import { approveDocument, extractDocument, rejectDocument, savePageContent } from '@/actions/master-actions'

export const metadata = { title: 'Review document' }

export default async function DocumentReviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('master_admin')
  const { id } = await params
  const admin = createAdminClient()

  const { data: doc } = await admin
    .from('documents')
    .select('id, title, kind, status, page_count, subject_id, chapter_id, created_at, ai_meta')
    .eq('id', id)
    .maybeSingle()
  if (!doc) notFound()
  const { data: pages } = await admin
    .from('document_pages')
    .select('id, page_number, content, status, image_path')
    .eq('document_id', id)
    .order('page_number')

  const needsOcr = (pages ?? []).filter((p) => p.status === 'needs_ocr').length
  const pending = (pages ?? []).filter((p) => p.status === 'pending').length

  return (
    <>
      <BackLink href="/master/documents">All documents</BackLink>
      <PageHeader
        title={doc.title}
        subtitle={`Review extracted pages before approving. Page numbers are preserved so tutor answers can cite them.`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {(() => {
            const stageIdx = doc.status === 'indexed' ? 3 : doc.status === 'rejected' ? -1 : doc.status === 'extracted' ? 1 : 0
            const stages = ['Uploaded', 'Extracted', 'Page review', 'Indexed']
            if (doc.status === 'rejected') return <Badge tone="rose">Rejected — removed from the index</Badge>
            return (
              <ol className="flex flex-wrap items-center gap-1.5" aria-label="Document pipeline">
                {stages.map((st, i) => (
                  <li key={st} className="flex items-center gap-1.5">
                    <span
                      className={
                        i < stageIdx
                          ? 'rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700'
                          : i === stageIdx
                            ? 'rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white'
                            : 'rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-400'
                      }
                    >
                      {i < stageIdx ? '✓ ' : ''}
                      {st}
                    </span>
                    {i < stages.length - 1 ? <span className="text-xs text-slate-300">→</span> : null}
                  </li>
                ))}
              </ol>
            )
          })()}
          <Badge tone="slate">{doc.kind}</Badge>
          {doc.page_count ? <Badge tone="slate">{doc.page_count} pages</Badge> : null}
          {needsOcr > 0 ? <Badge tone="rose">{needsOcr} pages need OCR</Badge> : null}
          {pending > 0 ? <Badge tone="amber">{pending} pages pending review</Badge> : null}
        </div>
      </PageHeader>

      {(() => {
        const intel = doc.ai_meta as {
          title?: string | null
          chapter_number?: number | null
          chapter_title?: string | null
          subject_guess?: string | null
          topics?: string[]
          key_terms?: string[]
          suggested_questions?: { question_no: string; text: string }[]
          source?: 'ai' | 'heuristic'
          generated_at?: string
          notes?: string | null
        } | null
        if (!intel) return null
        return (
          <Card className="mb-4">
            <CardTitle>
              AI-extracted information{' '}
              <Badge tone={intel.source === 'ai' ? 'emerald' : 'slate'}>
                {intel.source === 'ai' ? 'local model' : 'built-in detection'}
              </Badge>
            </CardTitle>
            <p className="mb-3 text-sm text-slate-600">
              Identified automatically when the text was extracted. Suggestions are stored only — confirm each one
              before it enters the curriculum: rename the document, create topics in Curriculum, or copy question text
              into PYQs. {intel.notes ? <em>{intel.notes}</em> : null}
            </p>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {intel.title ? (
                <div>
                  <dt className="font-semibold text-slate-500">Document name</dt>
                  <dd>{intel.title}</dd>
                </div>
              ) : null}
              {intel.chapter_title || intel.chapter_number ? (
                <div>
                  <dt className="font-semibold text-slate-500">Chapter guess</dt>
                  <dd>{[intel.chapter_number, intel.chapter_title].filter((v) => v != null).join('. ')}</dd>
                </div>
              ) : null}
              {intel.subject_guess ? (
                <div>
                  <dt className="font-semibold text-slate-500">Subject guess</dt>
                  <dd>{intel.subject_guess}</dd>
                </div>
              ) : null}
              {intel.generated_at ? (
                <div>
                  <dt className="font-semibold text-slate-500">Generated</dt>
                  <dd>{new Date(intel.generated_at).toLocaleString('en-IN')}</dd>
                </div>
              ) : null}
            </dl>
            {intel.topics?.length ? (
              <div className="mt-3">
                <p className="mb-1 text-sm font-semibold text-slate-500">Topics / sections ({intel.topics.length})</p>
                <ul className="list-inside list-disc text-sm text-slate-700">
                  {intel.topics.slice(0, 12).map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
                {intel.topics.length > 12 ? <p className="mt-1 text-xs text-slate-400">+{intel.topics.length - 12} more…</p> : null}
              </div>
            ) : null}
            {intel.key_terms?.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {intel.key_terms.map((t, i) => (
                  <span key={i} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    {t}
                  </span>
                ))}
              </div>
            ) : null}
            {intel.suggested_questions?.length ? (
              <div className="mt-3">
                <p className="mb-1 text-sm font-semibold text-slate-500">
                  Questions detected ({intel.suggested_questions.length}) — copy into PYQs after checking
                </p>
                <ol className="list-inside list-decimal space-y-1 text-sm text-slate-700">
                  {intel.suggested_questions.slice(0, 8).map((q, i) => (
                    <li key={i}>
                      <span className="font-semibold">Q{q.question_no}.</span> {q.text}
                    </li>
                  ))}
                </ol>
                {intel.suggested_questions.length > 8 ? (
                  <p className="mt-1 text-xs text-slate-400">+{intel.suggested_questions.length - 8} more…</p>
                ) : null}
              </div>
            ) : null}
          </Card>
        )
      })()}

      <Card className="mb-4">
        <CardTitle>Pipeline</CardTitle>
        <p className="mb-3 text-sm text-slate-600">
          1. <strong>Extract text</strong> (server-side, per page). 2. <strong>Review &amp; fix</strong> pages below.
          3. <strong>Approve &amp; index</strong> — chunks are embedded with the local model and become citable
          material. Pages marked &quot;needs OCR&quot; are images/scans: the MVP cannot read them automatically — type
          or paste their content manually, or skip them.
        </p>
        <div className="flex flex-wrap gap-3">
          <ActionForm action={extractDocument} submitLabel="1 · Extract text" className="inline">
            <input type="hidden" name="document_id" value={id} />
          </ActionForm>
          <ActionForm action={approveDocument} submitLabel="3 · Approve & index" className="inline">
            <input type="hidden" name="document_id" value={id} />
          </ActionForm>
          <ActionForm action={rejectDocument} submitLabel="Reject document" className="inline">
            <input type="hidden" name="document_id" value={id} />
          </ActionForm>
        </div>
      </Card>

      {(pages ?? []).length === 0 ? (
        <Card>
          <p className="text-sm text-slate-500">
            No pages extracted yet. Click <strong>Extract text</strong> above.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {pages!.map((p) => (
            <Card key={p.id}>
              <CardTitle
                right={
                  <Badge
                    tone={
                      p.status === 'approved' || p.status === 'edited'
                        ? 'green'
                        : p.status === 'needs_ocr'
                          ? 'rose'
                          : 'amber'
                    }
                  >
                    page {p.page_number} · {p.status}
                  </Badge>
                }
              >
                Page {p.page_number}
              </CardTitle>
              {p.image_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/page-image?doc=${doc.id}&page=${p.page_number}`}
                  alt={`Original scan of page ${p.page_number}`}
                  loading="lazy"
                  className="mb-3 max-h-[32rem] w-auto max-w-full rounded-md border border-slate-200 bg-white"
                />
              ) : null}
              <ActionForm action={savePageContent} submitLabel="Save page">
                <input type="hidden" name="page_id" value={p.id} />
                <textarea
                  name="content"
                  rows={6}
                  defaultValue={p.content}
                  className="input font-mono text-xs"
                  aria-label={`Content of page ${p.page_number}`}
                />
              </ActionForm>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
