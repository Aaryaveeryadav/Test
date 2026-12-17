import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { Card, CardTitle, PageHeader, StatCard } from '@/components/ui'
import { updateSchoolSettings } from '@/actions/admin-actions'

export const metadata = { title: 'School overview' }

export default async function AdminHome() {
  const profile = await requireRole('school_admin')
  const admin = createAdminClient()

  const [{ data: users }, { data: classes }, { data: pending }, { data: school }] = await Promise.all([
    admin.from('profiles').select('id, role, status').eq('school_id', profile.school_id),
    admin.from('school_classes').select('id', { count: 'exact', head: true }).eq('school_id', profile.school_id),
    admin.from('signup_requests').select('id', { count: 'exact', head: true }).eq('school_id', profile.school_id).eq('status', 'pending'),
    admin.from('schools').select('name, status, settings').eq('id', profile.school_id).maybeSingle()
  ])

  const students = (users ?? []).filter((u) => u.role === 'student').length
  const teachers = (users ?? []).filter((u) => u.role === 'teacher').length
  const inactive = (users ?? []).filter((u) => u.status !== 'active').length
  const settings = (school?.settings ?? {}) as { retention_days?: number; mastery_threshold?: number; quiz_question_count?: number }

  return (
    <>
      <PageHeader title={school?.name ?? 'School overview'} subtitle="Your school's people and structure at a glance.">
        {school?.status === 'suspended' ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
            This school is currently suspended by the platform administrator — staff and students cannot sign in.
          </p>
        ) : null}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Students" value={students} hint={`${inactive} inactive accounts`} />
        <StatCard label="Teachers" value={teachers} />
        <StatCard label="Class sections" value={classes?.length ?? 0} />
        <StatCard label="Pending requests" value={pending?.length ?? 0} hint="waiting for your approval" />
      </div>

      <Card className="mt-6">
        <CardTitle>Mastery &amp; retention settings</CardTitle>
        <p className="mb-3 text-xs text-slate-500">
          The AI tutor moves a student from easy → medium → hard, quizzing at every level. These rules decide when a
          level is passed and when chats are cleaned up. Changes are recorded in the audit log.
        </p>
        <ActionForm action={updateSchoolSettings} submitLabel="Save settings">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="mastery_threshold">
                Mastery score (%)
              </label>
              <input
                id="mastery_threshold"
                name="mastery_threshold"
                type="number"
                min={30}
                max={100}
                defaultValue={settings.mastery_threshold ?? 70}
                className="input"
              />
              <p className="mt-1 text-xs text-slate-400">Quiz score needed to pass each level (30–100).</p>
            </div>
            <div>
              <label className="label" htmlFor="quiz_question_count">
                Questions per quiz
              </label>
              <input
                id="quiz_question_count"
                name="quiz_question_count"
                type="number"
                min={2}
                max={10}
                defaultValue={settings.quiz_question_count ?? 3}
                className="input"
              />
              <p className="mt-1 text-xs text-slate-400">How many questions per level check (2–10).</p>
            </div>
            <div>
              <label className="label" htmlFor="retention_days">
                Chat retention (days)
              </label>
              <input
                id="retention_days"
                name="retention_days"
                type="number"
                min={7}
                max={365}
                defaultValue={settings.retention_days ?? 90}
                className="input"
              />
              <p className="mt-1 text-xs text-slate-400">Tutor chats auto-delete after this window (7–365).</p>
            </div>
          </div>
        </ActionForm>
      </Card>
    </>
  )
}
