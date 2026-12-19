import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { CURRICULUM_ENTITIES, CURRICULUM_ORDER, type EntityDef } from '@/lib/curriculum-config'
import { ActionForm } from '@/components/action-form'
import { RowActions } from '@/components/row-actions'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { archiveCurriculumEntity, upsertCurriculumEntity, uploadChapterPdf } from '@/actions/master-actions'

export const metadata = { title: 'Curriculum' }

type Row = Record<string, unknown> & { id: string; status?: string; page_count?: number | null }

export default async function CurriculumEntityPage({
  params,
  searchParams
}: {
  params: Promise<{ entity: string }>
  searchParams: Promise<{ edit?: string; parent?: string }>
}) {
  await requireRole('master_admin')
  const { entity } = await params
  const { edit, parent } = await searchParams
  const def: EntityDef | undefined = CURRICULUM_ENTITIES[entity]
  if (!def) notFound()

  const admin = createAdminClient()
  const [{ data: rows }, refDataRaw] = await Promise.all([
    admin.from(entity).select('*').order('created_at', { ascending: false }).limit(300),
    Promise.all([
      admin.from('boards').select('id, name, status').order('name'),
      admin.from('classes').select('id, grade, label, board_id, status').order('grade'),
      admin.from('subjects').select('id, name, code, class_id, status').order('name'),
      admin.from('chapters').select('id, number, title, subject_id, status, page_count').order('number'),
      admin.from('topics').select('id, title, chapter_id, status').order('title')
    ])
  ])
  const refResults = refDataRaw as unknown as { data: Record<string, string | number>[] | null }[]
  const [boards = [], classes = [], subjects = [], chapters = [], topics = []] = refResults.map((r) => r.data ?? [])

  // ---- Short labels: every row cell and select option uses the PLAIN name ----
  const boardName = new Map(boards.map((b) => [String(b.id), String(b.name)]))
  const classLabel = new Map(classes.map((c) => [String(c.id), c.label ? String(c.label) : `Class ${c.grade}`]))
  const subjectLabel = new Map(subjects.map((s) => [String(s.id), String(s.name)]))
  const chapterLabel = new Map(chapters.map((c) => [String(c.id), String(c.title)]))
  const topicLabel = new Map(topics.map((t) => [String(t.id), String(t.title)]))
  const refMaps: Record<string, Map<string, string>> = {
    boards: boardName,
    classes: classLabel,
    subjects: subjectLabel,
    chapters: chapterLabel,
    topics: topicLabel
  }

  // ---- Full context chains (used ONLY for drill-down banners, not rows) ----
  const classChain = new Map(classes.map((c) => [String(c.id), `${boardName.get(String(c.board_id)) ?? '?'} · ${c.label ? String(c.label) : `Class ${c.grade}`}`]))
  const subjectChain = new Map(subjects.map((s) => [String(s.id), `${classChain.get(String(s.class_id)) ?? '?'} · ${String(s.name)}`]))
  const chapterChain = new Map(chapters.map((c) => [String(c.id), `${subjectLabel.get(String(c.subject_id)) ?? '?'} · Ch ${c.number}. ${String(c.title)}`]))

  const refSelectOptions = {
    boards: [...boardName.entries()].map(([value, label]) => ({ value, label })),
    classes: [...classChain.entries()].map(([value, label]) => ({ value, label })),
    subjects: [...subjectChain.entries()].map(([value, label]) => ({ value, label })),
    chapters: [...chapterChain.entries()].map(([value, label]) => ({ value, label })),
    topics: [...topicLabel.entries()].map(([value, label]) => ({ value, label }))
  }
  function optionsFor(field: { ref?: 'boards' | 'classes' | 'subjects' | 'chapters' | 'topics' }): { value: string; label: string }[] {
    if (!field.ref) return []
    return refSelectOptions[field.ref] ?? []
  }

  const allRows = (rows ?? []) as Row[]
  const filtered = def.parentKey && parent ? allRows.filter((r) => String(r[def.parentKey!] ?? '') === parent) : allRows
  const editing = edit ? allRows.find((r) => r.id === edit) ?? null : null
  const parentId = def.parentKey && parent ? parent : null
  const parentContext = (() => {
    if (!parentId) return null
    switch (def.parentEntity) {
      case 'boards': return { label: `Board: ${boardName.get(parentId) ?? '?'}`, back: '/master/curriculum/boards' }
      case 'classes': return { label: classChain.get(parentId) ?? '?', back: '/master/curriculum/classes' }
      case 'subjects': return { label: subjectChain.get(parentId) ?? '?', back: '/master/curriculum/subjects' }
      case 'chapters': return { label: chapterChain.get(parentId) ?? '?', back: '/master/curriculum/chapters' }
      default: return null
    }
  })()

  // Topics count per chapter for the Chapters view.
  const topicsPerChapter = new Map<string, number>()
  for (const t of topics) topicsPerChapter.set(String(t.chapter_id), (topicsPerChapter.get(String(t.chapter_id)) ?? 0) + 1)

  const showChapterExtras = entity === 'chapters'
  // Upload card options: every subject (sorted for a 162-row list), every chapter.
  const subjectOptions = [...refSelectOptions.subjects].sort((a, b) => a.label.localeCompare(b.label))
  const chapterOptions = refSelectOptions.chapters

  return (
    <>
      <PageHeader title={def.label} subtitle="Master curriculum — visible to all schools, editable only here. Archiving hides items without deleting history.">
        <nav className="flex flex-wrap gap-1.5" aria-label="Curriculum sections">
          {CURRICULUM_ORDER.map((key) => (
            <Link
              key={key}
              href={`/master/curriculum/${key}`}
              className={key === entity ? 'btn-primary px-3 py-1.5 text-xs' : 'btn-secondary px-3 py-1.5 text-xs'}
            >
              {CURRICULUM_ENTITIES[key].label}
            </Link>
          ))}
        </nav>
      </PageHeader>

      {parentContext ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-blush-50 px-4 py-2.5 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-rose-500">Browsing within</span>
          <span className="font-semibold text-stone-800">{parentContext.label}</span>
          <Link href={parentContext.back} className="ml-auto text-xs font-semibold text-rose-600 hover:underline">
            ← Back up one level
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]" id="edit-form">
        <Card className="scroll-mt-24">
          <CardTitle>{editing ? 'Edit item' : 'Add new'}</CardTitle>
          <ActionForm
            key={editing?.id ?? 'new'}
            action={upsertCurriculumEntity}
            submitLabel={editing ? 'Save changes' : 'Create'}
          >
            <input type="hidden" name="entity" value={entity} />
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <div className="space-y-3">
              {def.fields.map((f) => {
                const preselect = !editing && parentId && f.name === def.parentKey ? parentId : null
                return (
                  <div key={f.name}>
                    <label className="label" htmlFor={`f_${f.name}`}>
                      {f.label}
                      {f.required ? <span className="text-rose-600"> *</span> : null}
                    </label>
                    {f.type === 'select' ? (
                      <select id={`f_${f.name}`} name={f.name} defaultValue={editing ? String(editing[f.name] ?? '') : (preselect ?? '')} className="input" required={f.required}>
                        <option value="">—</option>
                        {optionsFor(f).map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : f.type === 'textarea' ? (
                      <textarea
                        id={`f_${f.name}`}
                        name={f.name}
                        rows={3}
                        required={f.required}
                        defaultValue={editing ? String(editing[f.name] ?? '') : ''}
                        className="input"
                      />
                    ) : (
                      <input
                        id={`f_${f.name}`}
                        name={f.name}
                        type={f.type === 'number' ? 'number' : 'text'}
                        required={f.required}
                        defaultValue={editing ? String(editing[f.name] ?? '') : ''}
                        className="input"
                      />
                    )}
                    {f.help ? <p className="mt-1 text-xs text-slate-400">{f.help}</p> : null}
                  </div>
                )
              })}
            </div>
          </ActionForm>
          {editing ? (
            <p className="mt-2 text-xs">
              <Link href={`/master/curriculum/${entity}`} className="text-rose-600 hover:underline">
                Cancel editing
              </Link>
            </p>
          ) : null}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardTitle right={<Badge tone="slate">{filtered.length} shown</Badge>}>All items</CardTitle>
            {filtered.length === 0 ? (
              <EmptyState
                title={def.parentKey && parent ? 'Nothing inside this selection yet' : `No ${def.label.toLowerCase()} yet`}
                hint={def.parentKey && parent ? 'Add one with the form — the parent is preselected.' : 'Create the first one with the form.'}
              />
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[560px]">
                  <thead>
                    <tr>
                      {def.listColumns.map((c) => (
                        <th key={c.name} className="th">
                          {c.label}
                        </th>
                      ))}
                      {showChapterExtras ? (
                        <>
                          <th className="th">Pages</th>
                          <th className="th">Topics</th>
                        </>
                      ) : null}
                      <th className="th">Status</th>
                      <th className="th">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filtered.map((r) => (
                      <tr key={r.id} className={r.status === 'archived' ? 'opacity-60' : ''}>
                        {def.listColumns.map((c) => (
                          <td key={c.name} className="td max-w-[280px] truncate">
                            {c.ref ? refMaps[c.ref]?.get(String(r[c.name])) ?? '—' : String(r[c.name] ?? '—')}
                          </td>
                        ))}
                        {showChapterExtras ? (
                          <>
                            <td className="td">{r.page_count ?? <span className="text-slate-400">—</span>}</td>
                            <td className="td">
                              <Link href={`/master/curriculum/topics?parent=${r.id}`} className="text-rose-600 hover:underline">
                                {topicsPerChapter.get(r.id) ?? 0}
                              </Link>
                            </td>
                          </>
                        ) : null}
                        <td className="td">
                          <Badge tone={r.status === 'active' ? 'green' : r.status === 'indexed' ? 'indigo' : 'amber'}>
                            {String(r.status ?? '—')}
                          </Badge>
                        </td>
                        <td className="td">
                          <RowActions
                            entity={entity}
                            rowId={r.id}
                            status={r.status ?? 'active'}
                            childHref={def.childEntity ? `/master/curriculum/${def.childEntity}?parent=${r.id}` : null}
                            childLabel={def.childEntity ? `Open ${CURRICULUM_ENTITIES[def.childEntity].label.toLowerCase()}` : null}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {showChapterExtras ? (
            <Card>
              <CardTitle>Upload a chapter PDF (auto-fills chapter, topics &amp; page count)</CardTitle>
              <p className="mb-3 text-xs text-slate-500">
                Pick the subject, then upload its chapter PDF (text-based, max 25 MB). The platform reads the
                chapter number and title straight from the PDF (falling back to the filename), stores the page
                count, and creates draft topics from the chapter&apos;s section headings — review them in the
                Topics tab, and find the PDF under Books &amp; documents to approve &amp; index it for the tutor.
              </p>
              <ActionForm action={uploadChapterPdf} submitLabel="Upload PDF & extract topics">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="subject_id">
                      Subject <span className="text-rose-600">*</span>
                    </label>
                    <select id="subject_id" name="subject_id" className="input" required defaultValue={parentId ?? ''}>
                      <option value="">— choose a subject —</option>
                      {subjectOptions.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="chapter_id">Chapter</label>
                    <select id="chapter_id" name="chapter_id" className="input" defaultValue="new">
                      <option value="new">➕ Auto-create from this PDF (recommended)</option>
                      {chapterOptions.length > 0 ? (
                        <optgroup label="Existing chapters">
                          {chapterOptions.map(({ value, label }) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Auto-create reads the chapter number &amp; title from the PDF (or its filename) and attaches
                      to the existing chapter when one with the same number is already there.
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="pdf_file">
                      PDF file <span className="text-rose-600">*</span>
                    </label>
                    <input id="pdf_file" name="file" type="file" accept="application/pdf" required className="input pt-1.5" />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Parsing can take a few seconds for larger PDFs — scanned (image-only) PDFs will store fine but
                      can&apos;t auto-fill topics.
                    </p>
                  </div>
                </div>
              </ActionForm>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  )
}
