import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { Card, CardTitle, EmptyState, PageHeader, Th, Td } from '@/components/ui'
import { formatDate } from '@/lib/utils'

export const metadata = { title: 'Academic years' }

/**
 * Indian academic year window: 1 April → 31 March. An artifact created in
 * Nov 2026 belongs to AY "2026-2027"; one created in Jan 2026 to "2025-2026".
 */
function academicYearOf(d: string | Date | null | undefined): string | null {
  if (!d) return null
  const date = typeof d === 'string' ? new Date(d) : d
  if (Number.isNaN(date.getTime())) return null
  const y = date.getFullYear()
  return date.getMonth() >= 3 ? `${y}-${y + 1}` : `${y - 1}-${y}`
}

const KINDS = [
  { key: 'chapters', label: 'Chapters' },
  { key: 'topics', label: 'Topics' },
  { key: 'documents', label: 'Books & documents' },
  { key: 'pyqs', label: 'Past-year questions' }
] as const

/**
 * Master view of the dataset by academic year: which sections run in which
 * year, how much curriculum/data was ingested per year, and what changed in
 * the latest year compared with the previous one (new items only — the
 * difference between the two years' datasets).
 */
export default async function AcademicYearsPage() {
  await requireRole('master_admin')
  const admin = createAdminClient()

  const [sectionsRes, chaptersRes, topicsRes, docsRes, pyqsRes] = await Promise.all([
    admin
      .from('school_classes')
      .select(
        `id, section, academic_year, created_at, schools(name), classes(label, grade),
         class_subjects(created_at, subjects(name, status))`
      )
      .order('academic_year'),
    admin.from('chapters').select('id, title, created_at').order('created_at', { ascending: false }).limit(1000),
    admin.from('topics').select('id, title, created_at').order('created_at', { ascending: false }).limit(1000),
    admin.from('documents').select('id, title, created_at').order('created_at', { ascending: false }).limit(1000),
    admin.from('pyqs').select('id, question_text, year, created_at').order('created_at', { ascending: false }).limit(1000)
  ])

  const artifacts = [
    ...((chaptersRes.data ?? []) as { id: string; title: string; created_at: string }[]).map((r) => ({
      kind: 'Chapters' as const,
      title: r.title,
      createdAt: r.created_at
    })),
    ...((topicsRes.data ?? []) as { id: string; title: string; created_at: string }[]).map((r) => ({
      kind: 'Topics' as const,
      title: r.title,
      createdAt: r.created_at
    })),
    ...((docsRes.data ?? []) as { id: string; title: string; created_at: string }[]).map((r) => ({
      kind: 'Books & documents' as const,
      title: r.title,
      createdAt: r.created_at
    })),
    ...((pyqsRes.data ?? []) as { id: string; question_text: string; year: number | null; created_at: string }[]).map(
      (r) => ({
        kind: 'Past-year questions' as const,
        title: `${r.year ?? ''} ${r.question_text}`.trim().slice(0, 90),
        createdAt: r.created_at
      })
    )
  ]

  // Group everything by academic year.
  const years = new Map<string, { sections: number; counts: Record<string, number>; items: typeof artifacts }>()
  const bump = (ay: string, kind: string) => {
    const entry = years.get(ay) ?? { sections: 0, counts: {}, items: [] }
    entry.counts[kind] = (entry.counts[kind] ?? 0) + 1
    years.set(ay, entry)
  }
  for (const sc of sectionsRes.data ?? []) {
    const ay = (sc.academic_year as string) || academicYearOf(sc.created_at as string) || 'unknown'
    const entry = years.get(ay) ?? { sections: 0, counts: {}, items: [] }
    entry.sections += 1
    years.set(ay, entry)
  }
  for (const a of artifacts) {
    const ay = academicYearOf(a.createdAt)
    if (ay) bump(ay, a.kind)
  }

  // Subjects actually OFFERED per academic year (from class sections), so the
  // comparison can show added/removed/unchanged subjects between two years.
  const subjectsByYear = new Map<string, { name: string; firstAdded: string | null }[]>()
  for (const sc of sectionsRes.data ?? []) {
    const ay = (sc.academic_year as string) || academicYearOf(sc.created_at as string) || 'unknown'
    const list = subjectsByYear.get(ay) ?? []
    for (const cs of ((sc.class_subjects ?? []) as unknown as { created_at: string; subjects: { name: string; status: string } | null }[])) {
      if (!cs.subjects || cs.subjects.status !== 'active') continue
      if (!list.some((x) => x.name === cs.subjects!.name)) {
        list.push({ name: cs.subjects.name, firstAdded: cs.created_at })
      }
    }
    subjectsByYear.set(ay, list)
  }

  const sortedYears = [...years.keys()].sort()
  const latest = sortedYears.filter((y) => y !== 'unknown').at(-1) ?? null
  const previous = latest ? sortedYears.filter((y) => y !== 'unknown').at(-2) ?? null : null
  const latestItems = latest ? (years.get(latest)?.items ?? []) : []
  const latestSubjects = latest ? subjectsByYear.get(latest) ?? [] : []
  const previousSubjects = previous ? subjectsByYear.get(previous) ?? [] : []
  const latestSubjectNames = new Set(latestSubjects.map((s) => s.name))
  const previousSubjectNames = new Set(previousSubjects.map((s) => s.name))
  const subjectsAdded = latestSubjects.filter((s) => !previousSubjectNames.has(s.name))
  const subjectsRemoved = previousSubjects.filter((s) => !latestSubjectNames.has(s.name))
  const subjectsUnchanged = latestSubjects.filter((s) => previousSubjectNames.has(s.name))

  return (
    <>
      <PageHeader
        title="Academic years"
        subtitle="Which data belongs to which academic year (1 Apr → 31 Mar), and what changed in the latest year compared with the previous one — new chapters, topics, documents and past-year questions."
      />

      {sortedYears.length === 0 ? (
        <EmptyState title="No academic-year data yet" hint="Create class sections and ingest curriculum data first." />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {sortedYears.map((ay) => {
          const entry = years.get(ay)!
          return (
            <Card key={ay}>
              <CardTitle>AY {ay}</CardTitle>
              <p className="text-sm text-slate-600">{entry.sections} class section(s)</p>
              <ul className="mt-2 space-y-1 text-sm">
                {KINDS.map((k) => (
                  <li key={k.key} className="flex justify-between">
                    <span className="text-slate-600">{k.label}</span>
                    <span className="font-semibold text-stone-800">{entry.counts[k.label] ?? 0}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )
        })}
      </div>

      {latest ? (
        <Card className="mt-6">
          <CardTitle>
            What changed in {latest}
            {previous ? ` (vs ${previous})` : ''}
          </CardTitle>
          <p className="mb-3 text-xs text-slate-500">
            Everything below was added during {latest}, so it is absent from the {previous ?? 'earlier'} dataset —
            these are the differences a returning student or teacher should know about.
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-600">Subjects added in {latest}</p>
              {subjectsAdded.length ? (
                <ul className="space-y-1 text-sm">
                  {subjectsAdded.map((s) => (
                    <li key={s.name} className="rounded-lg bg-emerald-50 px-3 py-1.5 font-medium text-emerald-900">+ {s.name}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">None.</p>
              )}
              <p className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-rose-600">Subjects removed since {previous}</p>
              {subjectsRemoved.length ? (
                <ul className="space-y-1 text-sm">
                  {subjectsRemoved.map((s) => (
                    <li key={s.name} className="rounded-lg bg-rose-50 px-3 py-1.5 font-medium text-rose-900">− {s.name}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">None.</p>
              )}
              <p className="mt-3 text-xs text-slate-500">
                {subjectsUnchanged.length} subject{subjectsUnchanged.length === 1 ? '' : 's'} unchanged (offered in both years).
              </p>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Chapters, topics &amp; documents added in {latest}</p>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full min-w-[380px]">
                  <thead>
                    <tr>
                      <Th>Kind</Th>
                      <Th>Title</Th>
                      <Th>Added on</Th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {latestItems.map((a, i) => (
                      <tr key={`${a.kind}-${i}`}>
                        <Td className="whitespace-nowrap text-slate-600">{a.kind}</Td>
                        <Td className="font-medium">{a.title}</Td>
                        <Td className="whitespace-nowrap text-slate-500">{formatDate(a.createdAt)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {latestItems.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">Nothing new ingested in {latest} yet.</p>
              ) : null}
              <p className="mt-3 text-xs text-slate-400">
                Title edits and archives are not year-diffable here — every change is traceable in the audit log
                (curriculum.upsert / archived entries record what changed and when).
              </p>
            </div>
          </div>
        </Card>
      ) : null}
    </>
  )
}
