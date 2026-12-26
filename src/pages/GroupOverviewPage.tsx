import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Building2, Factory, Layers, Package, Users, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'
import { setActiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'

type GroupFactoryCard = {
  id: number
  name: string
  slug: string
  logoUrl?: string | null
  factoryType: string
  isActive: boolean
  currency?: string
  metrics: {
    salesCount: number
    salesRevenue: number
    batchCount: number
    userCount: number
    stockKg: number
  }
}

type GroupOverviewData = {
  group: { id: number; name: string; slug: string; currency?: string } | null
  totals: {
    factoryCount: number
    salesRevenue: number
    stockKg: number
    batchCount: number
    userCount: number
  }
  factories: GroupFactoryCard[]
}

const TYPE_LABELS: Record<string, string> = {
  FULL: 'Full factory',
  GROUP: 'Parent group',
  RECYCLING: 'Recycling',
  WASH_ONLY: 'Wash / Sieve branch',
  PRODUCTION: 'Production',
}

function money(val: number, currency = 'NGN') {
  return `${currency} ${Number(val || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
}

export function GroupOverviewPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)

  const overview = useQuery({
    queryKey: ['group-overview'],
    queryFn: async () => {
      const { data } = await api.get('/group/overview')
      return data.data as GroupOverviewData
    },
  })

  const openFactory = async (factory: GroupFactoryCard) => {
    setActiveOrgId(factory.id)
    try {
      await useAuthStore.getState().refreshSession()
    } catch {
      // Fallback: reload will pick up the active org header
    }
    await qc.invalidateQueries()
    navigate('/')
  }

  const data = overview.data
  const currency = data?.group?.currency || user?.organization?.currency || 'NGN'

  return (
    <PageLayout
      title={data?.group?.name || 'Group Overview'}
      description="Combined summary across all sub-factories. Select any factory to open its live operations."
    >
      {overview.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
          ))}
        </div>
      ) : overview.isError || !data ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Could not load group overview. Make sure your account belongs to a parent group or has access to multiple factories.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Building2} label="Sub-factories" value={String(data.totals.factoryCount)} />
            <StatCard icon={Wallet} label="Combined sales" value={money(data.totals.salesRevenue, currency)} />
            <StatCard icon={Package} label="Total stock on hand" value={`${Number(data.totals.stockKg || 0).toLocaleString()} kg`} />
            <StatCard icon={Users} label="Active users" value={String(data.totals.userCount)} />
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Sub-factories</h2>
              <span className="text-xs text-slate-500">{data.factories.length} connected</span>
            </div>

            {data.factories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <Factory className="mx-auto size-8 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">No sub-factories linked yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Link recycling, wash/sieve, or production factories to this parent group in Platform Admin.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.factories.map((factory) => (
                  <div
                    key={factory.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <BrandMark
                            size={40}
                            src={factory.logoUrl}
                            alt={factory.name}
                            className="rounded-lg border border-slate-200 bg-white"
                          />
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900">{factory.name}</h3>
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                              <Layers className="size-3" />
                              {TYPE_LABELS[factory.factoryType] || factory.factoryType}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            factory.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {factory.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs">
                        <div>
                          <p className="text-slate-500">Sales</p>
                          <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                            {money(factory.metrics.salesRevenue, factory.currency || currency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Stock</p>
                          <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                            {Number(factory.metrics.stockKg || 0).toLocaleString()} kg
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Batches</p>
                          <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                            {factory.metrics.batchCount}
                          </p>
                        </div>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-4 w-full justify-between"
                      onClick={() => openFactory(factory)}
                    >
                      Open factory
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </PageLayout>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2
  label: string
  value: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Icon className="size-4 text-slate-400" />
        {label}
      </div>
      <p className="mt-2 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
    </div>
  )
}
