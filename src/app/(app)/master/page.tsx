import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { Badge, Card, CardTitle, PageHeader, StatCard } from '@/components/ui'
import { setOpenAccess } from '@/actions/master-actions'
import { ollamaHealth } from '@/lib/ai/ollama'

export const metadata = { title: 'Platform overview' }

export default async function MasterHome() {
  await requireRole('master_admin')
  const admin = createAdminClient()

  const [{ data: schools }, { data: users }, { data: subjects }, { data: docs }, { data: chunks }, { data: platform }, health] =
    await Promise.all([
      admin.from('schools').select('id, status'),
      admin.from('profiles').select('id, role, status, independent'),
      admin.from('subjects').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      admin.from('documents').select('id, status'),
      admin.from('chunks').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
      admin
        .from('platform_settings')
        .select('open_access_enabled, open_school_id, schools(name, status)')
        .eq('id', 1)
        .maybeSingle(),
      ollamaHealth(2500)
    ])

  const activeSchools = (schools ?? []).filter((s) => s.status === 'active').length
  const suspended = (schools ?? []).length - activeSchools
  const byRole = (r: string) => (users ?? []).filter((u) => u.role === r && u.status === 'active').length
  const indexedDocs = (docs ?? []).filter((d) => d.status === 'indexed').length
  const rejectedDocs = (docs ?? []).filter((d) => d.status === 'rejected').length
  const inPipeline = (docs ?? []).filter((d) => ['uploaded', 'extracted'].includes(d.status)).length

  return (
    <>
      <PageHeader title="Platform overview" subtitle="All schools, curriculum and the retrieval index." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Schools" value={`${activeSchools} active`} hint={suspended > 0 ? `${suspended} suspended` : 'none suspended'} />
        <StatCard label="Students" value={byRole('student')} />
        <StatCard label="Teachers" value={byRole('teacher')} />
        <StatCard label="School admins" value={byRole('school_admin')} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active subjects" value={subjects?.length ?? 0} hint="master curriculum" />
        <StatCard label="Documents" value={docs?.length ?? 0} hint={`${indexedDocs} indexed · ${inPipeline} in pipeline${rejectedDocs ? ` · ${rejectedDocs} rejected` : ''}`} />
        <StatCard label="Search chunks" value={chunks?.length ?? 0} hint="textbook/PYQ/notes passages" />
        <StatCard
          label="AI backend (local)"
          value={health.ok ? 'Online' : 'Offline'}
          hint={health.ok ? `Ollama reachable · ${health.models.length} model(s) — no cloud fallback` : 'Ollama not reachable — flows use grounded fallbacks, no cloud fallback'}
        />
      </div>

      <Card className="mt-6">
        <CardTitle
          right={
            <Badge tone={platform?.open_access_enabled ? 'green' : 'amber'}>
              {platform?.open_access_enabled ? 'Open access is ON' : 'Open access is OFF'}
            </Badge>
          }
        >
          Independent (open-access) learning
        </CardTitle>
        <p className="text-sm text-slate-600">
          Independent learners sign up without a school and study through the open-access section —{' '}
          <strong>{(platform?.schools as unknown as { name: string } | null)?.name ?? 'not configured'}</strong>. Its
          class sections and subjects define what they can study.
        </p>
        <p className="mt-2 text-sm font-medium text-stone-700">
          {platform?.open_access_enabled
            ? 'Right now: independent signups are open at /signup?mode=independent.'
            : 'Right now: independent signups are closed. Existing independent accounts keep working.'}
        </p>
        <div className="mt-3">
          <ActionForm action={setOpenAccess} submitLabel={platform?.open_access_enabled ? 'Turn off open access' : 'Turn on open access'}>
            <input type="hidden" name="enabled" value={platform?.open_access_enabled ? '0' : '1'} />
          </ActionForm>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          One switch shows the current state and offers only the one meaningful action. Changes are recorded in the audit log.
        </p>
      </Card>

      <Card className="mt-6">
        <CardTitle>Reminders</CardTitle>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>Curriculum changes and school suspensions are recorded in the audit log.</li>
          <li>Master-admin accounts are provisioned with the <code>npm run master:admin</code> script — never via public signup.</li>
          <li>Documents must be extracted, reviewed page-by-page, and approved before students&apos; tutor can cite them.</li>
          <li>Keep <code>SUPABASE_SERVICE_ROLE_KEY</code> server-side only; rotate keys if they ever appear in logs.</li>
        </ul>
      </Card>
    </>
  )
}
