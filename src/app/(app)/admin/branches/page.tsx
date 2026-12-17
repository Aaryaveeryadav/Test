import { requireRole } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { setBranchStatus, upsertBranch } from '@/actions/admin-actions'

export const metadata = { title: 'Branches' }

export default async function BranchesPage() {
  const profile = await requireRole('school_admin')
  const admin = createAdminClient()
  const { data: branches } = await admin
    .from('branches')
    .select('id, name, address, status, created_at, school_classes(count)')
    .eq('school_id', profile.school_id)
    .order('created_at')

  return (
    <>
      <PageHeader
        title="Branches"
        subtitle="A school can run several branches, and each branch or class can follow a different education board. The board is chosen per class section — one board per section per academic year."
      />

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Card>
          <CardTitle>Add a branch</CardTitle>
          <ActionForm action={upsertBranch} submitLabel="Create branch">
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="branch_name">
                  Branch name <span className="text-rose-600">*</span>
                </label>
                <input id="branch_name" name="name" required maxLength={80} className="input" placeholder="e.g. Arera Colony campus" />
              </div>
              <div>
                <label className="label" htmlFor="branch_address">
                  Address (optional)
                </label>
                <input id="branch_address" name="address" maxLength={200} className="input" />
              </div>
            </div>
          </ActionForm>
        </Card>

        <Card>
          <CardTitle right={<Badge tone="slate">{branches?.length ?? 0}</Badge>}>Your branches</CardTitle>
          {(branches ?? []).length === 0 ? (
            <EmptyState title="No branches yet" hint="Create your first branch — new class sections need one." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead>
                  <tr>
                    <th className="th">Branch</th>
                    <th className="th">Sections</th>
                    <th className="th">Status</th>
                    <th className="th">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(branches ?? []).map((b) => (
                    <tr key={b.id} className={b.status === 'archived' ? 'opacity-60' : ''}>
                      <td className="td font-medium">
                        {b.name}
                        {b.address ? <span className="block text-xs text-slate-400">{b.address}</span> : null}
                      </td>
                      <td className="td">{(b.school_classes as unknown as { count: number }[] | null)?.[0]?.count ?? 0}</td>
                      <td className="td">
                        <Badge tone={b.status === 'active' ? 'green' : 'amber'}>{b.status}</Badge>
                      </td>
                      <td className="td">
                        <div className="flex flex-wrap items-center gap-3">
                          <a href="/admin/classes" className="text-xs font-semibold text-stone-500 hover:text-rose-600">
                            Sections →
                          </a>
                          <ActionForm
                            action={setBranchStatus}
                            submitLabel={b.status === 'archived' ? 'Restore' : 'Archive'}
                            className="inline"
                          >
                            <input type="hidden" name="branch_id" value={b.id} />
                            <input type="hidden" name="archived" value={b.status === 'archived' ? '0' : '1'} />
                          </ActionForm>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
