import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import type { AccessibleFactory } from '@/lib/auth'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { DateRangePreset } from '@/components/DateRangePreset'
import { dateRangeIsoBounds, dateRangeLabel, type DateRangeState } from '@/lib/dateRange'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

type FactoryReportRow = {
  id: number
  name: string
  factoryType: string
  revenue: number
  expenses: number
  profit: number
  receivables: number
  saleCount: number
  batchCount: number
  scrapKg: number
  stockQty: number
}

type ReportData = {
  from: string | null
  to: string | null
  rangePreset?: string
  label?: string
  factories: FactoryReportRow[]
  totals: {
    grossRevenue: number
    interCompanyElimination: number
    interCompanyTransfers?: number
    netRevenue: number
    expenses: number
    profit: number
    receivables: number
    scrapKg: number
    stockQty: number
  }
}

export function GroupReportsPage() {
  const [rangeState, setRangeState] = useState<DateRangeState>({ rangePreset: 'this_month' })
  const [selectedOrgId, setSelectedOrgId] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const bounds = dateRangeIsoBounds(rangeState)
  const label = dateRangeLabel(rangeState)

  const q = useQuery({
    queryKey: ['group-reports', rangeState, typeFilter, selectedOrgId],
    queryFn: async () => {
      const { data } = await api.get('/group/reports', {
        params: {
          rangePreset: rangeState.rangePreset,
          from: bounds.from,
          to: bounds.to,
          factoryType: typeFilter === 'all' ? undefined : typeFilter,
          factoryId: selectedOrgId === 'all' ? undefined : selectedOrgId,
        },
      })
      return data.data as ReportData
    },
  })

  const factoriesQ = useQuery({
    queryKey: ['group-factories'],
    queryFn: async () => {
      const { data } = await api.get('/group/factories')
      return (data.data || []) as AccessibleFactory[]
    },
  })

  const d = q.data
  const catalog = (factoriesQ.data || []).filter((f) => f.factoryType !== 'GROUP')
  const typeOptions = Array.from(new Set(catalog.map((f) => f.factoryType).filter(Boolean)))
  const visibleFactories = typeFilter === 'all'
    ? catalog
    : catalog.filter((f) => f.factoryType === typeFilter)
  const selected = selectedOrgId !== 'all'
    ? (d?.factories || []).find((f) => String(f.id) === selectedOrgId) || null
    : null

  const chartData = (d?.factories || []).map((f) => ({
    name: f.name.length > 18 ? `${f.name.slice(0, 16)}…` : f.name,
    Revenue: Math.round(f.revenue),
    Expenses: Math.round(f.expenses),
    Profit: Math.round(f.profit),
  }))

  return (
    <PageLayout
      title="Group reports"
      description={`Compare sub-factories or pick one · ${label}`}
      actions={<DateRangePreset value={rangeState} onChange={setRangeState} />}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Select
            value={typeFilter}
            onValueChange={(value) => {
              setTypeFilter(value)
              setSelectedOrgId('all')
            }}
          >
            <SelectTrigger className="h-8 w-[150px] text-xs bg-white">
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
          <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
            <SelectTrigger className="h-8 w-[180px] text-xs bg-white">
              <SelectValue placeholder="Sub-factory" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All sub-factories</SelectItem>
              {visibleFactories.map((f) => (
                <SelectItem key={f.id} value={String(f.id)} className="text-xs">
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-slate-500">{bounds.from} to {bounds.to}</p>
        </div>

        {visibleFactories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedOrgId('all')}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-semibold transition',
                selectedOrgId === 'all'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
              )}
            >
              All factories
            </button>
            {visibleFactories.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedOrgId(String(f.id))}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-semibold transition',
                  selectedOrgId === String(f.id)
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                )}
              >
                {f.name}
              </button>
            ))}
          </div>
        )}

        {q.isLoading ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
              ))}
            </div>
            <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
          </div>
        ) : !d ? (
          <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700">Could not load reports.</p>
        ) : selected ? (
          /* Single factory report view */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{selected.name}</h2>
                <p className="text-[11px] text-slate-500">
                  {selected.factoryType.replace('_', ' ')} · {selected.saleCount} sales · {selected.batchCount} batches
                </p>
              </div>
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" asChild>
                <Link to={`/group/factories/${selected.id}`}>
                  Open command centre
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Revenue" value={formatMoney(selected.revenue, 'NGN', { maximumFractionDigits: 0 })} />
              <Stat label="Expenses" value={formatMoney(selected.expenses, 'NGN', { maximumFractionDigits: 0 })} />
              <Stat
                label="Profit"
                value={formatMoney(selected.profit, 'NGN', { maximumFractionDigits: 0 })}
                sub={selected.revenue > 0 ? `${((selected.profit / selected.revenue) * 100).toFixed(1)}% margin` : undefined}
                tone={selected.profit < 0 ? 'bad' : 'good'}
              />
              <Stat label="Receivables" value={formatMoney(selected.receivables, 'NGN', { maximumFractionDigits: 0 })} tone={selected.receivables > 0 ? 'warn' : 'neutral'} />
              <Stat label="Scrap bought" value={`${selected.scrapKg.toLocaleString()} kg`} />
              <Stat label="Stock on hand" value={selected.stockQty.toLocaleString()} />
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Revenue, expenses &amp; profit</h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: 'Revenue', Amount: Math.round(selected.revenue) },
                      { name: 'Expenses', Amount: Math.round(selected.expenses) },
                      { name: 'Profit', Amount: Math.round(selected.profit) },
                    ]}
                    margin={{ top: 4, right: 8, left: -10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val) => formatMoney(Number(val || 0), 'NGN', { maximumFractionDigits: 0 })}
                      contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#e2e8f0' }}
                    />
                    <Bar dataKey="Amount" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        ) : (
          /* All factories comparison view */
          <>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Stat
                label="Sales revenue"
                value={formatMoney(d.totals.netRevenue, 'NGN', { maximumFractionDigits: 0 })}
                sub={(d.totals.interCompanyTransfers || 0) > 0
                  ? `Internal transfers ${formatMoney(d.totals.interCompanyTransfers || 0, 'NGN', { maximumFractionDigits: 0 })} kept separate`
                  : undefined}
              />
              <Stat label="Expenses" value={formatMoney(d.totals.expenses, 'NGN', { maximumFractionDigits: 0 })} />
              <Stat label="Net profit" value={formatMoney(d.totals.profit, 'NGN', { maximumFractionDigits: 0 })} tone={d.totals.profit < 0 ? 'bad' : 'good'} />
              <Stat label="Receivables" value={formatMoney(d.totals.receivables, 'NGN', { maximumFractionDigits: 0 })} tone={d.totals.receivables > 0 ? 'warn' : 'neutral'} />
            </div>

            {chartData.length > 0 && (
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-3 text-sm font-semibold text-slate-900">Factory comparison</h3>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val) => formatMoney(Number(val || 0), 'NGN', { maximumFractionDigits: 0 })}
                        contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#e2e8f0' }}
                      />
                      <Bar dataKey="Revenue" fill="#0f172a" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Expenses" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Factory</th>
                    <th className="px-3 py-2 text-right">Revenue</th>
                    <th className="px-3 py-2 text-right">Expenses</th>
                    <th className="px-3 py-2 text-right">Profit</th>
                    <th className="hidden px-3 py-2 text-right sm:table-cell">Receivables</th>
                    <th className="hidden px-3 py-2 text-right md:table-cell">Scrap kg</th>
                    <th className="hidden px-4 py-2 text-right md:table-cell">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {d.factories.map((f) => (
                    <tr
                      key={f.id}
                      onClick={() => setSelectedOrgId(String(f.id))}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900">{f.name}</p>
                        <p className="text-[10px] text-slate-500">{f.factoryType} · {f.saleCount} sales</p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatMoney(f.revenue, 'NGN', { maximumFractionDigits: 0 })}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{formatMoney(f.expenses, 'NGN', { maximumFractionDigits: 0 })}</td>
                      <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${f.profit < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                        {formatMoney(f.profit, 'NGN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="hidden px-3 py-2.5 text-right tabular-nums text-amber-700 sm:table-cell">{formatMoney(f.receivables, 'NGN', { maximumFractionDigits: 0 })}</td>
                      <td className="hidden px-3 py-2.5 text-right tabular-nums md:table-cell">{f.scrapKg.toLocaleString()}</td>
                      <td className="hidden px-4 py-2.5 text-right tabular-nums md:table-cell">{f.stockQty.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </PageLayout>
  )
}

function Stat({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string
  value: string
  sub?: string
  tone?: 'neutral' | 'good' | 'warn' | 'bad'
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p
        className={`mt-0.5 text-base font-bold tabular-nums ${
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
      {sub ? <p className="text-[10px] text-slate-500">{sub}</p> : null}
    </div>
  )
}
