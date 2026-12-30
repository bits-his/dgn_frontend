import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

// ── Types ────────────────────────────────────────────────────────────────────

type StageRow = {
  stage: string; label: string; runs: number
  inputKg: number; usableKg: number; wasteKg: number; secondGradeKg: number
  yieldPct: number; labourCost: number; energyCost: number
  chemicalCost: number; detergentCost: number; otherCost: number
  totalCost: number; costPerKg: number
}

type TrendRow = {
  businessDate: string; stage: string
  inputKg: number; usableKg: number; wasteKg: number; yieldPct: number; runs: number
}

type ColorRow = { color: string; kg: number; pct: number }

type PipelineReport = {
  from: string; to: string
  summary: Record<string, number>
  byStage: StageRow[]
  trend: TrendRow[]
  costBreakdown: Array<{ stage: string; label: string; labourCost: number; energyCost: number; chemicalCost: number; detergentCost: number; otherCost: number; totalCost: number }>
  scrapBuying: { totalKg: number; totalCost: number; costPerKg: number; runs: number; bySupplier: Array<{ name: string; kg: number; cost: number; runs: number }> }
  colorBreakdown: ColorRow[]
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function todayKey() {
  const d = new Date()
  const yy = String(d.getFullYear()).slice(2)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yy}${mm}${dd}`
}

function monthStartKey() {
  const d = new Date()
  const yy = String(d.getFullYear()).slice(2)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${yy}${mm}01`
}

function yymmddToInput(key: string) {
  const s = String(key || '').trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  if (s.length !== 6) return ''
  return `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}`
}

function inputToYymmdd(val: string) {
  // val = "2025-01-15"
  if (!val || val.length !== 10) return ''
  return val.slice(2, 4) + val.slice(5, 7) + val.slice(8, 10)
}

function formatDate(yymmdd: string) {
  const s = String(yymmdd || '').trim()
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return `${Number(s.slice(8, 10))} ${months[Number(s.slice(5, 7)) - 1]}`
  }
  if (s.length !== 6) return yymmdd
  const m = Number(s.slice(2, 4)) - 1
  const d = Number(s.slice(4, 6))
  return `${d} ${months[m]}`
}

function fmt(n: number) {
  return Number(n || 0).toLocaleString()
}

function fmtKg(n: number) {
  return `${Number(n || 0).toLocaleString()} kg`
}

function fmtMoney(n: number, currency = 'NGN') {
  return `${currency} ${Number(n || 0).toLocaleString()}`
}

function yieldColor(pct: number) {
  if (pct >= 80) return 'text-emerald-700'
  if (pct >= 60) return 'text-amber-700'
  return 'text-red-700'
}

const STAGE_COLORS: Record<string, string> = {
  SORTING: '#6366f1',
  CRUSHING: '#f59e0b',
  WASHING: '#3b82f6',
  DRYING: '#10b981',
  RECRUSHING: '#f97316',
  RECYCLING: '#8b5cf6',
}

const COLOR_PALETTE = [
  '#1e3a8a','#f59e0b','#10b981','#ef4444','#8b5cf6',
  '#3b82f6','#f97316','#6366f1','#ec4899','#14b8a6',
  '#a3e635','#64748b',
]

// ── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-0.5 text-base font-black tabular-nums text-zinc-950 sm:text-lg">{value}</p>
      {sub && <p className="mt-0.5 text-[10px] text-zinc-500">{sub}</p>}
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-4 text-sm font-bold text-zinc-800">{children}</h2>
}

function ChartBox({ title, children, height = 280 }: { title: string; children: React.ReactNode; height?: number }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <p className="mb-3 text-xs font-semibold text-zinc-600">{title}</p>
      <div style={{ height }}>{children}</div>
    </div>
  )
}

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ color: string; name: string; value: number }>; label?: string }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-3 shadow-lg text-xs">
      <p className="mb-1.5 font-semibold text-zinc-700">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-zinc-500">{p.name}:</span>
          <span className="font-semibold tabular-nums">{Number(p.value || 0).toLocaleString()}</span>
        </div>
      ))}
    </div>
  )
}

// ── Overview tab ─────────────────────────────────────────────────────────────

function OverviewTab({ data }: { data: PipelineReport }) {
  const s = data.summary

  // Pipeline funnel data
  const funnelData = data.byStage.filter(r => r.inputKg > 0).map(r => ({
    name: r.label,
    'Input kg': r.inputKg,
    'Usable kg': r.usableKg,
    'Waste kg': r.wasteKg,
  }))

  // Yield comparison bar
  const yieldData = data.byStage.filter(r => r.runs > 0).map(r => ({
    name: r.label,
    'Yield %': r.yieldPct,
  }))

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard label="Scrap bought" value={fmtKg(s.scrapBoughtKg)} sub={`${fmt(s.scrapRuns)} purchases`} />
        <StatCard label="Crushing yield" value={`${s.crushingYieldPct}%`} sub={`${fmtKg(s.crushingUsableKg)} usable`} />
        <StatCard label="Washing yield" value={`${s.washingYieldPct}%`} sub={`${fmtKg(s.washingUsableKg)} usable`} />
        <StatCard label="Overall recovery" value={`${s.overallRecoveryPct}%`} sub="Scrap → usable material" />
        <StatCard label="Scrap cost/kg" value={fmtMoney(s.scrapCostPerKg)} sub="Average across period" />
        <StatCard label="Total sorting runs" value={fmt(s.sortingRuns)} />
        <StatCard label="Total crushing runs" value={fmt(s.crushingRuns)} />
        <StatCard label="Second grade" value={fmtKg(s.secondGradeKg)} sub="Recovered" />
      </div>

      {/* Pipeline funnel chart */}
      <ChartBox title="Pipeline flow — Input vs Usable kg by stage" height={300}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={funnelData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${(v/1000).toFixed(0)}t`} />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="Input kg" fill="#cbd5e1" radius={[3,3,0,0]} />
            <Bar dataKey="Usable kg" fill="#3b82f6" radius={[3,3,0,0]} />
            <Bar dataKey="Waste kg" fill="#fca5a5" radius={[3,3,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartBox>

      {/* Yield comparison */}
      <ChartBox title="Yield % comparison across stages" height={240}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={yieldData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="Yield %" radius={[3,3,0,0]}>
              {yieldData.map((_, i) => (
                <Cell key={i} fill={Object.values(STAGE_COLORS)[i] || '#3b82f6'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartBox>
    </div>
  )
}

// ── Trend tab ─────────────────────────────────────────────────────────────────

function TrendTab({ data }: { data: PipelineReport }) {
  const [activeStages, setActiveStages] = useState<Set<string>>(
    new Set(['CRUSHING', 'WASHING'])
  )
  const STAGES = ['SORTING', 'CRUSHING', 'WASHING', 'DRYING', 'RECRUSHING', 'RECYCLING']
  const LABELS: Record<string, string> = {
    SORTING: 'Sorting', CRUSHING: 'Crushing', WASHING: 'Washing',
    DRYING: 'Drying', RECRUSHING: 'Re-crushing', RECYCLING: 'Recycling',
  }

  const toggle = (s: string) => {
    setActiveStages(prev => {
      const next = new Set(prev)
      if (next.has(s)) { next.delete(s) } else { next.add(s) }
      return next
    })
  }

  // pivot: by date, one value per stage
  const dateSet = new Set(data.trend.map(t => t.businessDate))
  const dates = Array.from(dateSet).sort()

  // usable kg trend per stage per date
  const usableByDate = dates.map(date => {
    const row: Record<string, number | string> = { date: formatDate(date) }
    for (const run of data.trend.filter(t => t.businessDate === date)) {
      row[run.stage] = (Number(row[run.stage] || 0) + run.usableKg)
    }
    return row
  })

  // yield trend per stage per date
  const yieldByDate = dates.map(date => {
    const row: Record<string, number | string> = { date: formatDate(date) }
    const runsForDate = data.trend.filter(t => t.businessDate === date)
    for (const run of runsForDate) {
      row[run.stage] = run.yieldPct
    }
    return row
  })

  return (
    <div className="space-y-6">
      {/* Stage toggles */}
      <div className="flex flex-wrap gap-2">
        {STAGES.map(s => (
          <button
            key={s}
            onClick={() => toggle(s)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              activeStages.has(s)
                ? 'border-transparent text-white'
                : 'border-zinc-200 bg-white text-zinc-500'
            }`}
            style={activeStages.has(s) ? { background: STAGE_COLORS[s] } : {}}
          >
            {LABELS[s]}
          </button>
        ))}
      </div>

      <ChartBox title="Usable kg output trend by stage (daily)" height={300}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={usableByDate} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {STAGES.filter(s => activeStages.has(s)).map(s => (
              <Line key={s} type="monotone" dataKey={s} name={LABELS[s]}
                stroke={STAGE_COLORS[s]} strokeWidth={2} dot={false}
                connectNulls={true} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>

      <ChartBox title="Yield % trend by stage (daily)" height={280}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={yieldByDate} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip content={<CustomTooltip />} formatter={(v) => [`${v ?? 0}%`]} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {STAGES.filter(s => activeStages.has(s)).map(s => (
              <Line key={s} type="monotone" dataKey={s} name={LABELS[s]}
                stroke={STAGE_COLORS[s]} strokeWidth={2} dot={false}
                connectNulls={true} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartBox>
    </div>
  )
}

// ── Stages tab (per-stage detail table + charts) ──────────────────────────────

function StagesTab({ data }: { data: PipelineReport }) {
  return (
    <div className="space-y-6">
      {/* Summary comparison chart: input vs usable vs waste */}
      <ChartBox title="Stage-by-stage kg comparison" height={300}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data.byStage.filter(r => r.inputKg > 0)}
            margin={{ top: 0, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="inputKg" name="Input kg" fill="#cbd5e1" radius={[3,3,0,0]} />
            <Bar dataKey="usableKg" name="Usable kg" fill="#3b82f6" radius={[3,3,0,0]} />
            <Bar dataKey="wasteKg" name="Waste kg" fill="#fca5a5" radius={[3,3,0,0]} />
            <Bar dataKey="secondGradeKg" name="2nd grade kg" fill="#fde68a" radius={[3,3,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartBox>

      {/* Detail table */}
      <div>
        <SectionTitle>Stage detail</SectionTitle>
        <div className="overflow-x-auto rounded-lg border border-zinc-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50">
              <tr>
                {['Stage','Runs','Input kg','Usable kg','Waste kg','2nd grade','Yield %','Cost/kg'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.byStage.map(r => (
                <tr key={r.stage} className={r.runs === 0 ? 'opacity-40' : ''}>
                  <td className="px-3 py-3 font-semibold text-zinc-900">{r.label}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{r.runs}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{fmt(r.inputKg)}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{fmt(r.usableKg)}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{fmt(r.wasteKg)}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{fmt(r.secondGradeKg)}</td>
                  <td className={`px-3 py-3 tabular-nums font-semibold ${yieldColor(r.yieldPct)}`}>
                    {r.runs > 0 ? `${r.yieldPct}%` : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">
                    {r.totalCost > 0 ? fmtMoney(r.costPerKg) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ── Costs tab ─────────────────────────────────────────────────────────────────

// @ts-expect-error kept for future costs tab
function CostsTab({ data }: { data: PipelineReport }) {
  const costsWithData = data.costBreakdown.filter(r => r.totalCost > 0)

  const stackedData = costsWithData.map(r => ({
    name: r.label,
    Labour: r.labourCost,
    Energy: r.energyCost,
    Chemical: r.chemicalCost,
    Detergent: r.detergentCost,
    Other: r.otherCost,
  }))

  // Totals for pie
  const totals = costsWithData.reduce(
    (acc, r) => ({
      Labour: acc.Labour + r.labourCost,
      Energy: acc.Energy + r.energyCost,
      Chemical: acc.Chemical + r.chemicalCost,
      Detergent: acc.Detergent + r.detergentCost,
      Other: acc.Other + r.otherCost,
    }),
    { Labour: 0, Energy: 0, Chemical: 0, Detergent: 0, Other: 0 }
  )
  const pieData = Object.entries(totals)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value: Math.round(value) }))

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartBox title="Processing cost by stage (stacked)" height={300}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stackedData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `₦${(v/1000).toFixed(0)}k`} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Labour" stackId="a" fill="#6366f1" />
              <Bar dataKey="Energy" stackId="a" fill="#f59e0b" />
              <Bar dataKey="Chemical" stackId="a" fill="#3b82f6" />
              <Bar dataKey="Detergent" stackId="a" fill="#10b981" />
              <Bar dataKey="Other" stackId="a" fill="#94a3b8" radius={[3,3,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>

        <ChartBox title="Cost mix (all stages combined)" height={300}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }) => `${name ?? ''} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false}>
                {pieData.map((_, i) => <Cell key={i} fill={COLOR_PALETTE[i % COLOR_PALETTE.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => `NGN ${Number(v ?? 0).toLocaleString()}`} />
            </PieChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>

      {/* Cost detail table */}
      {costsWithData.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-zinc-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50">
              <tr>
                {['Stage','Labour','Energy','Chemical','Detergent','Other','Total'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {costsWithData.map(r => (
                <tr key={r.stage}>
                  <td className="px-3 py-3 font-semibold text-zinc-900">{r.label}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{r.labourCost > 0 ? fmtMoney(r.labourCost) : '—'}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{r.energyCost > 0 ? fmtMoney(r.energyCost) : '—'}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{r.chemicalCost > 0 ? fmtMoney(r.chemicalCost) : '—'}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{r.detergentCost > 0 ? fmtMoney(r.detergentCost) : '—'}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{r.otherCost > 0 ? fmtMoney(r.otherCost) : '—'}</td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-zinc-950">{fmtMoney(r.totalCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Scrap buying tab ──────────────────────────────────────────────────────────

function ScrapTab({ data }: { data: PipelineReport }) {
  const buying = data.scrapBuying

  // Color breakdown pie
  const colorPieData = data.colorBreakdown.slice(0, 10).map(c => ({ name: c.color, value: c.kg }))

  // Supplier bar
  const supplierBar = buying.bySupplier.slice(0, 10).map(s => ({
    name: s.name.length > 15 ? s.name.slice(0, 13) + '…' : s.name,
    'kg': s.kg,
    'cost': s.cost,
  }))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total bought" value={fmtKg(buying.totalKg)} sub={`${buying.runs} purchases`} />
        <StatCard label="Total cost" value={fmtMoney(buying.totalCost)} />
        <StatCard label="Avg cost/kg" value={fmtMoney(buying.costPerKg)} />
        <StatCard label="Suppliers" value={String(buying.bySupplier.length)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartBox title="Scrap bought by supplier (kg)" height={280}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={supplierBar} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={100} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="kg" name="kg" fill="#3b82f6" radius={[0,3,3,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>

        <ChartBox title="Colour breakdown (kg)" height={280}>
          {colorPieData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={colorPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }) => `${name ?? ''} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false}>
                  {colorPieData.map((_, i) => <Cell key={i} fill={COLOR_PALETTE[i % COLOR_PALETTE.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => `${Number(v ?? 0).toLocaleString()} kg`} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="flex h-full items-center justify-center text-sm text-zinc-400">No colour data for this period</p>
          )}
        </ChartBox>
      </div>

      {/* Supplier table */}
      {buying.bySupplier.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-zinc-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50">
              <tr>
                {['Supplier','Purchases','Total kg','Total cost','Cost/kg'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {buying.bySupplier.map((s, i) => (
                <tr key={i}>
                  <td className="px-3 py-3 font-medium text-zinc-900">{s.name}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{s.runs}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{fmtKg(s.kg)}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{fmtMoney(s.cost)}</td>
                  <td className="px-3 py-3 tabular-nums text-zinc-700">{s.kg > 0 ? fmtMoney(s.cost / s.kg) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Color detail */}
      {data.colorBreakdown.length > 0 && (
        <div>
          <SectionTitle>Colour breakdown detail</SectionTitle>
          <div className="overflow-x-auto rounded-lg border border-zinc-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50">
                <tr>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">Colour</th>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">kg</th>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.colorBreakdown.map((c, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2.5 font-semibold text-zinc-900">{c.color}</td>
                    <td className="px-3 py-2.5 tabular-nums text-zinc-700">{fmtKg(c.kg)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 rounded-full bg-blue-500" style={{ width: `${Math.max(4, c.pct)}%` }} />
                        <span className="tabular-nums text-xs text-zinc-600">{c.pct}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function ReportPage() {
  const [from, setFrom] = useState(yymmddToInput(monthStartKey()))
  const [to, setTo] = useState(yymmddToInput(todayKey()))
  const [appliedFrom, setAppliedFrom] = useState(monthStartKey())
  const [appliedTo, setAppliedTo] = useState(todayKey())

  const report = useQuery({
    queryKey: ['pipeline-report', appliedFrom, appliedTo],
    queryFn: async () => {
      const { data } = await api.get('/reports/pipeline', {
        params: { from: appliedFrom, to: appliedTo },
      })
      return data.data as PipelineReport
    },
  })

  const apply = () => {
    const f = inputToYymmdd(from)
    const t = inputToYymmdd(to)
    if (f && t) { setAppliedFrom(f); setAppliedTo(t) }
  }

  const setPreset = (months: number) => {
    const start = new Date()
    start.setMonth(start.getMonth() - months + 1)
    start.setDate(1)
    const y = String(start.getFullYear()).slice(2)
    const m = String(start.getMonth() + 1).padStart(2, '0')
    const fromBiz = `${y}${m}01`
    const toBiz = todayKey()
    setFrom(yymmddToInput(fromBiz))
    setTo(yymmddToInput(toBiz))
    setAppliedFrom(fromBiz)
    setAppliedTo(toBiz)
  }

  const d = report.data

  return (
    <PageLayout title="Pipeline report">
      {/* Date controls */}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          <Input type="date" value={from} onChange={e => setFrom(e.target.value)} className="h-8 flex-1 min-w-[125px] sm:w-34 sm:flex-none text-xs" />
          <span className="text-zinc-400 text-xs">to</span>
          <Input type="date" value={to} onChange={e => setTo(e.target.value)} className="h-8 flex-1 min-w-[125px] sm:w-34 sm:flex-none text-xs" />
          <Button size="sm" className="h-8 px-2.5 text-xs" onClick={apply}>Apply</Button>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setPreset(1)}>This month</Button>
          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setPreset(3)}>3 months</Button>
          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setPreset(6)}>6 months</Button>
        </div>
      </div>

      {report.isLoading && (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-400">
          Loading report…
        </div>
      )}

      {report.isError && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Could not load report. {(report.error as { response?: { data?: { err?: string } } })?.response?.data?.err || ''}
        </p>
      )}

      {d && (
        <Tabs defaultValue="overview" className="w-full">
          <div className="mb-3 overflow-x-auto pb-0.5">
            <TabsList className="inline-flex h-8 w-max min-w-full sm:grid sm:w-full sm:grid-cols-4">
              <TabsTrigger value="overview" className="px-2.5 text-xs">Overview</TabsTrigger>
              <TabsTrigger value="stages" className="px-2.5 text-xs">Stages</TabsTrigger>
              <TabsTrigger value="trend" className="px-2.5 text-xs">Trend</TabsTrigger>
              <TabsTrigger value="scrap" className="px-2.5 text-xs">Scrap buying</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="overview"><OverviewTab data={d} /></TabsContent>
          <TabsContent value="stages"><StagesTab data={d} /></TabsContent>
          <TabsContent value="trend"><TrendTab data={d} /></TabsContent>
          <TabsContent value="scrap"><ScrapTab data={d} /></TabsContent>
        </Tabs>
      )}

      {d && !report.isLoading && !d.summary.scrapBoughtKg && !d.summary.crushingRuns && (
        <p className="mt-6 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-6 text-center text-sm text-zinc-500">
          No pipeline activity recorded for this period.
        </p>
      )}
    </PageLayout>
  )
}
