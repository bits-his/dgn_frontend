import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BarChart2,
  Building2,
  Factory,
  Package,
  Receipt,
  Users,
  Wallet,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { PageLayout } from '@/components/PageLayout'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'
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
    cogs?: number
    grossProfit?: number
    receivables: number
    expenses: number
    profit: number
    batchCount: number
    openBatches: number
    userCount: number
    stockKg: number
    scrapKg: number
    activeAlerts: number
  }
}

type GroupOverviewData = {
  group: { id: number; name: string; slug: string; currency?: string } | null
  totals: {
    factoryCount: number
    salesRevenue: number
    cogs?: number
    grossProfit?: number
    interCompanyElimination: number
    interCompanyTransfers?: number
    netRevenue: number
    expenses: number
    profit: number
    receivables: number
    stockKg: number
    scrapKg: number
    batchCount: number
    openBatches: number
    userCount: number
    activeAlerts: number
    pendingOrders: number
  }
  factories: GroupFactoryCard[]
}

const TYPE_LABELS: Record<string, string> = {
  FULL: 'Full factory',
  GROUP: 'Parent group',
  RECYCLING: 'Recycling',
  WASH_ONLY: 'Wash / Sieve',
  PRODUCTION: 'Production',
}

export function GroupOverviewPage() {
  const user = useAuthStore((s) => s.user)

  const overview = useQuery({
    queryKey: ['group-overview'],
    queryFn: async () => {
      const { data } = await api.get('/group/overview')
      return data.data as GroupOverviewData
    },
  })

  const data = overview.data
  const currency = data?.group?.currency || user?.organization?.currency || 'NGN'
  const t = data?.totals

  const chartData = (data?.factories || []).map((f) => ({
    name: f.name.length > 18 ? `${f.name.slice(0, 16)}…` : f.name,
    Revenue: Math.round(f.metrics.salesRevenue || 0),
    Expenses: Math.round(f.metrics.expenses || 0),
  }))

  const hasAttention = Boolean(
    t && (t.pendingOrders > 0 || t.activeAlerts > 0 || t.receivables > 0),
  )

  return (
    <PageLayout
      title={data?.group?.name || 'Group Overview'}
      description="Consolidated performance, stock, and live operations across your factories."
      actions={
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" asChild>
            <Link to="/group/reports">
              <BarChart2 className="size-3.5" />
              Reports
            </Link>
          </Button>
          <Button size="sm" className="h-8 gap-1.5 text-xs" asChild>
            <Link to="/group/staff">
              <Users className="size-3.5" />
              Staff
            </Link>
          </Button>
        </div>
      }
    >
      {overview.isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        </div>
      ) : overview.isError || !data || !t ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          Could not load group overview. Confirm this account belongs to a parent group company and try refreshing.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Executive KPI strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            <KpiTile
              label="Sales revenue"
              value={formatMoney(t.netRevenue, currency, { maximumFractionDigits: 0 })}
              sub={(t.interCompanyTransfers || 0) > 0
                ? `Internal transfers ${formatMoney(t.interCompanyTransfers || 0, currency, { maximumFractionDigits: 0 })}`
                : `${t.factoryCount} factories`}
              icon={Wallet}
            />
            <KpiTile
              label="Expenses"
              value={formatMoney(t.expenses, currency, { maximumFractionDigits: 0 })}
              sub={t.cogs ? `COGS ${formatMoney(t.cogs, currency, { maximumFractionDigits: 0 })}` : 'Approved & paid'}
              icon={Receipt}
            />
            <KpiTile
              label="Net profit"
              value={formatMoney(t.profit, currency, { maximumFractionDigits: 0 })}
              sub={t.netRevenue > 0 ? `${((t.profit / t.netRevenue) * 100).toFixed(1)}% margin` : '—'}
              tone={t.profit < 0 ? 'bad' : t.profit > 0 ? 'good' : 'neutral'}
            />
            <KpiTile
              label="Receivables"
              value={formatMoney(t.receivables, currency, { maximumFractionDigits: 0 })}
              sub="Unpaid customer bills"
              tone={t.receivables > 0 ? 'warn' : 'neutral'}
            />
            <KpiTile
              label="Stock on hand"
              value={`${Number(t.stockKg || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} kg`}
              sub={`${t.openBatches} open batches`}
              icon={Package}
            />
            <KpiTile
              label="Team"
              value={String(t.userCount)}
              sub={t.scrapKg > 0 ? `${Number(t.scrapKg).toLocaleString(undefined, { maximumFractionDigits: 0 })} kg scrap bought` : `${t.factoryCount} sites`}
              icon={Users}
            />
          </div>

          {/* Actionable attention strip */}
          {hasAttention && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="size-3.5 text-amber-700" />
                Needs attention
              </span>
              {t.pendingOrders > 0 && (
                <Link
                  to="/group/orders"
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 py-0.5 font-medium text-amber-950 transition hover:bg-amber-100"
                >
                  <ArrowLeftRight className="size-3" />
                  {t.pendingOrders} pending factory order{t.pendingOrders === 1 ? '' : 's'}
                </Link>
              )}
              {t.activeAlerts > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-2.5 py-0.5 font-medium text-red-800">
                  {t.activeAlerts} open factory alert{t.activeAlerts === 1 ? '' : 's'}
                </span>
              )}
              {t.receivables > 0 && (
                <Link
                  to="/group/reports"
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 py-0.5 font-medium text-amber-950 transition hover:bg-amber-100"
                >
                  {formatMoney(t.receivables, currency, { maximumFractionDigits: 0 })} unpaid receivables
                </Link>
              )}
            </div>
          )}

          {/* Revenue vs Expenses comparison chart + side-by-side summary */}
          {data.factories.length > 0 && (
            <div className="grid gap-4 xl:grid-cols-5">
              <section className="rounded-xl border border-slate-200 bg-white p-4 xl:col-span-2">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">Revenue vs expenses</h2>
                  <span className="text-[11px] font-medium text-slate-500">{currency}</span>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 4, right: 6, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(value) => formatMoney(Number(value || 0), currency, { maximumFractionDigits: 0 })}
                        contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#e2e8f0' }}
                      />
                      <Bar dataKey="Revenue" fill="#0f172a" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Expenses" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-3">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <h2 className="text-sm font-semibold text-slate-900">Factory performance</h2>
                  <span className="text-[11px] text-slate-500">Click any site for its executive dashboard</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2">Factory</th>
                        <th className="px-3 py-2 text-right">Sales</th>
                        <th className="px-3 py-2 text-right hidden sm:table-cell">Expenses</th>
                        <th className="px-3 py-2 text-right">Profit</th>
                        <th className="px-3 py-2 text-right hidden md:table-cell">Stock</th>
                        <th className="px-3 py-2 text-right hidden md:table-cell">Alerts</th>
                        <th className="px-4 py-2 text-right" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.factories.map((f) => (
                        <tr key={f.id} className="transition hover:bg-slate-50/80">
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-slate-900">{f.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {TYPE_LABELS[f.factoryType] || f.factoryType} · {f.metrics.openBatches} open · {f.metrics.userCount} staff
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                            {formatMoney(f.metrics.salesRevenue, f.currency || currency, { maximumFractionDigits: 0 })}
                          </td>
                          <td className="hidden px-3 py-2.5 text-right tabular-nums text-slate-600 sm:table-cell">
                            {formatMoney(f.metrics.expenses, f.currency || currency, { maximumFractionDigits: 0 })}
                          </td>
                          <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${f.metrics.profit < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                            {formatMoney(f.metrics.profit, f.currency || currency, { maximumFractionDigits: 0 })}
                          </td>
                          <td className="hidden px-3 py-2.5 text-right tabular-nums text-slate-700 md:table-cell">
                            {Number(f.metrics.stockKg || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </td>
                          <td className="hidden px-3 py-2.5 text-right tabular-nums md:table-cell">
                            {f.metrics.activeAlerts > 0 ? (
                              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                {f.metrics.activeAlerts}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Link
                              to={`/group/factories/${f.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition hover:bg-slate-900 hover:text-white hover:border-slate-900"
                            >
                              Open
                              <ArrowRight className="size-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* Individual factory cards */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Live sites</h2>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Building2 className="size-3.5" />
                {data.factories.length} connected
              </span>
            </div>

            {data.factories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <Factory className="mx-auto size-8 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">No sub-factories linked yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Link recycling, wash/sieve, or production sites to this group in Platform Admin.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {data.factories.map((factory) => (
                  <article
                    key={factory.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <BrandMark
                            size={36}
                            src={factory.logoUrl}
                            alt={factory.name}
                            className="shrink-0 rounded-lg bg-slate-50 ring-1 ring-slate-200"
                          />
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-slate-900">{factory.name}</h3>
                            <p className="text-[11px] text-slate-500">
                              {TYPE_LABELS[factory.factoryType] || factory.factoryType}
                              {!factory.isActive ? ' · Suspended' : ''}
                            </p>
                          </div>
                        </div>
                        {factory.metrics.activeAlerts > 0 && (
                          <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                            {factory.metrics.activeAlerts} alert{factory.metrics.activeAlerts === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 border-y border-slate-100 py-2.5 text-xs">
                        <div>
                          <p className="text-[10px] font-medium text-slate-500">Sales</p>
                          <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                            {formatMoney(factory.metrics.salesRevenue, factory.currency || currency, { maximumFractionDigits: 0 })}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500">Receivables</p>
                          <p className="mt-0.5 font-semibold tabular-nums text-amber-700">
                            {formatMoney(factory.metrics.receivables, factory.currency || currency, { maximumFractionDigits: 0 })}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500">Open batches</p>
                          <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                            {factory.metrics.openBatches}
                          </p>
                        </div>
                      </div>
                    </div>

                    <Button asChild size="sm" variant="outline" className="w-full justify-between text-xs">
                      <Link to={`/group/factories/${factory.id}`}>
                        Open executive dashboard
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </PageLayout>
  )
}

function KpiTile({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'neutral',
}: {
  label: string
  value: string
  sub?: string
  icon?: React.ComponentType<{ className?: string }>
  tone?: 'neutral' | 'good' | 'warn' | 'bad'
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center justify-between gap-1 text-slate-500">
        <span className="truncate text-[10px] font-semibold uppercase tracking-wide">{label}</span>
        {Icon ? <Icon className="size-3.5 shrink-0" /> : null}
      </div>
      <p
        className={`mt-1 text-base font-bold tabular-nums leading-tight sm:text-lg ${
          tone === 'good'
            ? 'text-emerald-700'
            : tone === 'warn'
              ? 'text-amber-700'
              : tone === 'bad'
                ? 'text-red-700'
                : 'text-slate-900'
        }`}
      >
        {value}
      </p>
      {sub ? <p className="mt-0.5 truncate text-[10px] text-slate-500">{sub}</p> : null}
    </div>
  )
}
