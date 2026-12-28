import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { formatMoney } from '@/lib/format'
import { PageLayout } from '@/components/PageLayout'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SalesMarginPage } from '@/pages/SalesMarginPage'
import { CostIntelligencePage } from '@/pages/CostIntelligencePage'
import { OverheadPage } from '@/pages/OverheadPage'
import { cn } from '@/lib/utils'

export function IntelligencePage() {
  const [params, setParams] = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const orgId = user?.organization?.id ?? 0
  const currency = user?.organization?.currency || 'NGN'
  const rawTab = params.get('tab')
  const tab =
    rawTab === 'costs' || rawTab === 'overhead' || rawTab === 'margins'
      ? rawTab
      : 'margins'

  const costsQuery = useQuery({
    queryKey: ['costs-overview', orgId],
    queryFn: async () => {
      const { data } = await api.get('/costs/overview')
      return data?.data as {
        totalAccumulatedCost?: number
        avgTrueRecycledCostPerKg?: number | null
      } | null
    },
  })

  const salesQuery = useQuery({
    queryKey: ['sales-overview', orgId],
    queryFn: async () => {
      const { data } = await api.get('/sales/overview')
      return data?.data?.totals as { revenue?: number; receivablesTotal?: number } | null
    },
  })

  const expensesQuery = useQuery({
    queryKey: ['expenses-summary-intel', orgId],
    queryFn: async () => {
      const { data } = await api.get('/expenses')
      const rows = (Array.isArray(data?.data) ? data.data : []) as Array<{
        amount?: number | string
        status?: string
      }>
      return rows
        .filter((r) => String(r.status || 'APPROVED').toUpperCase() !== 'REJECTED')
        .reduce((sum, r) => sum + Number(r.amount || 0), 0)
    },
  })

  const totalCost = Number(costsQuery.data?.totalAccumulatedCost || 0)
  const totalSales = Number(salesQuery.data?.revenue || 0)
  const totalExpenses = Number(expensesQuery.data || 0)
  const netProfit = totalSales - totalCost - totalExpenses
  const profitMarginPct = totalSales > 0 ? (netProfit / totalSales) * 100 : null

  return (
    <PageLayout
      title="Intelligence"
      description="Cost of materials, expenses, sales, and profit at a glance."
    >
      <div className="space-y-3">
        {/* Compact summary strip: Cost of things | Expenses | Sales | Profit */}
        <div className="grid grid-cols-2 divide-x divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white lg:grid-cols-4 lg:divide-y-0">
          <div className="px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              Cost of materials
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-zinc-900">
              {formatMoney(totalCost, currency, { maximumFractionDigits: 0 })}
            </p>
            {costsQuery.data?.avgTrueRecycledCostPerKg != null ? (
              <p className="text-[10px] text-zinc-400 tabular-nums">
                Avg {formatMoney(costsQuery.data.avgTrueRecycledCostPerKg, currency, { maximumFractionDigits: 2 })}/kg
              </p>
            ) : (
              <p className="text-[10px] text-zinc-400">Batch &amp; stage costs</p>
            )}
          </div>

          <div className="px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              Expenses
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-zinc-900">
              {formatMoney(totalExpenses, currency, { maximumFractionDigits: 0 })}
            </p>
            <p className="text-[10px] text-zinc-400">Approved &amp; pending</p>
          </div>

          <div className="px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              Sales
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-700">
              {formatMoney(totalSales, currency, { maximumFractionDigits: 0 })}
            </p>
            {Number(salesQuery.data?.receivablesTotal || 0) > 0.01 ? (
              <p className="text-[10px] text-amber-700 tabular-nums">
                Unpaid: {formatMoney(salesQuery.data?.receivablesTotal || 0, currency, { maximumFractionDigits: 0 })}
              </p>
            ) : (
              <p className="text-[10px] text-zinc-400">Total revenue</p>
            )}
          </div>

          <div
            className={cn(
              'px-3.5 py-2.5',
              netProfit >= 0 ? 'bg-emerald-50/50' : 'bg-rose-50/50',
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              Profit
            </p>
            <p
              className={cn(
                'mt-0.5 text-base font-bold tabular-nums',
                netProfit >= 0 ? 'text-emerald-800' : 'text-rose-700',
              )}
            >
              {formatMoney(netProfit, currency, { maximumFractionDigits: 0 })}
            </p>
            <p className="text-[10px] text-zinc-500 tabular-nums">
              {profitMarginPct != null
                ? `${profitMarginPct.toFixed(1)}% of sales`
                : 'Sales − costs − expenses'}
            </p>
          </div>
        </div>

        <Tabs
          value={tab}
          onValueChange={(value) => {
            setParams(value === 'margins' ? {} : { tab: value })
          }}
        >
          <TabsList className="grid h-9 w-full grid-cols-3">
            <TabsTrigger value="margins" className="text-xs font-semibold">Sales &amp; profits</TabsTrigger>
            <TabsTrigger value="costs" className="text-xs font-semibold">Costs</TabsTrigger>
            <TabsTrigger value="overhead" className="text-xs font-semibold">Overhead</TabsTrigger>
          </TabsList>

          <TabsContent value="margins" className="mt-3">
            <SalesMarginPage embedded />
          </TabsContent>
          <TabsContent value="costs" className="mt-3">
            <CostIntelligencePage embedded />
          </TabsContent>
          <TabsContent value="overhead" className="mt-3">
            <OverheadPage embedded />
          </TabsContent>
        </Tabs>
      </div>
    </PageLayout>
  )
}
