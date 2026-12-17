import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { Card, CardTitle, PageHeader, StatCard, Th, Td } from '@/components/ui'
import { formatDate } from '@/lib/utils'

export const metadata = { title: 'People' }

const ROLE_LABEL: Record<string, string> = {
  master_admin: 'Master admin',
  school_admin: 'School admin',
  teacher: 'Teacher',
  student: 'Student'
}

/**
 * Master-admin view of every account on the platform — all roles, all schools,
 * one table. Read-only: staff management happens inside each school by its own
 * admins; this page exists so the master can see every detail.
 */
export default async function MasterPeoplePage() {
  const profile = await requireRole('master_admin')
  const admin = createAdminClient()

  const [{ data: people }, { data: schools }] = await Promise.all([
    admin
      .from('profiles')
      .select('id, email, full_name, role, status, created_at, schools(name)')
      .order('created_at', { ascending: false })
      .limit(1000),
    admin.from('schools').select('id, name, status').order('name')
  ])

  const rows = (people ?? []).map((p) => ({
    id: p.id,
    email: p.email,
    fullName: p.full_name,
    role: p.role as string,
    status: p.status as string,
    createdAt: p.created_at as string,
    school: (p.schools as unknown as { name: string } | null)?.name ?? '—'
  }))

  const count = (role: string) => rows.filter((r) => r.role === role).length
  const schoolCount = (schools ?? []).length

  return (
    <>
      <PageHeader
        title="People"
        subtitle={`Every account on the platform — ${rows.length} across ${schoolCount} schools. Master admin has full visibility; day-to-day staff management stays with each school's admin.`}
      />

      <div className="grid gap-4 sm:grid-cols-5">
        <StatCard label="Schools" value={schoolCount} />
        <StatCard label="Students" value={count('student')} />
        <StatCard label="Teachers" value={count('teacher')} />
        <StatCard label="School admins" value={count('school_admin')} />
        <StatCard label="Master admins" value={count('master_admin')} />
      </div>

      <Card className="mt-6">
        <CardTitle>All accounts</CardTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Email</Th>
                <Th>Role</Th>
                <Th>School</Th>
                <Th>Status</Th>
                <Th>Joined</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td className="font-medium">{r.fullName}</Td>
                  <Td className="text-slate-600">{r.email}</Td>
                  <Td>{ROLE_LABEL[r.role] ?? r.role}</Td>
                  <Td className="text-slate-600">{r.school}</Td>
                  <Td>
                    <span
                      className={
                        r.status === 'active'
                          ? 'rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800'
                          : 'rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800'
                      }
                    >
                      {r.status}
                    </span>
                  </Td>
                  <Td className="text-slate-500">{formatDate(r.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? <p className="mt-2 text-sm text-slate-500">No accounts yet.</p> : null}
      </Card>
    </>
  )
}
