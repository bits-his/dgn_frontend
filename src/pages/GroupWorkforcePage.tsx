import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HardHat, Plus, Search, Users } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ROLE_OPTIONS, rolesForDirectory } from '@/lib/menuAccess'

type WorkforceMember = {
  id: number
  organizationId: number
  factoryName: string
  employeeCode: string
  firstname: string
  lastname: string
  name: string
  phone: string | null
  roleType: string
  payType: string
  payRate: number
  isActive: boolean
  access?: { userId?: number; email?: string | null } | null
}

type WorkforceData = {
  factories: Array<{ id: number; name: string; factoryType: string }>
  employees: WorkforceMember[]
}

const ROLE_LABEL = new Map<string, string>(ROLE_OPTIONS.map((r) => [r.code, r.label]))

const PAY_LABEL: Record<string, string> = {
  MONTHLY: 'Monthly',
  WEEKLY: 'Weekly',
  BIWEEKLY: 'Bi-weekly',
  DAILY: 'Daily',
  HOURLY: 'Hourly',
  PIECE_RATE: 'Per piece',
  PER_KG: 'Per kg',
}

function initials(first?: string, last?: string) {
  return `${(first || '').trim()[0] || ''}${(last || '').trim()[0] || ''}`.toUpperCase() || '?'
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

export function GroupWorkforcePage({ directory = 'staff' }: { directory?: 'staff' | 'operators' }) {
  const qc = useQueryClient()
  const isOperators = directory === 'operators'
  const listPath = isOperators ? '/group/directory/operators' : '/group/staff'
  const [filterOrgId, setFilterOrgId] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)

  const q = useQuery({
    queryKey: ['group-employees', directory, showInactive],
    queryFn: async () => {
      const { data } = await api.get('/group/employees', {
        params: { directory, activeOnly: showInactive ? 'false' : 'true' },
      })
      return data.data as WorkforceData
    },
  })

  const toggleActive = useMutation({
    mutationFn: async ({
      organizationId,
      id,
      isActive,
    }: {
      organizationId: number
      id: number
      isActive: boolean
    }) => {
      await api.patch(`/group/employees/${organizationId}/${id}`, { isActive })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['group-employees'] })
      await qc.invalidateQueries({ queryKey: ['group-people'] })
    },
  })

  const factories = q.data?.factories || []
  const allPeople = q.data?.employees || []
  const roleOptions = rolesForDirectory(directory)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return allPeople.filter((u) => {
      if (filterOrgId !== 'all' && String(u.organizationId) !== filterOrgId) return false
      if (roleFilter !== 'all' && u.roleType !== roleFilter) return false
      if (term) {
        const hay = `${u.name} ${u.employeeCode} ${u.phone || ''} ${u.factoryName} ${u.roleType}`.toLowerCase()
        if (!hay.includes(term)) return false
      }
      return true
    })
  }, [allPeople, filterOrgId, roleFilter, search])

  const counts = useMemo(() => {
    const byFactory = new Map<number, number>()
    let active = 0
    for (const u of allPeople) {
      byFactory.set(u.organizationId, (byFactory.get(u.organizationId) || 0) + 1)
      if (u.isActive) active += 1
    }
    return { total: allPeople.length, active, inactive: allPeople.length - active, byFactory }
  }, [allPeople])

  const showFactoryCol = filterOrgId === 'all'
  const addHref =
    filterOrgId !== 'all' ? `${listPath}/new?factory=${filterOrgId}` : `${listPath}/new`
  const EmptyIcon = isOperators ? HardHat : Users

  return (
    <PageLayout
      title={isOperators ? 'Operators' : 'Staff'}
      description={
        isOperators
          ? 'Floor operators and helpers across every sub-factory.'
          : 'Staff workforce across every sub-factory. Operators and helpers are listed under Operators.'
      }
      actions={
        <div className="flex items-center gap-2">
          <Select value={filterOrgId} onValueChange={setFilterOrgId}>
            <SelectTrigger className="h-8 w-[160px] sm:w-[200px] bg-white text-xs font-medium">
              <SelectValue placeholder="All factories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All factories ({counts.total})
              </SelectItem>
              {factories
                .filter((f) => f.factoryType !== 'GROUP')
                .map((f) => (
                  <SelectItem key={f.id} value={String(f.id)} className="text-xs">
                    {f.name} ({counts.byFactory.get(f.id) || 0})
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {!isOperators && (
            <Button size="sm" variant="outline" className="h-8 shrink-0 px-3 text-xs font-semibold" asChild>
              <Link to="/group/staff">Logins &amp; access</Link>
            </Button>
          )}
          <Button size="sm" className="h-8 shrink-0 gap-1.5 px-3 text-xs font-semibold" asChild>
            <Link to={addHref}>
              <Plus className="size-3.5" />
              {isOperators ? 'Add operator' : 'Add staff'}
            </Link>
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        <div className="grid grid-cols-3 divide-x divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</span>
            <span className="text-sm font-bold tabular-nums text-slate-900">{counts.total}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Active</span>
            <span className="text-sm font-bold tabular-nums text-emerald-700">{counts.active}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Inactive</span>
            <span className="text-sm font-bold tabular-nums text-slate-500">{counts.inactive}</span>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, or factory…"
              className="h-8 pl-8 text-xs"
            />
          </div>
          <div className="w-full sm:w-44">
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                {roleOptions.map((r) => (
                  <SelectItem key={r.code} value={r.code}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            Show inactive
          </label>
        </div>

        {q.isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
            <EmptyIcon className="mx-auto size-7 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              No matching {isOperators ? 'operators' : 'staff'} found
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Try clearing filters or add someone to a sub-factory.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="divide-y divide-slate-100 md:hidden">
              {filtered.map((u) => (
                <div key={`${u.organizationId}-${u.id}`} className="flex items-start gap-2.5 px-3 py-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                    {initials(u.firstname, u.lastname)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">{u.name}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {u.employeeCode}
                          {u.factoryName ? ` · ${u.factoryName}` : ''}
                          {u.phone ? ` · ${u.phone}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {u.access?.userId && (
                          <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" asChild>
                            <Link to={`/group/staff/${u.access.userId}`}>Access</Link>
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" asChild>
                          <Link to={`${listPath}/${u.organizationId}/${u.id}`}>Edit</Link>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px]"
                          disabled={toggleActive.isPending}
                          onClick={() =>
                            toggleActive.mutate({
                              organizationId: u.organizationId,
                              id: u.id,
                              isActive: !u.isActive,
                            })
                          }
                        >
                          {u.isActive ? 'Disable' : 'Enable'}
                        </Button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {ROLE_LABEL.get(u.roleType) || u.roleType}
                      </span>
                      {showFactoryCol && (
                        <span className="text-[10px] font-medium text-slate-600">{u.factoryName}</span>
                      )}
                      <span className="text-[10px] text-slate-500">
                        {PAY_LABEL[u.payType] || u.payType} · {money(u.payRate)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <table className="hidden w-full text-left text-xs md:table">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">Person</th>
                  {showFactoryCol && <th className="px-3 py-2">Factory</th>}
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Pay</th>
                  <th className="px-4 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((u) => (
                  <tr key={`${u.organizationId}-${u.id}`} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                          {initials(u.firstname, u.lastname)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{u.name}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {u.employeeCode}
                            {u.access?.email ? ` · ${u.access.email}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    {showFactoryCol && (
                      <td className="px-3 py-2 text-[11px] font-medium text-slate-700">{u.factoryName}</td>
                    )}
                    <td className="px-3 py-2">
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {ROLE_LABEL.get(u.roleType) || u.roleType}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-600">
                      {PAY_LABEL[u.payType] || u.payType} · {money(u.payRate)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`mr-1 inline-flex items-center gap-1 text-[11px] font-semibold ${
                            u.isActive ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          <span className={`size-1.5 rounded-full ${u.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                        {u.access?.userId && (
                          <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" asChild>
                            <Link to={`/group/staff/${u.access.userId}`}>Access</Link>
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" asChild>
                          <Link to={`${listPath}/${u.organizationId}/${u.id}`}>Edit</Link>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          disabled={toggleActive.isPending}
                          onClick={() =>
                            toggleActive.mutate({
                              organizationId: u.organizationId,
                              id: u.id,
                              isActive: !u.isActive,
                            })
                          }
                        >
                          {u.isActive ? 'Disable' : 'Enable'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageLayout>
  )
}
