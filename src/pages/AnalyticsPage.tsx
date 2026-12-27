/**
 * Factory Analytics — unified single-page analytics dashboard.
 *
 * Structure:
 *   Header    — shared DateRangePreset + sub-card navigation
 *   Section 1 — Executive summary (12 KPI cards)
 *   Section 2 — Procurement & scrap buying
 *   Section 3 — Recycling pipeline
 *   Section 4 — Production
 *   Section 5 — Inventory & stores
 *   Section 6 — Machines & maintenance
 *   Section 7 — Workforce & shifts
 *   Section 8 — Sales & distribution
 *   Section 9 — Finance & profitability
 *
 * All sections read from real API endpoints. No hardcoded chart data.
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AreaChart, Area,
  BarChart, Bar,
  LineChart, Line,
  PieChart, Pie, Cell,
  ResponsiveContainer,
  XAxis, YAxis,
  CartesianGrid, Tooltip,
  Legend,
} from 'recharts'
import {
  ShoppingCart, Recycle, Factory, Boxes,
  Users, TrendingUp, Banknote,
  AlertTriangle, ChevronRight, RefreshCw,
  BarChart2, Cpu,
} from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { DateRangePreset } from '@/components/DateRangePreset'
import { cn } from '@/lib/utils'
import { fmtDozenPcs } from '@/lib/units'
import { dateRangeApiParams, dateRangeLabel, type DateRangeState } from '@/lib/dateRange'
import { useAuthStore } from '@/stores/auth-store'
import { hasPermission } from '@/lib/auth'

// ── Shared types (re-using existing dashboard types inline) ───────────────────

type Dashboard = Record<string, unknown> & {
  range?: { label: string }
  production?: {
    unitsProduced: number; unitsGood: number; unitsReject: number
    rejectPercent: number; avgOeePercent: number | null
    processYieldPercent: number; byStage: Array<{ stage: string; yieldPercent: number; inputKg: number; usableKg: number }>
  }
  sales?: { revenue: number; factoryRevenue?: number; shopRevenue?: number; saleCount: number }
  spend?: { approvedExpenses: number; wageBill?: number }
  money?: { receivables: number; cashIn: number; cashOut: number; netCash: number }
  inventory?: { rawKg: number; fgUnits: number; fgValue?: number; lowStockCount: number; availableMaterialKg?: number }
  materialFlow?: { boughtRawKg?: number; boughtCost?: number; wasteKg?: number; availableMaterialKg?: number; crushedKg?: number; washedKg?: number; driedKg?: number }
  machines?: Array<{ machineId: number; machineName: string; produced: number; good: number; rejectPercent: number; downtimeMinutes: number; oeePercent: number | null }>
  operators?: Array<{ operatorName: string; good: number; rejectPercent: number; qualityPercent: number; score: number; operatorId: number | null }>
  series?: Array<{ shortLabel: string; revenue: number; unitsProduced: number }>
  scrapPurchases?: Array<{ supplierName: string; kg: number; cost: number; batchNumber: string | null }>
  scrapBuyerTotals?: Array<{ name: string; kg: number; cost: number; buys: number }>
  productionByProduct?: Array<{ productName: string; qtyGood: number; qtyProduced: number; stockValue?: number }>
  finishedGoodsStock?: Array<{ productName: string; qtyOnHand: number; stockValue: number }>
  customerBalances?: { totalReceivable: number; totalPayable: number; rows: Array<{ customerId: number; customerName: string; net: number }> }
  costTruth?: { overheadAllocated: boolean; marginRestatement: { restatedMargin: number; restatedMarginPercent: number; recordedMarginPercent: number } }
  alerts?: { total: number; unacknowledged: number; bySeverity: Record<string, number> }
}

type PipelineReport = {
  summary: Record<string, number>
  byStage: Array<{ stage: string; label: string; runs: number; inputKg: number; usableKg: number; wasteKg: number; secondGradeKg: number; yieldPct: number; labourCost: number; energyCost: number; totalCost: number; costPerKg: number }>
  trend: Array<{ businessDate: string; stage: string; inputKg: number; usableKg: number; yieldPct: number }>
  colorBreakdown: Array<{ color: string; kg: number; pct: number }>
  scrapBuying: { totalKg: number; totalCost: number; costPerKg: number; runs: number; bySupplier: Array<{ name: string; kg: number; cost: number; runs: number }> }
}

type ShiftAnalytics = {
  shifts: Array<{ shiftId: number; shiftName: string; dates: number; presentWorkers: number; unitsGood: number; unitsReject: number; unitsProduced: number; rejectPercent: number; downtimeMinutes: number; availabilityPercent: number | null; labourCost: number }>
  daily: Array<{ businessDate: string; shiftId: number; present: number; unitsGood: number }>
}

type ProcurementAnalytics = {
  summary: { totalKg: number; totalCost: number; avgCostPerKg: number; totalRuns: number; supplierCount: number }
  suppliers: Array<{ supplierId: number; name: string; kg: number; cost: number; costPerKg: number; runs: number; wasteKg: number; wastePct: number; sharePercent: number; trend: Array<{ month: string; kg: number; costPerKg: number }> }>
  byCategory: Array<{ category: string; kg: number; cost: number; costPerKg: number }>
  overallTrend: Array<{ month: string; kg: number; cost: number; costPerKg: number }>
}

type AttendanceAnalytics = {
  summary: { totalRecords: number; uniqueWorkers: number; activeEmployees: number; avgDailyPresent: number }
  daily: Array<{ businessDate: string; present: number }>
  byShift: Array<{ shiftId: number; shiftName: string; present: number; days: number; avgPerDay: number }>
}

type ExpenseAnalytics = {
  summary: { totalAmount: number; expenseCount: number }
  byCategory: Array<{ category: string; costClass: string; amount: number; sharePercent: number }>
  byMonth: Array<{ month: string; amount: number }>
  byClass: Array<{ costClass: string; amount: number; sharePercent: number }>
}

// ── Colour palette ────────────────────────────────────────────────────────────

const PALETTE = ['#2563eb','#16a34a','#d97706','#dc2626','#7c3aed','#0891b2','#be185d','#64748b','#15803d','#c2410c']
const STAGE_COLOR: Record<string, string> = {
  SORTING: '#6366f1', CRUSHING: '#f59e0b', WASHING: '#3b82f6',
  DRYING: '#10b981', RECRUSHING: '#f97316', RECYCLING: '#8b5cf6',
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number | null | undefined, dec = 1) {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return Number(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: dec })
}
function money(n: number | null | undefined) {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return `₦${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
}
function fmtMonth(m: string) {
  if (!m || m.length < 4) return m
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const mo = Number(m.slice(2, 4)) - 1
  return `${months[mo] || m.slice(2,4)} '${m.slice(0,2)}`
}
function fmtDate(bd: string) {
  if (!bd || bd.length !== 6) return bd
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  return `${Number(bd.slice(4,6))} ${months[Number(bd.slice(2,4))-1]}`
}
function yieldClass(p: number) {
  if (p >= 85) return 'text-emerald-700'
  if (p >= 70) return 'text-amber-600'
  return 'text-red-600'
}

// ── Shared micro-components ───────────────────────────────────────────────────

function SectionAnchor({ id }: { id: string }) {
  return <span id={id} className="scroll-mt-20 block" />
}

function SectionHeader({ title, description, to }: { title: string; description?: string; to?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-200/60 pt-3 pb-1 dark:border-zinc-800">
      <div>
        <h2 className="text-sm sm:text-base font-bold tracking-tight text-foreground">{title}</h2>
        {description && <p className="text-[11px] text-muted-foreground">{description}</p>}
      </div>
      {to && (
        <Button variant="outline" size="sm" className="h-7 px-2.5 text-[11px] font-medium shrink-0" asChild>
          <Link to={to}>Open <ChevronRight className="ml-0.5 size-3" /></Link>
        </Button>
      )}
    </div>
  )
}

function KpiCard({
  label, value, sub, tone = 'neutral', icon: Icon,
}: {
  label: string; value: string; sub?: string
  tone?: 'up' | 'down' | 'neutral' | 'bad' | 'ok'
  icon?: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className="rounded-lg border border-zinc-200/80 bg-white p-2.5 sm:p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between gap-1 mb-1">
        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 leading-tight truncate">{label}</p>
        {Icon && (
          <div className="flex size-5 items-center justify-center rounded bg-zinc-100 dark:bg-zinc-800 shrink-0">
            <Icon className="size-3 text-zinc-500" />
          </div>
        )}
      </div>
      <p className={cn('text-sm sm:text-lg font-black tabular-nums leading-tight',
        tone === 'ok' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-600' : 'text-foreground'
      )}>{value}</p>
      {sub && <p className="mt-0.5 text-[10px] text-muted-foreground leading-snug truncate">{sub}</p>}
    </div>
  )
}

function ChartCard({ title, children, height = 220 }: { title: string; children: React.ReactNode; height?: number }) {
  return (
    <div className="rounded-lg border border-zinc-200/80 bg-white p-2.5 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="mb-2 text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">{title}</p>
      <div className="w-full overflow-hidden" style={{ height }}>{children}</div>
    </div>
  )
}

function EmptyState({ message = 'No data for this period' }: { message?: string }) {
  return (
    <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-zinc-200 text-sm text-zinc-400 dark:border-zinc-700">
      {message}
    </div>
  )
}

function Loading() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />
      ))}
    </div>
  )
}

const TT = ({ active, payload, label }: Record<string, unknown>) => {
  if (!active || !Array.isArray(payload) || !payload.length) return null
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-2.5 shadow-lg text-xs dark:border-zinc-700 dark:bg-zinc-900">
      <p className="mb-1 font-semibold text-zinc-700 dark:text-zinc-300">{String(label)}</p>
      {payload.map((p: Record<string, unknown>, i: number) => (
        <div key={i} className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: String(p.color || '#888') }} />
          <span className="text-zinc-500">{String(p.name)}:</span>
          <span className="font-semibold tabular-nums">{Number(p.value || 0).toLocaleString()}</span>
        </div>
      ))}
    </div>
  )
}

// ── Sub-card navigation ───────────────────────────────────────────────────────

const NAV_SECTIONS = [
  { id: 'exec',       label: 'Summary',       icon: BarChart2 },
  { id: 'procurement',label: 'Procurement',   icon: ShoppingCart },
  { id: 'pipeline',   label: 'Pipeline',      icon: Recycle },
  { id: 'production', label: 'Production',    icon: Factory },
  { id: 'inventory',  label: 'Inventory',     icon: Boxes },
  { id: 'machines',   label: 'Machines',      icon: Cpu },
  { id: 'workforce',  label: 'Workforce',     icon: Users },
  { id: 'sales',      label: 'Sales',         icon: TrendingUp },
  { id: 'finance',    label: 'Finance',       icon: Banknote },
]

function SubNav({ activeSection }: { activeSection: string }) {
  return (
    <div className="sticky top-0 z-10 -mx-2 overflow-x-auto bg-gray-50/95 px-2 pb-1 pt-0.5 backdrop-blur dark:bg-zinc-950/95">
      <div className="flex gap-1 min-w-max">
        {NAV_SECTIONS.map(s => {
          const Icon = s.icon
          const active = activeSection === s.id
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
                active
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800',
              )}
            >
              <Icon className="size-3.5" />
              {s.label}
            </a>
          )
        })}
      </div>
    </div>
  )
}

// ── Section: Executive Summary ────────────────────────────────────────────────

function ExecSection({ d, pipelineSummary }: { d: Dashboard | undefined; pipelineSummary?: Record<string, number> }) {
  if (!d) return <Loading />
  const prod = d.production
  const inv = d.inventory
  const sales = d.sales
  const spend = d.spend
  const money_data = d.money
  const flow = d.materialFlow
  const machines = d.machines || []
  const avgOee = machines.length
    ? Math.round(machines.filter(m => m.oeePercent != null).reduce((s, m) => s + (m.oeePercent || 0), 0) /
        Math.max(1, machines.filter(m => m.oeePercent != null).length))
    : null

  const totalRevenue = (sales?.factoryRevenue ?? sales?.revenue ?? 0) + (sales?.shopRevenue ?? 0)

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        <KpiCard label="Material bought" value={fmt(flow?.boughtRawKg ?? inv?.rawKg ?? 0, 0) + ' kg'}
          sub={money(flow?.boughtCost)} icon={ShoppingCart} />
        <KpiCard label="Material processed" value={fmt(pipelineSummary?.crushingUsableKg ?? 0, 0) + ' kg'}
          sub={`${pipelineSummary?.crushingYieldPct ?? 0}% yield`} icon={Recycle} />
        <KpiCard label="Total production" value={fmtDozenPcs(prod?.unitsProduced)}
          sub={fmtDozenPcs(prod?.unitsGood) + ' good'} icon={Factory} />
        <KpiCard label="Good production" value={fmtDozenPcs(prod?.unitsGood)}
          sub={`${prod?.rejectPercent ?? 0}% reject`}
          tone={(prod?.rejectPercent ?? 0) > 5 ? 'bad' : 'ok'} />
        <KpiCard label="Waste generated" value={fmt(flow?.wasteKg ?? 0, 0) + ' kg'}
          tone={(pipelineSummary?.overallRecoveryPct ?? 100) < 80 ? 'bad' : 'neutral'}
          sub={`${pipelineSummary?.overallRecoveryPct ?? 0}% recovery`} icon={AlertTriangle} />
        <KpiCard label="Process yield" value={`${prod?.processYieldPercent ?? 0}%`}
          tone={(prod?.processYieldPercent ?? 100) >= 80 ? 'ok' : 'bad'} />
        <KpiCard label="Total sales" value={money(totalRevenue)} icon={TrendingUp}
          sub={`${sales?.saleCount ?? 0} transactions`} />
        <KpiCard label="Expenses" value={money(spend?.approvedExpenses)} icon={Banknote}
          sub={money(spend?.wageBill)} tone="neutral" />
        <KpiCard label="Gross profit" value={money(totalRevenue - (spend?.approvedExpenses ?? 0))}
          tone={totalRevenue > (spend?.approvedExpenses ?? 0) ? 'ok' : 'bad'} />
        <KpiCard label="FG stock value" value={money(inv?.fgValue ?? 0)}
          sub={fmtDozenPcs(inv?.fgUnits) + ' on hand'} icon={Boxes} />
        <KpiCard label="Receivables" value={money(money_data?.receivables)}
          tone={(money_data?.receivables ?? 0) > 0 ? 'neutral' : 'neutral'} />
        <KpiCard label="Machine availability" value={avgOee != null ? `${avgOee}%` : '—'}
          sub={`${machines.length} machines`} icon={Cpu}
          tone={avgOee != null && avgOee >= 70 ? 'ok' : avgOee != null ? 'bad' : 'neutral'} />
      </div>

      {/* Alert strip */}
      {d.alerts && (d.alerts.unacknowledged ?? 0) > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="font-semibold">{d.alerts.unacknowledged} unacknowledged alert{d.alerts.unacknowledged !== 1 ? 's' : ''}</span>
          <Button variant="outline" size="sm" className="ml-auto h-6 px-2 text-xs" asChild>
            <Link to="/alerts">View →</Link>
          </Button>
        </div>
      )}
    </div>
  )
}

// ── Section: Procurement ──────────────────────────────────────────────────────

function ProcurementSection({ params }: { params: ReturnType<typeof dateRangeApiParams> }) {
  const q = useQuery({
    queryKey: ['analytics-procurement', params],
    queryFn: async () => {
      const { data } = await api.get('/analytics/procurement', { params })
      return data.data as ProcurementAnalytics
    },
    staleTime: 120_000,
  })
  const d = q.data
  if (q.isLoading) return <Loading />
  if (!d) return <EmptyState />

  const s = d.summary

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiCard label="Total purchased" value={fmt(s.totalKg, 0) + ' kg'} icon={ShoppingCart} />
        <KpiCard label="Total cost" value={money(s.totalCost)} />
        <KpiCard label="Avg cost / kg" value={money(s.avgCostPerKg)} />
        <KpiCard label="Suppliers used" value={String(s.supplierCount)} sub={`${s.totalRuns} purchases`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Supplier comparison */}
        <ChartCard title="Supplier comparison — kg purchased" height={260}>
          {d.suppliers.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.suppliers.slice(0, 10)} layout="vertical"
                margin={{ top: 0, right: 50, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={110} />
                <Tooltip content={<TT />} />
                <Bar dataKey="kg" name="kg" fill="#3b82f6" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Monthly purchase trend */}
        <ChartCard title="Monthly purchase trend — kg & cost/kg" height={260}>
          {d.overallTrend.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={d.overallTrend.map(t => ({ ...t, month: fmtMonth(t.month) }))}
                margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="kg" tick={{ fontSize: 11 }} orientation="left" />
                <YAxis yAxisId="price" tick={{ fontSize: 11 }} orientation="right" />
                <Tooltip content={<TT />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="kg" type="monotone" dataKey="kg" name="kg" stroke="#3b82f6" strokeWidth={2} dot={false} />
                <Line yAxisId="price" type="monotone" dataKey="costPerKg" name="₦/kg" stroke="#f59e0b" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Supplier table */}
      {d.suppliers.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
              <tr>
                {['Supplier','kg','Cost','₦/kg','Runs','Waste','Share'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wide text-zinc-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {d.suppliers.map(s => (
                <tr key={s.supplierId} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40">
                  <td className="px-3 py-2.5 font-semibold text-foreground">{s.name}</td>
                  <td className="px-3 py-2.5 tabular-nums">{fmt(s.kg, 0)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{money(s.cost)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{money(s.costPerKg)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{s.runs}</td>
                  <td className={cn('px-3 py-2.5 tabular-nums', s.wastePct > 10 ? 'text-red-600' : '')}>
                    {fmt(s.wasteKg, 0)} kg ({s.wastePct}%)
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-zinc-200">
                        <div className="h-full rounded-full bg-blue-500" style={{ width: `${s.sharePercent}%` }} />
                      </div>
                      <span className="tabular-nums text-zinc-500">{s.sharePercent}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Section: Recycling Pipeline ───────────────────────────────────────────────

function PipelineSection({ params }: { params: ReturnType<typeof dateRangeApiParams> }) {
  const q = useQuery({
    queryKey: ['pipeline-report', params],
    queryFn: async () => {
      const { data } = await api.get('/reports/pipeline', { params })
      return data.data as PipelineReport
    },
    staleTime: 120_000,
  })
  const d = q.data
  if (q.isLoading) return <Loading />
  if (!d) return <EmptyState />

  const activeStages = d.byStage.filter(s => s.inputKg > 0)

  // Pivot trend for line chart
  const dateSet = [...new Set(d.trend.map(t => t.businessDate))].sort()
  const trendData = dateSet.map(bd => {
    const row: Record<string, unknown> = { date: fmtDate(bd) }
    for (const run of d.trend.filter(t => t.businessDate === bd)) {
      row[run.stage] = run.usableKg
    }
    return row
  })

  return (
    <div className="space-y-4">
      {/* Stage KPIs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {d.byStage.map(s => (
          <div key={s.stage} className="rounded-xl border border-zinc-200/80 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">{s.label}</span>
              <span className="text-[10px] font-bold" style={{ color: STAGE_COLOR[s.stage] || '#888' }}>{s.runs} runs</span>
            </div>
            <p className={cn('text-base font-black tabular-nums', yieldClass(s.yieldPct))}>
              {s.runs > 0 ? `${s.yieldPct}%` : '—'}
            </p>
            <p className="text-[10px] text-muted-foreground">{fmt(s.usableKg, 0)} kg out</p>
            <p className="text-[10px] text-muted-foreground">{fmt(s.wasteKg, 0)} kg waste</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Input vs Usable per stage */}
        <ChartCard title="Input vs usable kg by stage" height={260}>
          {activeStages.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeStages} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="inputKg" name="Input kg" fill="#cbd5e1" radius={[3,3,0,0]} />
                <Bar dataKey="usableKg" name="Usable kg" fill="#3b82f6" radius={[3,3,0,0]} />
                <Bar dataKey="wasteKg" name="Waste kg" fill="#fca5a5" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Usable kg trend over time */}
        <ChartCard title="Usable kg output trend (daily)" height={260}>
          {trendData.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {['SORTING','CRUSHING','WASHING','RECRUSHING','RECYCLING'].map(stage => (
                  <Line key={stage} type="monotone" dataKey={stage}
                    stroke={STAGE_COLOR[stage]} strokeWidth={2} dot={false} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Stage detail table */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
            <tr>
              {['Stage','Runs','Input kg','Usable kg','Waste kg','2nd grade','Yield %','Labour','Energy','Cost/kg'].map(h => (
                <th key={h} className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wide text-zinc-500 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
            {d.byStage.map(s => (
              <tr key={s.stage} className={cn('hover:bg-zinc-50/60', s.runs === 0 && 'opacity-40')}>
                <td className="px-3 py-2.5">
                  <span className="inline-block size-2 rounded-full mr-1.5" style={{ background: STAGE_COLOR[s.stage] || '#888' }} />
                  <span className="font-semibold">{s.label}</span>
                </td>
                <td className="px-3 py-2.5 tabular-nums">{s.runs}</td>
                <td className="px-3 py-2.5 tabular-nums">{fmt(s.inputKg, 0)}</td>
                <td className="px-3 py-2.5 tabular-nums">{fmt(s.usableKg, 0)}</td>
                <td className="px-3 py-2.5 tabular-nums">{fmt(s.wasteKg, 0)}</td>
                <td className="px-3 py-2.5 tabular-nums">{fmt(s.secondGradeKg, 0)}</td>
                <td className={cn('px-3 py-2.5 tabular-nums font-semibold', yieldClass(s.yieldPct))}>
                  {s.runs > 0 ? `${s.yieldPct}%` : '—'}
                </td>
                <td className="px-3 py-2.5 tabular-nums">{s.labourCost > 0 ? money(s.labourCost) : '—'}</td>
                <td className="px-3 py-2.5 tabular-nums">{s.energyCost > 0 ? money(s.energyCost) : '—'}</td>
                <td className="px-3 py-2.5 tabular-nums">{s.costPerKg > 0 ? money(s.costPerKg) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Colour breakdown */}
      {d.colorBreakdown.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Material colour breakdown (kg)" height={240}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={d.colorBreakdown.slice(0, 8)} dataKey="kg" nameKey="color"
                  cx="50%" cy="50%" outerRadius={90}
                  label={({ name, percent }) => `${name ?? ''} ${((percent ?? 0) * 100).toFixed(0)}%`}
                  labelLine={false}>
                  {d.colorBreakdown.slice(0, 8).map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: unknown) => `${Number(v).toLocaleString()} kg`} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="mb-3 text-xs font-semibold text-zinc-600">Colour share detail</p>
            <div className="space-y-2">
              {d.colorBreakdown.map((c, i) => (
                <div key={c.color} className="flex items-center gap-2">
                  <span className="size-3 shrink-0 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
                  <span className="flex-1 text-xs font-medium text-foreground">{c.color}</span>
                  <span className="text-xs tabular-nums text-zinc-500">{fmt(c.kg, 0)} kg</span>
                  <div className="w-20 overflow-hidden rounded-full bg-zinc-100 h-1.5">
                    <div className="h-full rounded-full" style={{ width: `${c.pct}%`, background: PALETTE[i % PALETTE.length] }} />
                  </div>
                  <span className="w-9 text-right text-[10px] text-zinc-400">{c.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Section: Production ───────────────────────────────────────────────────────

function ProductionSection({ d }: { d: Dashboard | undefined }) {
  if (!d) return <Loading />
  const prod = d.production
  const machines = d.machines || []
  const byProduct = d.productionByProduct || []
  const operators = (d.operators || []).slice(0, 8)
  const series = d.series || []

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiCard label="Total produced" value={fmtDozenPcs(prod?.unitsProduced)} icon={Factory} />
        <KpiCard label="Good output" value={fmtDozenPcs(prod?.unitsGood)}
          tone={(prod?.rejectPercent ?? 0) < 5 ? 'ok' : 'bad'} />
        <KpiCard label="Reject %" value={`${prod?.rejectPercent ?? 0}%`}
          tone={(prod?.rejectPercent ?? 0) > 5 ? 'bad' : 'ok'} />
        <KpiCard label="Avg OEE" value={prod?.avgOeePercent != null ? `${prod.avgOeePercent}%` : '—'}
          tone={(prod?.avgOeePercent ?? 100) >= 70 ? 'ok' : 'bad'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Production by product */}
        <ChartCard title="Production by product — good units" height={260}>
          {byProduct.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byProduct} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="productName" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Bar dataKey="qtyGood" name="Good units" fill="#6366f1" radius={[3,3,0,0]} />
                <Bar dataKey="qtyProduced" name="Total produced" fill="#c7d2fe" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Production trend */}
        <ChartCard title="Production trend" height={260}>
          {series.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Area type="monotone" dataKey="unitsProduced" name="Units produced"
                  stroke="#6366f1" fill="#ede9fe" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Machine breakdown */}
      {machines.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
              <tr>
                {['Machine','Produced','Good','Reject %','Downtime','OEE'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wide text-zinc-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {machines.map(m => (
                <tr key={m.machineId} className="hover:bg-zinc-50/60">
                  <td className="px-3 py-2.5 font-semibold">{m.machineName}</td>
                  <td className="px-3 py-2.5 tabular-nums">{fmtDozenPcs(m.produced)}</td>
                  <td className="px-3 py-2.5 tabular-nums text-emerald-700">{fmtDozenPcs(m.good)}</td>
                  <td className={cn('px-3 py-2.5 tabular-nums font-semibold', m.rejectPercent > 5 ? 'text-red-600' : '')}>
                    {m.rejectPercent}%
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{m.downtimeMinutes > 0 ? `${m.downtimeMinutes}m` : '—'}</td>
                  <td className={cn('px-3 py-2.5 tabular-nums font-semibold',
                    m.oeePercent != null && m.oeePercent >= 70 ? 'text-emerald-700' : m.oeePercent != null ? 'text-red-600' : 'text-zinc-400')}>
                    {m.oeePercent != null ? `${m.oeePercent}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Operator leaderboard */}
      {operators.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-zinc-600">Operator leaderboard</p>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {operators.map((op, i) => (
              <div key={op.operatorId ?? op.operatorName}
                className="flex items-center gap-2 rounded-lg border border-zinc-100 bg-zinc-50/60 px-2 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] font-black',
                  i === 0 ? 'bg-amber-400 text-amber-950' : i === 1 ? 'bg-zinc-300 text-zinc-800' : 'bg-zinc-100 text-zinc-500')}>
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{op.operatorName}</p>
                  <p className="text-[10px] text-zinc-500">{fmtDozenPcs(op.good)} · {op.rejectPercent}% rej</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Section: Inventory ────────────────────────────────────────────────────────

function InventorySection({ d }: { d: Dashboard | undefined }) {
  if (!d) return <Loading />
  const inv = d.inventory
  const flow = d.materialFlow
  const fg = d.finishedGoodsStock || []

  const materialRows = [
    { label: 'Raw scrap', kg: flow?.boughtRawKg ?? 0, color: '#f59e0b' },
    { label: 'Crushed', kg: flow?.crushedKg ?? 0, color: '#3b82f6' },
    { label: 'Washed', kg: flow?.washedKg ?? 0, color: '#10b981' },
    { label: 'Dried / store-ready', kg: flow?.driedKg ?? 0, color: '#8b5cf6' },
  ].filter(r => r.kg > 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiCard label="FG on hand" value={fmtDozenPcs(inv?.fgUnits)} sub={money(inv?.fgValue)} icon={Boxes} />
        <KpiCard label="Material in process" value={fmt(flow?.availableMaterialKg ?? inv?.rawKg ?? 0, 0) + ' kg'} />
        <KpiCard label="Low stock items" value={String(inv?.lowStockCount ?? 0)}
          tone={(inv?.lowStockCount ?? 0) > 0 ? 'bad' : 'ok'} />
        <KpiCard label="Waste generated" value={fmt(flow?.wasteKg ?? 0, 0) + ' kg'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Material pipeline stock */}
        <ChartCard title="Material at each pipeline stage (kg on hand)" height={240}>
          {materialRows.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={materialRows} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Bar dataKey="kg" name="kg" radius={[3,3,0,0]}>
                  {materialRows.map((r, i) => <Cell key={i} fill={r.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Finished goods stock */}
        <ChartCard title="Finished goods stock by product" height={240}>
          {fg.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fg} layout="vertical" margin={{ top: 0, right: 50, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="productName" tick={{ fontSize: 11 }} width={100} />
                <Tooltip content={<TT />} />
                <Bar dataKey="qtyOnHand" name="Units" fill="#6366f1" radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* FG table */}
      {fg.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
              <tr>
                {['Product','On hand','Stock value'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wide text-zinc-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {fg.map(r => (
                <tr key={r.productName} className="hover:bg-zinc-50/60">
                  <td className="px-3 py-2.5 font-semibold">{r.productName}</td>
                  <td className="px-3 py-2.5 tabular-nums">{fmtDozenPcs(r.qtyOnHand)}</td>
                  <td className="px-3 py-2.5 tabular-nums font-semibold">{money(r.stockValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Section: Machines ─────────────────────────────────────────────────────────

function MachinesSection({ d }: { d: Dashboard | undefined }) {
  if (!d) return <Loading />
  const machines = d.machines || []

  const oeeData = machines.filter(m => m.oeePercent != null).map(m => ({
    name: m.machineName, oee: m.oeePercent, downtime: m.downtimeMinutes,
  }))
  const outputData = machines.map(m => ({
    name: m.machineName, good: m.good, reject: m.produced - m.good,
  }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiCard label="Total machines" value={String(machines.length)} icon={Cpu} />
        <KpiCard label="With data" value={String(machines.filter(m => m.produced > 0).length)} />
        <KpiCard label="Avg OEE" value={oeeData.length > 0
          ? `${Math.round(oeeData.reduce((s, m) => s + (m.oee ?? 0), 0) / oeeData.length)}%` : '—'} />
        <KpiCard label="Total downtime"
          value={`${Math.round(machines.reduce((s, m) => s + m.downtimeMinutes, 0) / 60)}h`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="OEE by machine %" height={240}>
          {oeeData.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={oeeData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={v => `${v}%`} />
                <Tooltip content={<TT />} formatter={(v: unknown) => [`${v}%`]} />
                <Bar dataKey="oee" name="OEE %" radius={[3,3,0,0]}>
                  {oeeData.map((m, i) => (
                    <Cell key={i} fill={(m.oee ?? 0) >= 70 ? '#16a34a' : (m.oee ?? 0) >= 50 ? '#d97706' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Good vs reject output by machine" height={240}>
          {outputData.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={outputData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="good" name="Good" stackId="a" fill="#16a34a" />
                <Bar dataKey="reject" name="Reject" stackId="a" fill="#fca5a5" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <Button variant="outline" size="sm" className="text-xs" asChild>
        <Link to="/machines">Full machine performance & maintenance →</Link>
      </Button>
    </div>
  )
}

// ── Section: Workforce & Shifts ───────────────────────────────────────────────

function WorkforceSection({ params }: { params: ReturnType<typeof dateRangeApiParams> }) {
  const shiftQ = useQuery({
    queryKey: ['analytics-shifts', params],
    queryFn: async () => {
      const { data } = await api.get('/analytics/shifts', { params })
      return data.data as ShiftAnalytics
    },
    staleTime: 120_000,
  })
  const attQ = useQuery({
    queryKey: ['analytics-attendance', params],
    queryFn: async () => {
      const { data } = await api.get('/analytics/attendance', { params })
      return data.data as AttendanceAnalytics
    },
    staleTime: 120_000,
  })

  const shifts = shiftQ.data
  const att = attQ.data

  if (shiftQ.isLoading || attQ.isLoading) return <Loading />

  const shiftList = shifts?.shifts ?? []
  const dailyAtt = att?.daily ?? []

  // Pivot shift output for comparison chart
  const shiftOutputData = shiftList.map(s => ({
    name: s.shiftName,
    'Good units': s.unitsGood,
    'Reject': s.unitsReject,
    'Downtime (min)': s.downtimeMinutes,
    'Workers': s.presentWorkers,
  }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiCard label="Active employees" value={String(att?.summary.activeEmployees ?? '—')} icon={Users} />
        <KpiCard label="Avg daily present" value={fmt(att?.summary.avgDailyPresent, 1)} />
        <KpiCard label="Total attendance records" value={String(att?.summary.totalRecords ?? '—')} />
        <KpiCard label="Unique workers seen" value={String(att?.summary.uniqueWorkers ?? '—')} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Attendance trend */}
        <ChartCard title="Daily attendance trend" height={240}>
          {dailyAtt.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyAtt.map(d => ({ ...d, date: fmtDate(d.businessDate) }))}
                margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Area type="monotone" dataKey="present" name="Present"
                  stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Shift production comparison */}
        <ChartCard title="Production output by shift" height={240}>
          {shiftOutputData.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shiftOutputData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<TT />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Good units" stackId="a" fill="#16a34a" />
                <Bar dataKey="Reject" stackId="a" fill="#fca5a5" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Shift comparison table */}
      {shiftList.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
              <tr>
                {['Shift','Days active','Workers','Good units','Reject %','Downtime','Availability','Labour cost'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wide text-zinc-500 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {shiftList.map(s => (
                <tr key={s.shiftId} className="hover:bg-zinc-50/60">
                  <td className="px-3 py-2.5 font-semibold">{s.shiftName}</td>
                  <td className="px-3 py-2.5 tabular-nums">{s.dates}</td>
                  <td className="px-3 py-2.5 tabular-nums">{s.presentWorkers}</td>
                  <td className="px-3 py-2.5 tabular-nums">{fmtDozenPcs(s.unitsGood)}</td>
                  <td className={cn('px-3 py-2.5 tabular-nums font-semibold', s.rejectPercent > 5 ? 'text-red-600' : '')}>
                    {s.unitsProduced > 0 ? `${s.rejectPercent}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{s.downtimeMinutes > 0 ? `${s.downtimeMinutes}m` : '—'}</td>
                  <td className={cn('px-3 py-2.5 tabular-nums',
                    s.availabilityPercent != null && s.availabilityPercent >= 80 ? 'text-emerald-700' : '')}>
                    {s.availabilityPercent != null ? `${s.availabilityPercent}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{s.labourCost > 0 ? money(s.labourCost) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="text-xs" asChild>
          <Link to="/staff">Staff directory →</Link>
        </Button>
        <Button variant="outline" size="sm" className="text-xs" asChild>
          <Link to="/attendance">Attendance log →</Link>
        </Button>
        <Button variant="outline" size="sm" className="text-xs" asChild>
          <Link to="/operators">Operators →</Link>
        </Button>
      </div>
    </div>
  )
}

// ── Section: Sales & Distribution ─────────────────────────────────────────────

function SalesSection({ d }: { d: Dashboard | undefined }) {
  if (!d) return <Loading />
  const sales = d.sales
  const cb = d.customerBalances
  const restated = d.costTruth?.marginRestatement
  const series = d.series || []

  const totalRevenue = (sales?.factoryRevenue ?? sales?.revenue ?? 0) + (sales?.shopRevenue ?? 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiCard label="Total revenue" value={money(totalRevenue)} icon={TrendingUp} />
        <KpiCard label="Factory sales" value={money(sales?.factoryRevenue ?? sales?.revenue ?? 0)} />
        <KpiCard label="Shop sales" value={money(sales?.shopRevenue ?? 0)} />
        <KpiCard label="Receivables" value={money(d.money?.receivables ?? 0)}
          tone={(d.money?.receivables ?? 0) > 500000 ? 'bad' : 'neutral'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Revenue trend */}
        <ChartCard title="Revenue trend" height={240}>
          {series.length === 0 ? <EmptyState /> : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₦${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                <Area type="monotone" dataKey="revenue" name="Revenue"
                  stroke="#16a34a" fill="#dcfce7" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Customer receivables */}
        <ChartCard title="Customer balances (top 8)" height={240}>
          {(cb?.rows.length ?? 0) === 0 ? <EmptyState message="No open customer balances" /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(cb?.rows ?? []).slice(0, 8).map(r => ({
                name: r.customerName.length > 14 ? r.customerName.slice(0, 12) + '…' : r.customerName,
                net: Math.abs(r.net),
                owes: r.net > 0 ? r.net : 0,
                advance: r.net < 0 ? Math.abs(r.net) : 0,
              }))} layout="vertical" margin={{ top: 0, right: 50, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => `₦${(v/1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={110} />
                <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                <Bar dataKey="owes" name="Owes" fill="#f59e0b" radius={[0,3,3,0]} />
                <Bar dataKey="advance" name="Advance" fill="#3b82f6" radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Margin summary */}
      {restated && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 dark:border-teal-800 dark:bg-teal-950/40">
            <p className="text-[10px] font-bold uppercase tracking-wide text-teal-700">Restated margin</p>
            <p className="mt-1 text-xl font-black text-teal-900 dark:text-teal-100">{restated.restatedMarginPercent}%</p>
            <p className="text-xs text-teal-700">After overhead allocation</p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">Recorded margin</p>
            <p className="mt-1 text-xl font-black">{restated.recordedMarginPercent}%</p>
            <p className="text-xs text-zinc-500">At time of sale</p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">Overhead status</p>
            <p className="mt-1 text-sm font-semibold">
              {d.costTruth?.overheadAllocated ? '✓ Allocated' : '⚠ Pending'}
            </p>
          </div>
        </div>
      )}

      <Button variant="outline" size="sm" className="text-xs" asChild>
        <Link to="/sales">Full sales →</Link>
      </Button>
    </div>
  )
}

// ── Section: Finance & Profitability ──────────────────────────────────────────

function FinanceSection({ d, params }: { d: Dashboard | undefined; params: ReturnType<typeof dateRangeApiParams> }) {
  const expQ = useQuery({
    queryKey: ['analytics-expenses', params],
    queryFn: async () => {
      const { data } = await api.get('/analytics/expenses', { params })
      return data.data as ExpenseAnalytics
    },
    staleTime: 120_000,
  })

  if (!d) return <Loading />
  const money_data = d.money
  const spend = d.spend
  const exp = expQ.data

  const totalRevenue = ((d.sales?.factoryRevenue ?? d.sales?.revenue ?? 0) + (d.sales?.shopRevenue ?? 0))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiCard label="Cash inflow" value={money(money_data?.cashIn)} icon={Banknote} tone="ok" />
        <KpiCard label="Cash outflow" value={money(money_data?.cashOut)} tone="bad" />
        <KpiCard label="Net cash" value={money(money_data?.netCash)}
          tone={(money_data?.netCash ?? 0) >= 0 ? 'ok' : 'bad'} />
        <KpiCard label="Wages bill" value={money(spend?.wageBill ?? 0)}
          tone={(spend?.wageBill ?? 0) > 0 ? 'neutral' : 'ok'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Revenue vs expenses */}
        <ChartCard title="Revenue vs expenses" height={240}>
          {(() => {
            const revExp = [
              { name: 'Revenue', value: totalRevenue, color: '#16a34a' },
              { name: 'Expenses', value: spend?.approvedExpenses ?? 0, color: '#dc2626' },
              { name: 'Wages', value: spend?.wageBill ?? 0, color: '#f59e0b' },
            ]
            return (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revExp} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₦${(v/1000).toFixed(0)}k`} />
                  <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                  <Bar dataKey="value" name="Amount" radius={[3,3,0,0]}>
                    {revExp.map((r, i) => <Cell key={i} fill={r.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )
          })()}
        </ChartCard>

        {/* Expense category breakdown */}
        <ChartCard title="Expense breakdown by category" height={240}>
          {expQ.isLoading ? <div className="flex h-full items-center justify-center text-xs text-zinc-400">Loading…</div>
            : (exp?.byCategory.length ?? 0) === 0 ? <EmptyState message="No approved expenses" />
            : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={exp!.byCategory.slice(0, 8)} dataKey="amount" nameKey="category"
                    cx="50%" cy="50%" outerRadius={90}
                    label={({ name, percent }) => `${String(name ?? '').slice(0,8)} ${((percent ?? 0)*100).toFixed(0)}%`}
                    labelLine={false}>
                    {exp!.byCategory.slice(0, 8).map((_, i) => (
                      <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: unknown) => money(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
            )
          }
        </ChartCard>
      </div>

      {/* Expense monthly trend */}
      {(exp?.byMonth.length ?? 0) > 1 && (
        <ChartCard title="Monthly expense trend" height={200}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={exp!.byMonth.map(m => ({ ...m, month: fmtMonth(m.month) }))}
              margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₦${(v/1000).toFixed(0)}k`} />
              <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
              <Area type="monotone" dataKey="amount" name="Expenses"
                stroke="#dc2626" fill="#fee2e2" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="text-xs" asChild>
          <Link to="/expenses">Expenses →</Link>
        </Button>
        <Button variant="outline" size="sm" className="text-xs" asChild>
          <Link to="/intelligence?tab=overhead">Overhead →</Link>
        </Button>
        <Button variant="outline" size="sm" className="text-xs" asChild>
          <Link to="/intelligence?tab=costs">Cost intelligence →</Link>
        </Button>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function AnalyticsPage() {
  const user = useAuthStore(s => s.user)
  const canExec = hasPermission(user, 'dashboard.executive')
  const canLabour = hasPermission(user, 'labour.view')
  const canBatch = hasPermission(user, 'batch.view')
  const canExpense = hasPermission(user, 'expense.view')

  const [rangeState, setRangeState] = useState<DateRangeState>({ rangePreset: 'this_month' })
  const params = dateRangeApiParams(rangeState)
  const label = dateRangeLabel(rangeState)

  const [activeSection] = useState('exec')

  // Main executive dashboard — reuse existing endpoint
  const dashQ = useQuery({
    queryKey: ['executive-dashboard', params],
    queryFn: async () => {
      const { data } = await api.get('/dashboard/executive', { params })
      return data.data as Dashboard
    },
    enabled: canExec,
    staleTime: 60_000,
    refetchInterval: 120_000,
  })

  // Pipeline report — reuse existing endpoint
  const pipelineQ = useQuery({
    queryKey: ['pipeline-report', params],
    queryFn: async () => {
      const { data } = await api.get('/reports/pipeline', { params })
      return data.data as PipelineReport
    },
    enabled: canBatch,
    staleTime: 120_000,
  })

  const d = dashQ.data
  const pipeline = pipelineQ.data

  // Observe sections for active nav highlight via IntersectionObserver would be
  // complex here; instead use scroll-linked anchor click.

  if (!canExec) {
    return (
      <PageLayout title="Factory Analytics" description="You need executive dashboard access to view this page.">
        <p className="text-sm text-zinc-500">Contact your factory manager to enable analytics access for your account.</p>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title="Factory Analytics"
      description={`Complete operational & business performance · ${label}`}
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <DateRangePreset value={rangeState} onChange={setRangeState} />
          <Button variant="outline" size="icon" className="h-8 w-8 shrink-0"
            onClick={() => { dashQ.refetch(); pipelineQ.refetch() }}>
            <RefreshCw className={cn('size-3.5', (dashQ.isFetching || pipelineQ.isFetching) && 'animate-spin')} />
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Sub-card navigation */}
        <SubNav activeSection={activeSection} />

        {/* Error state */}
        {dashQ.isError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Could not load dashboard data. {dashQ.error instanceof Error ? dashQ.error.message : ''}
          </div>
        )}

        {/* ── 1. Executive Summary ─────────────────────────────────────────── */}
        <SectionAnchor id="exec" />
        <SectionHeader title="Executive summary" description="Factory-wide KPIs at a glance" />
        <ExecSection d={d} pipelineSummary={pipeline?.summary} />

        {/* ── 2. Procurement ───────────────────────────────────────────────── */}
        <SectionAnchor id="procurement" />
        <SectionHeader title="Procurement & scrap buying"
          description="Supplier performance, price trends, material categories"
          to="/receiving" />
        <ProcurementSection params={params} />

        {/* ── 3. Recycling Pipeline ────────────────────────────────────────── */}
        <SectionAnchor id="pipeline" />
        <SectionHeader title="Recycling pipeline"
          description="Sorting → crushing → washing → re-crushing → recycling · yield and cost per stage"
          to="/reports" />
        <PipelineSection params={params} />

        {/* ── 4. Production ────────────────────────────────────────────────── */}
        <SectionAnchor id="production" />
        <SectionHeader title="Production"
          description="Machine output, operator performance, product breakdown"
          to="/production" />
        <ProductionSection d={d} />

        {/* ── 5. Inventory & Stores ────────────────────────────────────────── */}
        <SectionAnchor id="inventory" />
        <SectionHeader title="Inventory & stores"
          description="Material at every pipeline stage, finished goods stock"
          to="/inventory" />
        <InventorySection d={d} />

        {/* ── 6. Machines & Maintenance ────────────────────────────────────── */}
        <SectionAnchor id="machines" />
        <SectionHeader title="Machines & maintenance"
          description="OEE, downtime, output comparison"
          to="/machines" />
        <MachinesSection d={d} />

        {/* ── 7. Workforce & Shifts ────────────────────────────────────────── */}
        <SectionAnchor id="workforce" />
        <SectionHeader title="Workforce & shifts"
          description="Attendance trends, shift comparison, operator output"
          to="/staff" />
        {canLabour ? (
          <WorkforceSection params={params} />
        ) : (
          <EmptyState message="Labour access required to view workforce analytics" />
        )}

        {/* ── 8. Sales & Distribution ──────────────────────────────────────── */}
        <SectionAnchor id="sales" />
        <SectionHeader title="Sales & distribution"
          description="Revenue, collections, customer balances, margin"
          to="/sales" />
        <SalesSection d={d} />

        {/* ── 9. Finance & Profitability ───────────────────────────────────── */}
        <SectionAnchor id="finance" />
        <SectionHeader title="Finance & profitability"
          description="Cash flow, expenses breakdown, revenue vs cost"
          to="/intelligence" />
        {canExpense ? (
          <FinanceSection d={d} params={params} />
        ) : (
          <EmptyState message="Finance access required to view expense analytics" />
        )}
      </div>
    </PageLayout>
  )
}
