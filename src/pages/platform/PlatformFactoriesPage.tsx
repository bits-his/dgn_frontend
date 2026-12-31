import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { LogIn } from 'lucide-react'
import { api } from '@/lib/api'
import { EnterFactoryDialog, type EnterFactoryTarget } from './EnterFactoryDialog'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import CustomTable1 from '@/components/CustomTable1'
import { BrandMark } from '@/components/BrandMark'
import { BillingPill, StatusPill } from './status'
import { money, type FactoryRow } from './types'
import { factoryHostLabel } from '@/lib/tenantHost'

export function PlatformFactoriesPage() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatusFilter] = useState('all')
  const [billing, setBilling] = useState('all')
  const [plan, setPlan] = useState('all')
  const [enterTarget, setEnterTarget] = useState<EnterFactoryTarget>(null)

  const factoriesQuery = useQuery({
    queryKey: ['platform-factories'],
    queryFn: async () => {
      const { data } = await api.get('/platform/organizations')
      return data.data as FactoryRow[]
    },
  })

  const setStatus = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      await api.patch(`/platform/organizations/${id}/status`, { isActive })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platform-factories'] })
      await qc.invalidateQueries({ queryKey: ['platform-overview'] })
    },
  })

  const allFactories = factoriesQuery.data || []
  const factories = allFactories.filter((f) => !f.parentId)
  const plans = Array.from(new Set(factories.map((factory) => factory.plan?.name).filter(Boolean))) as string[]
  const activeCount = factories.filter((factory) => factory.isActive).length
  const unpaidCount = factories.filter((factory) => !factory.billing?.paid).length
  const suspendedCount = factories.filter((factory) => !factory.isActive).length

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return factories.filter((factory) => {
      const haystack = `${factory.name} ${factory.slug} ${factory.admin?.email || ''} ${factory.city || ''}`.toLowerCase()
      if (term && !haystack.includes(term)) return false
      if (status === 'active' && !factory.isActive) return false
      if (status === 'suspended' && factory.isActive) return false
      if (billing === 'paid' && !factory.billing?.paid) return false
      if (billing === 'unpaid' && factory.billing?.paid) return false
      if (plan !== 'all' && factory.plan?.name !== plan) return false
      return true
    })
  }, [factories, search, status, billing, plan])

  const columns = useMemo<ColumnDef<FactoryRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Factory',
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5 min-w-0">
            {row.original.logoUrl ? (
              <BrandMark size={32} src={row.original.logoUrl} alt={row.original.name} className="rounded-lg border border-slate-200 bg-white" />
            ) : (
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                {row.original.name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <Link to={`/platform/factories/${row.original.id}`} className="block truncate font-semibold hover:underline">
                {row.original.name}
              </Link>
              <p className="truncate text-xs text-zinc-500">
                {factoryHostLabel(row.original.slug)}
                {row.original.factoryType === 'GROUP'
                  ? ` · ${row.original.childCount || 0} sub-${(row.original.childCount || 0) === 1 ? 'factory' : 'factories'}`
                  : ''}
              </p>
            </div>
          </div>
        ),
      },
      {
        id: 'admin',
        header: 'Admin',
        cell: ({ row }) => row.original.admin?.email || '—',
      },
      {
        id: 'plan',
        header: 'Plan',
        cell: ({ row }) => row.original.plan?.name || '—',
      },
      {
        id: 'billing',
        header: 'Billing',
        cell: ({ row }) => (
          <div>
            <BillingPill factory={row.original} />
            <p className="mt-1 text-xs text-zinc-500">
              {money(row.original.billing?.amount || 0, row.original.currency || 'NGN')}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusPill active={row.original.isActive} />,
      },
      {
        id: 'users',
        header: 'Users',
        cell: ({ row }) => row.original.counts?.users ?? 0,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-1.5">
            {row.original.isActive ? (
              <Button
                size="sm"
                variant="outline"
                className="gap-1"
                onClick={() =>
                  setEnterTarget({ id: row.original.id, name: row.original.name, slug: row.original.slug })
                }
              >
                <LogIn className="size-3.5" />
                Enter
              </Button>
            ) : null}
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/factories/${row.original.id}`}>Edit</Link>
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <PageLayout
      title="Factories"
      actions={
        <Button size="sm" asChild>
          <Link to="/platform/factories/new">Create factory</Link>
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-xs font-medium text-slate-700">Factories</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{factories.length}</p>
        </div>
        <div className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-2">
          <p className="text-xs font-medium text-teal-800">Active</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-teal-950">{activeCount}</p>
        </div>
        <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2">
          <p className="text-xs font-medium text-amber-800">Unpaid</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-amber-950">{unpaidCount}</p>
        </div>
        <div className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2">
          <p className="text-xs font-medium text-rose-800">Suspended</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-rose-950">{suspendedCount}</p>
        </div>
      </div>

      <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input placeholder="Search factory, admin, city" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Filter value={status} onChange={setStatusFilter} options={[['all', 'All statuses'], ['active', 'Active'], ['suspended', 'Suspended']]} />
        <Filter value={billing} onChange={setBilling} options={[['all', 'All billing'], ['paid', 'Paid'], ['unpaid', 'Unpaid']]} />
        <Filter value={plan} onChange={setPlan} options={[['all', 'All plans'], ...plans.map((name) => [name, name] as [string, string])]} />
      </div>

      {factoriesQuery.isError ? (
        <p className="px-1 py-6 text-sm text-red-600">Could not load factories.</p>
      ) : factoriesQuery.isLoading ? (
        <p className="py-4 text-sm text-zinc-500">Loading…</p>
      ) : (
        <>
          <div className="grid gap-2 md:hidden">
            {rows.length === 0 ? (
              <p className="rounded-lg border border-[var(--line)] bg-white px-3 py-4 text-sm text-zinc-500">No factories match this view.</p>
            ) : rows.map((factory) => (
              <article
                key={factory.id}
                className={`rounded-lg border px-3 py-3 ${
                  factory.billing?.label === 'Complimentary'
                    ? 'border-sky-100 bg-sky-50/60'
                    : factory.isActive
                      ? 'border-teal-100 bg-teal-50/50'
                      : 'border-rose-100 bg-rose-50/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {factory.logoUrl ? (
                    <BrandMark size={32} src={factory.logoUrl} alt={factory.name} className="rounded-lg border border-slate-200 bg-white" />
                  ) : (
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                      {factory.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/platform/factories/${factory.id}`} className="truncate text-sm font-semibold hover:underline">
                        {factory.name}
                      </Link>
                      <BillingPill factory={factory} />
                      <StatusPill active={factory.isActive} />
                    </div>
                    <p className="truncate text-xs text-slate-600">{factoryHostLabel(factory.slug)}</p>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  {factory.plan?.name || 'No plan'} · {money(factory.billing?.amount || 0, factory.currency || 'NGN')} · {factory.counts?.users ?? 0} {(factory.counts?.users ?? 0) === 1 ? 'user' : 'users'}
                </p>
                <p className="text-xs text-slate-600">{factory.admin?.email || 'No admin'} · {factoryHostLabel(factory.slug)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {factory.isActive ? (
                    <Button
                      size="sm"
                      className="gap-1"
                      onClick={() => setEnterTarget({ id: factory.id, name: factory.name, slug: factory.slug })}
                    >
                      <LogIn className="size-3.5" />
                      Enter
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/platform/factories/${factory.id}`}>Edit</Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/platform/billing/subscriptions/${factory.id}`}>Subscription</Link>
                  </Button>
                  {factory.slug !== 'dgn' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id: factory.id, isActive: !factory.isActive })}
                    >
                      {factory.isActive ? 'Suspend' : 'Reactivate'}
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
          <div className="hidden md:block">
            <CustomTable1 data={rows} columns={columns} loading={factoriesQuery.isLoading} />
          </div>
        </>
      )}
      <EnterFactoryDialog factory={enterTarget} onClose={() => setEnterTarget(null)} />
    </PageLayout>
  )
}

function Filter({
  value,
  onChange,
  options,
}: {
  value: string
  onChange: (value: string) => void
  options: Array<[string, string]>
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([id, label]) => (
          <SelectItem key={id} value={id}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

