/**
 * Factory Analytics — one visualization page for the whole factory.
 * Factory Analytics and the former Pipeline report live here together:
 * KPI cards, then chart cards two per row (full width when a chart needs it).
 */

import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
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
  Users, TrendingUp, Banknote, AlertTriangle, RefreshCw, Cpu,
} from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { DateRangePreset } from '@/components/DateRangePreset'
import { cn } from '@/lib/utils'
import { fmtDozenPcs } from '@/lib/units'
import { dateRangeApiParams, dateRangeIsoBounds, dateRangeLabel, type DateRangeState } from '@/lib/dateRange'
import { useAuthStore } from '@/stores/auth-store'
import { hasPermission, type AccessibleFactory } from '@/lib/auth'
import { userHasMenuKey } from '@/lib/menuAccess'
import {
  factoryComparisonRows,
  mergeAttendance,
  mergeDashboards,
  mergeExpenses,
  mergePipelines,
  mergeProcurement,
  mergeShifts,
  type AnalyticsAttendance,
  type AnalyticsDashboard,
  type AnalyticsExpenses,
  type AnalyticsPipeline,
  type AnalyticsProcurement,
  type AnalyticsShifts,
} from '@/lib/analyticsMerge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Dashboard = Record<string, unknown> & {
  range?: { label: string }
  production?: {
    unitsProduced: number; unitsGood: number; unitsReject: number
    rejectPercent: number; avgOeePercent: number | null
    processYieldPercent: number
  }
  sales?: { revenue: number; factoryRevenue?: number; shopRevenue?: number; costOfGoodsSold?: number; grossMargin?: number; grossMarginPercent?: number; saleCount: number }
  spend?: { approvedExpenses: number; factoryPoolExpenses?: number; wageBill?: number }
  money?: { receivables: number; cashIn: number; cashOut: number; netCash: number }
  inventory?: { rawKg: number; fgUnits: number; fgValue?: number; lowStockCount: number; availableMaterialKg?: number }
  materialFlow?: { boughtRawKg?: number; boughtCost?: number; wasteKg?: number; availableMaterialKg?: number; crushedKg?: number; washedKg?: number; driedKg?: number }
  machines?: Array<{ machineId: number; machineName: string; produced: number; good: number; rejectPercent: number; downtimeMinutes: number; oeePercent: number | null }>
  operators?: Array<{ operatorName: string; good: number; rejectPercent: number; qualityPercent: number; score: number; operatorId: number | null }>
  series?: Array<{ shortLabel: string; revenue: number; unitsProduced: number }>
  productionByProduct?: Array<{ productName: string; qtyGood: number; qtyProduced: number; stockValue?: number }>
  finishedGoodsStock?: Array<{ productName: string; qtyOnHand: number; stockValue: number }>
  customerBalances?: { totalReceivable: number; totalPayable: number; rows: Array<{ customerId: number; customerName: string; net: number }> }
  alerts?: { total: number; unacknowledged: number; bySeverity: Record<string, number> }
}

type StageRow = {
  stage: string; label: string; runs: number
  inputKg: number; usableKg: number; wasteKg: number; secondGradeKg: number
  yieldPct: number; labourCost: number; energyCost: number
  chemicalCost?: number; detergentCost?: number; otherCost?: number
  totalCost: number; costPerKg: number
}

type PipelineReport = {
  summary: Record<string, number>
  byStage: StageRow[]
  trend: Array<{ businessDate: string; stage: string; inputKg: number; usableKg: number; yieldPct: number }>
  costBreakdown?: Array<{ stage: string; label: string; labourCost: number; energyCost: number; chemicalCost: number; detergentCost: number; otherCost: number; totalCost: number }>
  colorBreakdown: Array<{ color: string; kg: number; pct: number }>
  scrapBuying: { totalKg: number; totalCost: number; costPerKg: number; runs: number; bySupplier: Array<{ name: string; kg: number; cost: number; runs: number }> }
}

type ShiftAnalytics = {
  shifts: Array<{ shiftId: number; shiftName: string; dates: number; presentWorkers: number; unitsGood: number; unitsReject: number; unitsProduced: number; rejectPercent: number; downtimeMinutes: number; availabilityPercent: number | null; labourCost: number }>
}

type ProcurementAnalytics = {
  summary: { totalKg: number; totalCost: number; avgCostPerKg: number; totalRuns: number; supplierCount: number }
  suppliers: Array<{ supplierId: number; name: string; kg: number; cost: number; costPerKg: number; runs: number; wasteKg: number; wastePct: number; sharePercent: number }>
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

const PALETTE = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#be185d', '#64748b', '#15803d', '#c2410c']
const STAGE_COLOR: Record<string, string> = {
  SORTING: '#6366f1', CRUSHING: '#f59e0b', WASHING: '#3b82f6',
  DRYING: '#10b981', RECRUSHING: '#f97316', RECYCLING: '#8b5cf6',
}
const STAGE_LABEL: Record<string, string> = {
  SORTING: 'Sorting', CRUSHING: 'Crushing', WASHING: 'Washing',
  DRYING: 'Drying', RECRUSHING: 'Re-crushing', RECYCLING: 'Recycling',
}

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
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const mo = Number(m.slice(2, 4)) - 1
  return `${months[mo] || m.slice(2, 4)} '${m.slice(0, 2)}`
}
function fmtDate(bd: string) {
  const s = String(bd || '').trim()
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return `${Number(s.slice(8, 10))} ${months[Number(s.slice(5, 7)) - 1]}`
  }
  if (!s || s.length !== 6) return bd
  return `${Number(s.slice(4, 6))} ${months[Number(s.slice(2, 4)) - 1]}`
}

function useNarrowScreen() {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const sync = () => setNarrow(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return narrow
}

function clipLabel(value: unknown, max: number) {
  const text = String(value ?? '')
  return text.length > max ? `${text.slice(0, Math.max(1, max - 1))}…` : text
}

function KpiCard({
  label, value, sub, tone = 'neutral', icon: Icon,
}: {
  label: string; value: string; sub?: string
  tone?: 'up' | 'down' | 'neutral' | 'bad' | 'ok'
  icon?: ComponentType<{ className?: string }>
}) {
  return (
    <div className="min-w-0 rounded-lg border border-zinc-200/80 bg-white p-2 sm:p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-1 flex items-center justify-between gap-1">
        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-zinc-500 leading-tight">{label}</p>
        {Icon && (
          <div className="flex size-5 shrink-0 items-center justify-center rounded bg-zinc-100 dark:bg-zinc-800">
            <Icon className="size-3 text-zinc-500" />
          </div>
        )}
      </div>
      <p className={cn('break-words text-sm font-black tabular-nums leading-tight sm:text-lg',
        tone === 'ok' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-600' : 'text-foreground'
      )}>{value}</p>
      {sub && <p className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground leading-snug">{sub}</p>}
    </div>
  )
}

function ChartCard({
  title, children, height = 240, wide = false,
}: {
  title: string; children: ReactNode; height?: number; wide?: boolean
}) {
  const narrow = useNarrowScreen()
  const chartHeight = narrow ? Math.min(Math.max(height, 220), 250) : height
  return (
    <div className={cn(
      'min-w-0 rounded-lg border border-zinc-200/80 bg-white p-2.5 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900',
      wide && 'md:col-span-2',
    )}>
      <p className="mb-2 text-[11px] font-semibold leading-snug text-zinc-600 dark:text-zinc-400">{title}</p>
      <div className="w-full min-w-0 overflow-hidden" style={{ height: chartHeight }}>{children}</div>
    </div>
  )
}

function EmptyState({ message = 'No data for this period' }: { message?: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-zinc-200 px-3 text-center text-sm text-zinc-400 dark:border-zinc-700">
      {message}
    </div>
  )
}

function LoadingGrid() {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-48 animate-pulse rounded-lg bg-zinc-100 sm:h-56 dark:bg-zinc-800" />
      ))}
    </div>
  )
}

const TT = ({ active, payload, label }: Record<string, unknown>) => {
  if (!active || !Array.isArray(payload) || !payload.length) return null
  return (
    <div className="max-w-[min(18rem,calc(100vw-2rem))] rounded-lg border border-zinc-200 bg-white p-2.5 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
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

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="pb-1">
      <h2 className="text-sm font-bold tracking-tight text-foreground sm:text-base">{title}</h2>
      {description && <p className="text-[11px] text-muted-foreground">{description}</p>}
    </div>
  )
}

export function AnalyticsPage() {
  const user = useAuthStore(s => s.user)
  const granted = user?.menuAccess
  const canExec = hasPermission(user, 'dashboard.executive')
    || user?.roleCode === 'ADMIN'
    || Boolean(user?.permissions?.includes('*'))
    || userHasMenuKey(granted, 'analytics')
    || Boolean(user?.isGroupAdmin)
  const canLabour = hasPermission(user, 'labour.view') || Boolean(user?.isGroupAdmin)
  const canBatch = hasPermission(user, 'batch.view') || Boolean(user?.isGroupAdmin)
  const canExpense = hasPermission(user, 'expense.view') || Boolean(user?.isGroupAdmin)

  const [rangeState, setRangeState] = useState<DateRangeState>({ rangePreset: 'this_month' })
  const [factoryFilter, setFactoryFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sectionTab, setSectionTab] = useState('pipeline')
  const narrow = useNarrowScreen()
  const params = dateRangeApiParams(rangeState)
  const isoBounds = dateRangeIsoBounds(rangeState)
  const label = dateRangeLabel(rangeState)

  const subFactories = (user?.accessibleFactories || []).filter((f) => f.factoryType !== 'GROUP')
  const isGroupScope =
    user?.organization?.factoryType === 'GROUP' ||
    Boolean(user?.isGroupAdmin) ||
    subFactories.length > 1

  const factoriesQ = useQuery({
    queryKey: ['analytics-group-factories'],
    queryFn: async () => {
      const { data } = await api.get('/group/factories')
      return (data.data || []) as AccessibleFactory[]
    },
    enabled: canExec && isGroupScope,
    staleTime: 60_000,
  })

  const availableFactories = (factoriesQ.data || subFactories).filter((f) => f.factoryType !== 'GROUP')
  const typeOptions = Array.from(new Set(availableFactories.map((f) => f.factoryType).filter(Boolean)))
  const typedFactories = typeFilter === 'all'
    ? availableFactories
    : availableFactories.filter((f) => f.factoryType === typeFilter)
  const scopedFactories = factoryFilter === 'all'
    ? typedFactories
    : typedFactories.filter((f) => String(f.id) === factoryFilter)
  const scopedIds = scopedFactories.map((f) => f.id).join(',')
  const groupReady = !isGroupScope || factoriesQ.isFetched || availableFactories.length > 0

  async function fetchScoped<T>(url: string): Promise<Array<{ factory: AccessibleFactory; data: T | null; failed?: boolean }>> {
    if (!isGroupScope) {
      const { data } = await api.get(url, { params })
      return [{
        factory: {
          id: user?.organization?.id || 0,
          name: user?.organization?.name || 'Factory',
          slug: user?.organization?.slug || '',
          factoryType: String(user?.organization?.factoryType || 'FULL'),
        },
        data: data.data as T,
      }]
    }
    return Promise.all(scopedFactories.map(async (factory) => {
      try {
        const { data } = await api.get(url, {
          params,
          headers: { 'X-Organization-Id': String(factory.id) },
        })
        return { factory, data: data.data as T, failed: false }
      } catch {
        return { factory, data: null, failed: true }
      }
    }))
  }

  const dashQ = useQuery({
    queryKey: ['executive-dashboard', params, scopedIds, isGroupScope],
    queryFn: async () => fetchScoped<AnalyticsDashboard>('/dashboard/executive'),
    enabled: canExec && groupReady && (!isGroupScope || scopedFactories.length > 0),
    staleTime: 60_000,
    refetchInterval: 120_000,
  })

  const pipelineQ = useQuery({
    queryKey: ['pipeline-report', params, scopedIds, isGroupScope],
    queryFn: async () => fetchScoped<AnalyticsPipeline>('/reports/pipeline'),
    enabled: canExec && groupReady && (!isGroupScope || scopedFactories.length > 0),
    staleTime: 120_000,
  })

  const procurementQ = useQuery({
    queryKey: ['analytics-procurement', params, scopedIds, isGroupScope],
    queryFn: async () => fetchScoped<AnalyticsProcurement>('/analytics/procurement'),
    enabled: canExec && canBatch && groupReady && (!isGroupScope || scopedFactories.length > 0),
    staleTime: 120_000,
  })

  const shiftQ = useQuery({
    queryKey: ['analytics-shifts', params, scopedIds, isGroupScope],
    queryFn: async () => fetchScoped<AnalyticsShifts>('/analytics/shifts'),
    enabled: canExec && groupReady && (!isGroupScope || scopedFactories.length > 0),
    staleTime: 120_000,
  })

  const attendanceQ = useQuery({
    queryKey: ['analytics-attendance', params, scopedIds, isGroupScope],
    queryFn: async () => fetchScoped<AnalyticsAttendance>('/analytics/attendance'),
    enabled: canExec && canLabour && groupReady && (!isGroupScope || scopedFactories.length > 0),
    staleTime: 120_000,
  })

  const expenseQ = useQuery({
    queryKey: ['analytics-expenses', params, scopedIds, isGroupScope],
    queryFn: async () => fetchScoped<AnalyticsExpenses>('/analytics/expenses'),
    enabled: canExec && canExpense && groupReady && (!isGroupScope || scopedFactories.length > 0),
    staleTime: 120_000,
  })

  const groupReportsQ = useQuery({
    queryKey: ['analytics-group-transfers', rangeState, typeFilter, factoryFilter],
    queryFn: async () => {
      const { data } = await api.get('/group/reports', {
        params: {
          rangePreset: rangeState.rangePreset,
          from: isoBounds.from,
          to: isoBounds.to,
          factoryType: typeFilter === 'all' ? undefined : typeFilter,
          factoryId: factoryFilter === 'all' ? undefined : factoryFilter,
        },
      })
      return data.data as { totals?: { interCompanyTransfers?: number } }
    },
    enabled: canExec && isGroupScope && groupReady,
    staleTime: 120_000,
  })

  const dashSlices = dashQ.data || []
  const pipelineSlices = pipelineQ.data || []
  const d = mergeDashboards(
    dashSlices.map((row) => row.data),
    dashSlices.map((row) => row.factory.name),
  ) as Dashboard | undefined
  const pipeline = mergePipelines(pipelineSlices.map((row) => row.data)) as PipelineReport | undefined
  const proc = mergeProcurement((procurementQ.data || []).map((row) => row.data)) as ProcurementAnalytics | undefined
  const shifts = mergeShifts((shiftQ.data || []).map((row) => row.data)) as ShiftAnalytics | undefined
  const att = mergeAttendance((attendanceQ.data || []).map((row) => row.data)) as AttendanceAnalytics | undefined
  const exp = mergeExpenses((expenseQ.data || []).map((row) => row.data)) as ExpenseAnalytics | undefined
  const comparison = factoryComparisonRows(
    dashSlices.map((row) => ({ id: row.factory.id, name: row.factory.name, factoryType: row.factory.factoryType, data: row.data })),
    pipelineSlices.map((row) => ({ id: row.factory.id, name: row.factory.name, factoryType: row.factory.factoryType, data: row.data })),
  )
  const showFactoryCompare = isGroupScope && factoryFilter === 'all' && comparison.length > 1
  const scopeLabel = !isGroupScope
    ? (user?.organization?.name || 'Factory')
    : factoryFilter === 'all'
      ? `${scopedFactories.length} sub-factor${scopedFactories.length === 1 ? 'y' : 'ies'}`
      : (scopedFactories[0]?.name || 'Sub-factory')
  const fetching = dashQ.isFetching || pipelineQ.isFetching || procurementQ.isFetching
    || shiftQ.isFetching || attendanceQ.isFetching || expenseQ.isFetching || factoriesQ.isFetching
    || groupReportsQ.isFetching
  const failedFactories = Array.from(new Set(
    [...dashSlices, ...pipelineSlices, ...(procurementQ.data || []), ...(shiftQ.data || []), ...(attendanceQ.data || []), ...(expenseQ.data || [])]
      .filter((row) => row.failed)
      .map((row) => row.factory.name),
  ))
  const interCompanyTransfers = Number(groupReportsQ.data?.totals?.interCompanyTransfers || 0)

  if (!canExec) {
    return (
      <PageLayout title="Factory Analytics" description="You need executive dashboard access to view this page.">
        <p className="text-sm text-zinc-500">Contact your factory manager to enable analytics access for your account.</p>
      </PageLayout>
    )
  }

  const prod = d?.production
  const inv = d?.inventory
  const sales = d?.sales
  const spend = d?.spend
  const moneyData = d?.money
  const flow = d?.materialFlow
  const machines = d?.machines || []
  const pipelineSummary = pipeline?.summary
  const avgOee = machines.length
    ? Math.round(machines.filter(m => m.oeePercent != null).reduce((s, m) => s + (m.oeePercent || 0), 0) /
        Math.max(1, machines.filter(m => m.oeePercent != null).length))
    : null
  const totalRevenue = (sales?.factoryRevenue ?? sales?.revenue ?? 0) + (sales?.shopRevenue ?? 0)
  const totalCogs = Number(sales?.costOfGoodsSold ?? 0)
  const factoryOperatingExpenses = Number(spend?.factoryPoolExpenses ?? spend?.approvedExpenses ?? 0)
  const wageBill = Number(spend?.wageBill ?? 0)
  const grossProfit = totalRevenue - totalCogs
  const netProfit = grossProfit - factoryOperatingExpenses - wageBill

  const activeStages = (pipeline?.byStage || []).filter(s => s.inputKg > 0)
  const yieldStages = (pipeline?.byStage || []).filter(s => s.runs > 0)
  const dateSet = [...new Set((pipeline?.trend || []).map(t => t.businessDate))].sort()
  const usableTrend = dateSet.map(bd => {
    const row: Record<string, unknown> = { date: fmtDate(bd) }
    for (const run of (pipeline?.trend || []).filter(t => t.businessDate === bd)) {
      row[run.stage] = run.usableKg
    }
    return row
  })
  const yieldTrend = dateSet.map(bd => {
    const row: Record<string, unknown> = { date: fmtDate(bd) }
    for (const run of (pipeline?.trend || []).filter(t => t.businessDate === bd)) {
      row[run.stage] = run.yieldPct
    }
    return row
  })
  const costRows = (pipeline?.costBreakdown || pipeline?.byStage || [])
    .filter(r => Number(r.totalCost || 0) > 0)
    .map(r => ({
      name: r.label,
      Labour: r.labourCost,
      Energy: r.energyCost,
      Chemical: Number(r.chemicalCost || 0),
      Detergent: Number(r.detergentCost || 0),
      Other: Number(r.otherCost || 0),
    }))
  const costMix = costRows.length
    ? Object.entries(costRows.reduce((acc, r) => ({
      Labour: acc.Labour + r.Labour,
      Energy: acc.Energy + r.Energy,
      Chemical: acc.Chemical + r.Chemical,
      Detergent: acc.Detergent + r.Detergent,
      Other: acc.Other + r.Other,
    }), { Labour: 0, Energy: 0, Chemical: 0, Detergent: 0, Other: 0 }))
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value: Math.round(value) }))
    : []

  const materialRows = [
    { label: 'Raw scrap', kg: flow?.boughtRawKg ?? 0, color: '#f59e0b' },
    { label: 'Crushed', kg: flow?.crushedKg ?? 0, color: '#3b82f6' },
    { label: 'Washed', kg: flow?.washedKg ?? 0, color: '#10b981' },
    { label: 'Dried / store-ready', kg: flow?.driedKg ?? 0, color: '#8b5cf6' },
  ].filter(r => r.kg > 0)

  const oeeData = machines.filter(m => m.oeePercent != null).map(m => ({
    name: m.machineName, oee: m.oeePercent, downtime: m.downtimeMinutes,
  }))
  const machineOutput = machines.map(m => ({
    name: m.machineName, good: m.good, reject: Math.max(0, m.produced - m.good),
  }))
  const downtimeData = machines.filter(m => m.downtimeMinutes > 0).map(m => ({
    name: m.machineName, minutes: m.downtimeMinutes,
  }))
  const shiftOutput = (shifts?.shifts || []).map(s => ({
    name: s.shiftName, 'Good units': s.unitsGood, Reject: s.unitsReject,
  }))
  const operatorBars = (d?.operators || []).slice(0, 8).map(op => ({
    name: clipLabel(op.operatorName, narrow ? 10 : 14),
    good: op.good,
  }))
  const revExp = [
    { name: 'Revenue', value: totalRevenue, color: '#16a34a' },
    { name: 'Cost of goods', value: totalCogs, color: '#f97316' },
    { name: 'Expenses', value: factoryOperatingExpenses, color: '#dc2626' },
    { name: 'Wages', value: wageBill, color: '#f59e0b' },
  ]

  const loading = dashQ.isLoading || pipelineQ.isLoading || (isGroupScope && factoriesQ.isLoading)
  const tick = { fontSize: narrow ? 9 : 11 }
  const catTick = { fontSize: narrow ? 9 : 10 }
  const yCatWidth = narrow ? 68 : 110
  const pieRadius = narrow ? 62 : 88
  const axisMargin = { top: 4, right: narrow ? 4 : 8, left: 0, bottom: 0 }
  const clipAxis = (value: unknown) => clipLabel(value, narrow ? 8 : 14)
  const pieNameLabel = ({ name, percent }: { name?: string; percent?: number }) =>
    `${clipLabel(name, narrow ? 8 : 12)} ${((percent ?? 0) * 100).toFixed(0)}%`
  const sectionTabs = [
    ...(showFactoryCompare ? [{ id: 'factories', label: 'Sub-factories' }] : []),
    { id: 'pipeline', label: 'Recycling pipeline' },
    { id: 'procurement', label: 'Procurement' },
    { id: 'production', label: 'Production' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'machines', label: 'Machines' },
    { id: 'workforce', label: 'Workforce' },
    { id: 'sales', label: 'Sales' },
    { id: 'finance', label: 'Finance' },
  ]
  const activeSection = sectionTabs.some((tab) => tab.id === sectionTab)
    ? sectionTab
    : (sectionTabs[0]?.id || 'pipeline')

  return (
    <PageLayout
      title="Factory Analytics"
      description={`${scopeLabel} · KPIs and charts · ${label}`}
      actions={
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <DateRangePreset
            value={rangeState}
            onChange={setRangeState}
            className="w-full min-w-0 flex-1 sm:w-auto sm:flex-none"
            triggerClassName="w-full sm:w-[168px]"
          />
          <Button variant="outline" size="icon" className="h-8 w-8 shrink-0"
            onClick={() => {
              factoriesQ.refetch(); dashQ.refetch(); pipelineQ.refetch(); procurementQ.refetch()
              shiftQ.refetch(); attendanceQ.refetch(); expenseQ.refetch(); groupReportsQ.refetch()
            }}>
            <RefreshCw className={cn('size-3.5', fetching && 'animate-spin')} />
          </Button>
        </div>
      }
    >
      <div className="min-w-0 space-y-3 sm:space-y-5">
        {isGroupScope && (
          <div className="grid grid-cols-1 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
            <Select value={typeFilter} onValueChange={(value) => { setTypeFilter(value); setFactoryFilter('all') }}>
              <SelectTrigger className="h-8 w-full text-xs bg-white sm:w-[150px] dark:bg-zinc-900">
                <SelectValue placeholder="Factory type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All types</SelectItem>
                {typeOptions.map((type) => (
                  <SelectItem key={type} value={type} className="text-xs">
                    {type.replace('_', ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={factoryFilter} onValueChange={setFactoryFilter}>
              <SelectTrigger className="h-8 w-full text-xs bg-white sm:w-[180px] dark:bg-zinc-900">
                <SelectValue placeholder="Sub-factory" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All sub-factories</SelectItem>
                {typedFactories.map((factory) => (
                  <SelectItem key={factory.id} value={String(factory.id)} className="text-xs">
                    {factory.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {isoBounds.from} to {isoBounds.to}
            </p>
          </div>
        )}

        {!isGroupScope && (
          <p className="text-[11px] text-muted-foreground">{isoBounds.from} to {isoBounds.to}</p>
        )}

        {dashQ.isError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 sm:px-4 sm:py-3">
            Could not load dashboard data. {dashQ.error instanceof Error ? dashQ.error.message : ''}
          </div>
        )}

        {failedFactories.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 sm:px-4 sm:py-3">
            Combined totals leave out {failedFactories.join(', ')} because those factory loads failed. Refresh to try again.
          </div>
        )}

        {isGroupScope && !scopedFactories.length && !factoriesQ.isLoading ? (
          <EmptyState message="No sub-factories match these filters" />
        ) : loading ? <LoadingGrid /> : (
          <>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              <KpiCard label="Material bought" value={`${fmt(flow?.boughtRawKg ?? pipelineSummary?.scrapBoughtKg ?? inv?.rawKg ?? 0, 0)} kg`}
                sub={money(flow?.boughtCost ?? pipelineSummary?.scrapBoughtCost)} icon={ShoppingCart} />
              <KpiCard label="Crushing yield" value={`${pipelineSummary?.crushingYieldPct ?? 0}%`}
                sub={`${fmt(pipelineSummary?.crushingUsableKg ?? 0, 0)} kg usable`} icon={Recycle} />
              <KpiCard label="Washing yield" value={`${pipelineSummary?.washingYieldPct ?? 0}%`}
                sub={`${fmt(pipelineSummary?.washingUsableKg ?? 0, 0)} kg usable`} />
              <KpiCard label="Overall recovery" value={`${pipelineSummary?.overallRecoveryPct ?? 0}%`}
                sub="Scrap → usable material"
                tone={(pipelineSummary?.overallRecoveryPct ?? 100) >= 80 ? 'ok' : 'bad'} />
              <KpiCard label="Total production" value={fmtDozenPcs(prod?.unitsProduced)}
                sub={`${fmtDozenPcs(prod?.unitsGood)} good`} icon={Factory} />
              <KpiCard label="Reject rate" value={`${prod?.rejectPercent ?? 0}%`}
                tone={(prod?.rejectPercent ?? 0) > 5 ? 'bad' : 'ok'} />
              <KpiCard label="Process yield" value={`${prod?.processYieldPercent ?? 0}%`}
                tone={(prod?.processYieldPercent ?? 100) >= 80 ? 'ok' : 'bad'} />
              <KpiCard label="Waste generated" value={`${fmt(flow?.wasteKg ?? 0, 0)} kg`}
                tone={(pipelineSummary?.overallRecoveryPct ?? 100) < 80 ? 'bad' : 'neutral'} icon={AlertTriangle} />
              <KpiCard label="Total sales" value={money(totalRevenue)} icon={TrendingUp}
                sub={`${sales?.saleCount ?? 0} transactions`} />
              {isGroupScope && factoryFilter === 'all' && (
                <KpiCard label="Internal transfers" value={money(interCompanyTransfers)}
                  sub="Sister-factory orders, kept out of sales" />
              )}
              <KpiCard label="Cost of goods" value={money(totalCogs)}
                sub="Material & processing COGS" />
              <KpiCard label="Expenses" value={money(spend?.approvedExpenses)} icon={Banknote}
                sub={money(spend?.wageBill)} />
              <KpiCard label="Gross profit" value={money(grossProfit)}
                sub={totalRevenue > 0 ? `${((grossProfit / totalRevenue) * 100).toFixed(1)}% margin · Net ${money(netProfit)}` : undefined}
                tone={netProfit >= 0 ? 'ok' : 'bad'} />
              <KpiCard label="FG stock value" value={money(inv?.fgValue ?? 0)}
                sub={`${fmtDozenPcs(inv?.fgUnits)} on hand`} icon={Boxes} />
              <KpiCard label="Receivables" value={money(moneyData?.receivables)} />
              <KpiCard label="Machine OEE" value={avgOee != null ? `${avgOee}%` : '—'}
                sub={`${machines.length} machines`} icon={Cpu}
                tone={avgOee != null && avgOee >= 70 ? 'ok' : avgOee != null ? 'bad' : 'neutral'} />
              <KpiCard label="Scrap cost / kg" value={money(pipelineSummary?.scrapCostPerKg ?? proc?.summary.avgCostPerKg)} />
              <KpiCard label="Second grade" value={`${fmt(pipelineSummary?.secondGradeKg ?? 0, 0)} kg`} sub="Recovered" />
              <KpiCard label="Cash inflow" value={money(moneyData?.cashIn)} tone="ok" />
              <KpiCard label="Net cash" value={money(moneyData?.netCash)}
                tone={(moneyData?.netCash ?? 0) >= 0 ? 'ok' : 'bad'} />
            </div>

            {d?.alerts && (d.alerts.unacknowledged ?? 0) > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <AlertTriangle className="size-4 shrink-0" />
                <span className="font-semibold">{d.alerts.unacknowledged} unacknowledged alert{d.alerts.unacknowledged !== 1 ? 's' : ''}</span>
              </div>
            )}

            <Tabs value={activeSection} onValueChange={setSectionTab} className="min-w-0 space-y-3">
              <div className="-mx-0.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <TabsList className="inline-flex h-auto min-h-9 w-max flex-nowrap justify-start gap-0.5">
                  {sectionTabs.map((tab) => (
                    <TabsTrigger key={tab.id} value={tab.id} className="shrink-0 px-2.5 text-xs">
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>

            {showFactoryCompare && (
              <TabsContent value="factories" className="mt-0 space-y-3">
                <SectionTitle title="Sub-factory comparison" description="Revenue, output, scrap, and recovery across factories" />
                <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                  <ChartCard title="Revenue, expenses and profit by factory">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparison} margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                        <YAxis tick={tick} width={narrow ? 36 : 48} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                        <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                        <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                        <Bar dataKey="revenue" name="Revenue" fill="#16a34a" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="expenses" name="Expenses" fill="#dc2626" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="profit" name="Profit" fill="#2563eb" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>
                  <ChartCard title="Production output by factory">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparison} margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                        <YAxis tick={tick} width={narrow ? 32 : 40} />
                        <Tooltip content={<TT />} />
                        <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                        <Bar dataKey="produced" name="Produced" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="good" name="Good" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>
                  <ChartCard title="Scrap bought by factory">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparison} margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                        <YAxis tick={tick} width={narrow ? 32 : 40} />
                        <Tooltip content={<TT />} formatter={(v: unknown) => [`${fmt(Number(v), 0)} kg`]} />
                        <Bar dataKey="scrapKg" name="Scrap kg" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>
                  <ChartCard title="Yield and recovery by factory">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparison} margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                        <YAxis tick={tick} width={narrow ? 28 : 36} domain={[0, 100]} />
                        <Tooltip content={<TT />} formatter={(v: unknown) => [`${fmt(Number(v), 1)}%`]} />
                        <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                        <Bar dataKey="crushingYield" name="Crushing %" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="washingYield" name="Washing %" fill="#10b981" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="recovery" name="Recovery %" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>
                </div>
                <div className="overflow-x-auto rounded-lg border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-100 bg-zinc-50/80 text-[10px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/40">
                      <tr>
                        <th className="px-2 py-2 sm:px-3">Sub-factory</th>
                        <th className="px-2 py-2 text-right sm:px-3">Revenue</th>
                        <th className="hidden px-3 py-2 text-right sm:table-cell">Expenses</th>
                        <th className="px-2 py-2 text-right sm:px-3">Profit</th>
                        <th className="hidden px-3 py-2 text-right sm:table-cell">Produced</th>
                        <th className="hidden px-3 py-2 text-right md:table-cell">Scrap kg</th>
                        <th className="hidden px-3 py-2 text-right md:table-cell">Recovery</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {comparison.map((row) => (
                        <tr
                          key={row.id}
                          className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                          onClick={() => setFactoryFilter(String(row.id))}
                        >
                          <td className="px-2 py-2.5 sm:px-3">
                            <p className="font-semibold text-foreground">{row.fullName}</p>
                            <p className="text-[10px] text-muted-foreground">{String(row.factoryType).replace('_', ' ')}</p>
                            <p className="mt-1 text-[10px] text-zinc-500 sm:hidden">
                              {fmtDozenPcs(row.produced)} · {fmt(row.scrapKg, 0)} kg · {fmt(row.recovery, 1)}%
                            </p>
                          </td>
                          <td className="px-2 py-2.5 text-right font-semibold tabular-nums sm:px-3">{money(row.revenue)}</td>
                          <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{money(row.expenses)}</td>
                          <td className={cn('px-2 py-2.5 text-right font-bold tabular-nums sm:px-3', row.profit < 0 ? 'text-red-600' : 'text-emerald-700')}>
                            {money(row.profit)}
                          </td>
                          <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{fmtDozenPcs(row.produced)}</td>
                          <td className="hidden px-3 py-2.5 text-right tabular-nums md:table-cell">{fmt(row.scrapKg, 0)}</td>
                          <td className="hidden px-3 py-2.5 text-right tabular-nums md:table-cell">{fmt(row.recovery, 1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </TabsContent>
            )}

            <TabsContent value="pipeline" className="mt-0 space-y-3">
            <SectionTitle title="Recycling pipeline" description="Yield, flow, colour, and processing cost" />
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              <ChartCard title="Input vs usable vs waste kg by stage">
                {activeStages.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activeStages} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} />
                      <Tooltip content={<TT />} />
                      <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                      <Bar dataKey="inputKg" name="Input kg" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="usableKg" name="Usable kg" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="wasteKg" name="Waste kg" fill="#fca5a5" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Yield % by stage">
                {yieldStages.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={yieldStages} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis domain={[0, 100]} tick={tick} tickFormatter={v => `${v}%`} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="yieldPct" name="Yield %" radius={[3, 3, 0, 0]}>
                        {yieldStages.map(s => (
                          <Cell key={s.stage} fill={STAGE_COLOR[s.stage] || '#3b82f6'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Usable kg output trend (daily)" wide height={280}>
                {usableTrend.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={usableTrend} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={catTick} minTickGap={narrow ? 22 : 10} interval="preserveStartEnd" />
                      <YAxis tick={tick} />
                      <Tooltip content={<TT />} />
                      <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                      {['SORTING', 'CRUSHING', 'WASHING', 'RECRUSHING', 'RECYCLING'].map(stage => (
                        <Line key={stage} type="monotone" dataKey={stage} name={STAGE_LABEL[stage]}
                          stroke={STAGE_COLOR[stage]} strokeWidth={2} dot={false} connectNulls />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Yield % trend by stage (daily)" wide height={280}>
                {yieldTrend.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={yieldTrend} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={catTick} minTickGap={narrow ? 22 : 10} interval="preserveStartEnd" />
                      <YAxis domain={[0, 100]} tick={tick} tickFormatter={v => `${v}%`} />
                      <Tooltip content={<TT />} />
                      <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                      {['CRUSHING', 'WASHING', 'RECRUSHING', 'RECYCLING'].map(stage => (
                        <Line key={stage} type="monotone" dataKey={stage} name={STAGE_LABEL[stage]}
                          stroke={STAGE_COLOR[stage]} strokeWidth={2} dot={false} connectNulls />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Material colour breakdown (kg)">
                {(pipeline?.colorBreakdown.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pipeline!.colorBreakdown.slice(0, 8)} dataKey="kg" nameKey="color"
                        cx="50%" cy="50%" outerRadius={pieRadius}
                        label={narrow ? false : pieNameLabel}
                        labelLine={false}>
                        {pipeline!.colorBreakdown.slice(0, 8).map((_, i) => (
                          <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                        ))}
                      </Pie>
                      {narrow ? <Legend wrapperStyle={{ fontSize: 10 }} /> : null}
                      <Tooltip formatter={(v: unknown) => `${Number(v).toLocaleString()} kg`} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Stage cost per kg">
                {yieldStages.filter(s => s.costPerKg > 0).length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={yieldStages.filter(s => s.costPerKg > 0)} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} tickFormatter={v => `₦${Number(v).toLocaleString()}`} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Bar dataKey="costPerKg" name="₦ / kg" fill="#7c3aed" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Processing cost by stage">
                {costRows.length === 0 ? <EmptyState message="No processing cost in this period" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={costRows} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                      <Bar dataKey="Labour" stackId="a" fill="#6366f1" />
                      <Bar dataKey="Energy" stackId="a" fill="#f59e0b" />
                      <Bar dataKey="Chemical" stackId="a" fill="#3b82f6" />
                      <Bar dataKey="Detergent" stackId="a" fill="#10b981" />
                      <Bar dataKey="Other" stackId="a" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Processing cost mix">
                {costMix.length === 0 ? <EmptyState message="No processing cost in this period" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={costMix} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={pieRadius}
                        label={narrow ? false : pieNameLabel}
                        labelLine={false}>
                        {costMix.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                      </Pie>
                      {narrow ? <Legend wrapperStyle={{ fontSize: 10 }} /> : null}
                      <Tooltip formatter={(v: unknown) => money(Number(v))} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
            </div>
            </TabsContent>

            <TabsContent value="procurement" className="mt-0 space-y-3">
            <SectionTitle title="Procurement & scrap buying" description="Suppliers, prices, and material categories" />
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              <ChartCard title="Scrap bought by supplier (kg)">
                {!(proc?.suppliers.length || pipeline?.scrapBuying.bySupplier.length) ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={(proc?.suppliers.length
                        ? proc.suppliers.slice(0, 10)
                        : (pipeline?.scrapBuying.bySupplier || []).slice(0, 10)
                      ).map(s => ({ name: s.name, kg: s.kg }))}
                      layout="vertical"
                      margin={{ top: 4, right: narrow ? 8 : 40, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={tick} />
                      <YAxis type="category" dataKey="name" tick={catTick} width={yCatWidth} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="kg" name="kg" fill="#3b82f6" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Monthly purchase trend — kg & cost/kg">
                {(proc?.overallTrend.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={proc!.overallTrend.map(t => ({ ...t, month: fmtMonth(t.month) }))}
                      margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="month" tick={catTick} minTickGap={narrow ? 16 : 8} interval="preserveStartEnd" />
                      <YAxis yAxisId="kg" tick={tick} orientation="left" width={narrow ? 32 : 40} />
                      <YAxis yAxisId="price" tick={tick} orientation="right" width={narrow ? 28 : 40} />
                      <Tooltip content={<TT />} />
                      <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                      <Line yAxisId="kg" type="monotone" dataKey="kg" name="kg" stroke="#3b82f6" strokeWidth={2} dot={false} />
                      <Line yAxisId="price" type="monotone" dataKey="costPerKg" name="₦/kg" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Purchases by material category">
                {(proc?.byCategory.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={proc!.byCategory} dataKey="kg" nameKey="category" cx="50%" cy="50%" outerRadius={pieRadius}
                        label={narrow ? false : pieNameLabel}
                        labelLine={false}>
                        {proc!.byCategory.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                      </Pie>
                      {narrow ? <Legend wrapperStyle={{ fontSize: 10 }} /> : null}
                      <Tooltip formatter={(v: unknown) => `${Number(v).toLocaleString()} kg`} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Supplier cost per kg">
                {(proc?.suppliers.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={proc!.suppliers.slice(0, 10)} layout="vertical"
                      margin={{ top: 4, right: narrow ? 8 : 40, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={tick} />
                      <YAxis type="category" dataKey="name" tick={catTick} width={yCatWidth} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Bar dataKey="costPerKg" name="₦ / kg" fill="#d97706" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
            </div>
            </TabsContent>

            <TabsContent value="production" className="mt-0 space-y-3">
            <SectionTitle title="Production" description="Output by product, trend, and operators" />
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              <ChartCard title="Production by product — good units">
                {(d?.productionByProduct?.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d!.productionByProduct} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="productName" tick={catTick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="qtyGood" name="Good units" fill="#6366f1" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="qtyProduced" name="Total produced" fill="#c7d2fe" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Production trend">
                {(d?.series?.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d!.series} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="shortLabel" tick={catTick} minTickGap={narrow ? 22 : 10} interval="preserveStartEnd" />
                      <YAxis tick={tick} />
                      <Tooltip content={<TT />} />
                      <Area type="monotone" dataKey="unitsProduced" name="Units produced"
                        stroke="#6366f1" fill="#ede9fe" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Operator good output">
                {operatorBars.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={operatorBars} layout="vertical" margin={{ top: 4, right: narrow ? 8 : 40, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={tick} />
                      <YAxis type="category" dataKey="name" tick={catTick} width={yCatWidth} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="good" name="Good units" fill="#16a34a" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Reject % by machine">
                {machines.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={machines.map(m => ({ name: m.machineName, reject: m.rejectPercent }))}
                      margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} tickFormatter={v => `${v}%`} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="reject" name="Reject %" radius={[3, 3, 0, 0]}>
                        {machines.map((m, i) => (
                          <Cell key={i} fill={m.rejectPercent > 5 ? '#dc2626' : '#16a34a'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
            </div>
            </TabsContent>

            <TabsContent value="inventory" className="mt-0 space-y-3">
            <SectionTitle title="Inventory & stores" description="Material on hand and finished goods" />
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              <ChartCard title="Material at each pipeline stage (kg on hand)">
                {materialRows.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={materialRows} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={catTick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="kg" name="kg" radius={[3, 3, 0, 0]}>
                        {materialRows.map((r, i) => <Cell key={i} fill={r.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Finished goods stock by product">
                {(d?.finishedGoodsStock?.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d!.finishedGoodsStock} layout="vertical" margin={{ top: 4, right: narrow ? 12 : 50, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={tick} />
                      <YAxis type="category" dataKey="productName" tick={tick} width={narrow ? 64 : 100} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="qtyOnHand" name="Units" fill="#6366f1" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Finished goods stock value">
                {(d?.finishedGoodsStock?.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d!.finishedGoodsStock} layout="vertical" margin={{ top: 4, right: narrow ? 12 : 50, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                      <YAxis type="category" dataKey="productName" tick={tick} width={narrow ? 64 : 100} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Bar dataKey="stockValue" name="Stock value" fill="#0f766e" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Inventory snapshot">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: 'FG units', value: inv?.fgUnits ?? 0 },
                      { name: 'Low stock', value: inv?.lowStockCount ?? 0 },
                      { name: 'Material kg', value: flow?.availableMaterialKg ?? inv?.rawKg ?? 0 },
                      { name: 'Waste kg', value: flow?.wasteKg ?? 0 },
                    ]}
                    margin={axisMargin}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                    <YAxis tick={tick} />
                    <Tooltip content={<TT />} />
                    <Bar dataKey="value" name="Amount" fill="#2563eb" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
            </TabsContent>

            <TabsContent value="machines" className="mt-0 space-y-3">
            <SectionTitle title="Machines" description="OEE, output, and downtime" />
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              <ChartCard title="OEE by machine %">
                {oeeData.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={oeeData} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis domain={[0, 100]} tick={tick} tickFormatter={v => `${v}%`} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="oee" name="OEE %" radius={[3, 3, 0, 0]}>
                        {oeeData.map((m, i) => (
                          <Cell key={i} fill={(m.oee ?? 0) >= 70 ? '#16a34a' : (m.oee ?? 0) >= 50 ? '#d97706' : '#dc2626'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Good vs reject output by machine">
                {machineOutput.length === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={machineOutput} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} />
                      <Tooltip content={<TT />} />
                      <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                      <Bar dataKey="good" name="Good" stackId="a" fill="#16a34a" />
                      <Bar dataKey="reject" name="Reject" stackId="a" fill="#fca5a5" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Downtime by machine (minutes)">
                {downtimeData.length === 0 ? <EmptyState message="No downtime recorded" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={downtimeData} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="minutes" name="Minutes" fill="#f97316" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
            </div>
            </TabsContent>

            <TabsContent value="workforce" className="mt-0 space-y-3">
            <SectionTitle title="Workforce & shifts" description="Attendance and shift output" />
            {canLabour ? (
              <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                <div className="col-span-full grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
                  <KpiCard label="Active employees" value={String(att?.summary.activeEmployees ?? '—')} icon={Users} />
                  <KpiCard label="Avg daily present" value={fmt(att?.summary.avgDailyPresent, 1)} />
                  <KpiCard label="Attendance records" value={String(att?.summary.totalRecords ?? '—')} />
                  <KpiCard label="Unique workers" value={String(att?.summary.uniqueWorkers ?? '—')} />
                </div>
                <ChartCard title="Daily attendance trend" wide>
                  {(att?.daily.length ?? 0) === 0 ? <EmptyState /> : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={att!.daily.map(row => ({ ...row, date: fmtDate(row.businessDate) }))}
                        margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="date" tick={catTick} minTickGap={narrow ? 22 : 10} interval="preserveStartEnd" />
                        <YAxis tick={tick} />
                        <Tooltip content={<TT />} />
                        <Area type="monotone" dataKey="present" name="Present"
                          stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </ChartCard>
                <ChartCard title="Production output by shift">
                  {shiftOutput.length === 0 ? <EmptyState /> : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={shiftOutput} margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                        <YAxis tick={tick} />
                        <Tooltip content={<TT />} />
                        <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                        <Bar dataKey="Good units" stackId="a" fill="#16a34a" />
                        <Bar dataKey="Reject" stackId="a" fill="#fca5a5" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </ChartCard>
                <ChartCard title="Average workers per shift">
                  {(att?.byShift.length ?? 0) === 0 ? <EmptyState /> : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={att!.byShift} margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="shiftName" tick={tick} tickFormatter={clipAxis} interval={0} />
                        <YAxis tick={tick} />
                        <Tooltip content={<TT />} />
                        <Bar dataKey="avgPerDay" name="Avg present" fill="#2563eb" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </ChartCard>
              </div>
            ) : (
              <EmptyState message="Labour access required to view workforce analytics" />
            )}
            </TabsContent>

            <TabsContent value="sales" className="mt-0 space-y-3">
            <SectionTitle title="Sales & distribution" description="Revenue, collections, and customer balances" />
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              <ChartCard title="Revenue trend" wide>
                {(d?.series?.length ?? 0) === 0 ? <EmptyState /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d!.series} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="shortLabel" tick={catTick} minTickGap={narrow ? 22 : 10} interval="preserveStartEnd" />
                      <YAxis tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Area type="monotone" dataKey="revenue" name="Revenue"
                        stroke="#16a34a" fill="#dcfce7" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Customer balances (top 8)">
                {(d?.customerBalances?.rows.length ?? 0) === 0 ? <EmptyState message="No open customer balances" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={(d!.customerBalances?.rows ?? []).slice(0, 8).map(r => ({
                      name: clipLabel(r.customerName, narrow ? 10 : 14),
                      owes: r.net > 0 ? r.net : 0,
                      advance: r.net < 0 ? Math.abs(r.net) : 0,
                    }))} layout="vertical" margin={{ top: 4, right: narrow ? 12 : 50, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                      <YAxis type="category" dataKey="name" tick={catTick} width={yCatWidth} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Legend wrapperStyle={{ fontSize: narrow ? 10 : 11 }} />
                      <Bar dataKey="owes" name="Owes" fill="#f59e0b" radius={[0, 3, 3, 0]} />
                      <Bar dataKey="advance" name="Advance" fill="#3b82f6" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>
              <ChartCard title="Factory vs shop sales">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: 'Factory', value: sales?.factoryRevenue ?? sales?.revenue ?? 0, color: '#2563eb' },
                      { name: 'Shop', value: sales?.shopRevenue ?? 0, color: '#16a34a' },
                    ]}
                    margin={axisMargin}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                    <YAxis tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                    <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                    <Bar dataKey="value" name="Revenue" radius={[3, 3, 0, 0]}>
                      <Cell fill="#2563eb" />
                      <Cell fill="#16a34a" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
            </TabsContent>

            <TabsContent value="finance" className="mt-0 space-y-3">
            <SectionTitle title="Finance" description="Cash flow, expenses, and revenue vs cost" />
            {canExpense ? (
              <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                <ChartCard title="Revenue vs expenses">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revExp} margin={axisMargin}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Bar dataKey="value" name="Amount" radius={[3, 3, 0, 0]}>
                        {revExp.map((r, i) => <Cell key={i} fill={r.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Expense breakdown by category">
                  {expenseQ.isLoading ? <EmptyState message="Loading…" />
                    : (exp?.byCategory.length ?? 0) === 0 ? <EmptyState message="No approved expenses" />
                    : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={exp!.byCategory.slice(0, 8)} dataKey="amount" nameKey="category"
                            cx="50%" cy="50%" outerRadius={pieRadius}
                            label={narrow ? false : pieNameLabel}
                            labelLine={false}>
                            {exp!.byCategory.slice(0, 8).map((_, i) => (
                              <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                            ))}
                          </Pie>
                          {narrow ? <Legend wrapperStyle={{ fontSize: 10 }} /> : null}
                          <Tooltip formatter={(v: unknown) => money(Number(v))} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                </ChartCard>
                <ChartCard title="Monthly expense trend" wide={(exp?.byMonth.length ?? 0) > 1}>
                  {(exp?.byMonth.length ?? 0) === 0 ? <EmptyState message="No approved expenses" /> : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={exp!.byMonth.map(m => ({ ...m, month: fmtMonth(m.month) }))}
                        margin={axisMargin}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="month" tick={catTick} minTickGap={narrow ? 16 : 8} interval="preserveStartEnd" />
                        <YAxis tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                        <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                        <Area type="monotone" dataKey="amount" name="Expenses"
                          stroke="#dc2626" fill="#fee2e2" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </ChartCard>
                <ChartCard title="Cash in vs cash out">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: 'Cash in', value: moneyData?.cashIn ?? 0, color: '#16a34a' },
                        { name: 'Cash out', value: moneyData?.cashOut ?? 0, color: '#dc2626' },
                        { name: 'Net cash', value: moneyData?.netCash ?? 0, color: '#2563eb' },
                      ]}
                      margin={axisMargin}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={tick} tickFormatter={clipAxis} interval={0} />
                      <YAxis tick={tick} tickFormatter={v => `₦${(Number(v) / 1000).toFixed(0)}k`} />
                      <Tooltip content={<TT />} formatter={(v: unknown) => [money(Number(v))]} />
                      <Bar dataKey="value" name="Amount" radius={[3, 3, 0, 0]}>
                        <Cell fill="#16a34a" />
                        <Cell fill="#dc2626" />
                        <Cell fill="#2563eb" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>
            ) : (
              <EmptyState message="Finance access required to view expense analytics" />
            )}
            </TabsContent>
            </Tabs>
          </>
        )}
      </div>
    </PageLayout>
  )
}
