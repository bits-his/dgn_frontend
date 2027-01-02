import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Layers,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Lock,
} from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getEffectiveOrgId, hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { cn } from '@/lib/utils'

type Preview = {
  periodKey: string
  periodLabel: string
  expensePool: number
  expenseCount: number
  expenseBreakdown: { label: string; amount: number }[]
  payrollGross: number
  directLabourOffset: number
  payrollPool: number
  payrollRunCount: number
  totalPool: number
  basisKg: number
  ratePerKg: number
  batchCount: number
  basisBatches: {
    batchNumber: string
    materialName: string | null
    qtyOut: number
    share: number
    overheadAmount: number
  }[]
  alreadyAllocated: boolean
  allocationNumber: string | null
}

type PeriodRow = {
  periodKey: string
  label: string
  allocated: boolean
}

type Allocation = {
  id: number
  allocationNumber: string
  periodKey: string
  periodLabel: string
  basisKg: number
  expensePool: number
  payrollPool: number
  totalPool: number
  ratePerKg: number
  batchCount: number
  status: 'ALLOCATED' | 'REVERSED'
  notes?: string
  allocatedBy?: string
  reversedBy?: string
  reversedAt?: string
  createdAt: string
}

function fmt(n: number | null | undefined) {
  if (n == null) return '0'
  return n.toLocaleString(undefined, { maximumFractionDigits: 1 })
}

function money(n: number | null | undefined) {
  if (n == null) return '₦0'
  return `₦${Math.round(n).toLocaleString()}`
}

export function OverheadPage({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const orgId = getEffectiveOrgId(user)
  const canAllocate =
    hasPermission(user, 'overhead.allocate') ||
    user?.roleCode === 'ADMIN' ||
    user?.roleCode === 'SUPER_ADMIN' ||
    user?.roleCode === 'FACTORY_MANAGER'

  const [periodKey, setPeriodKey] = useState<string>('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const periods = useQuery({
    queryKey: ['overhead-periods', orgId],
    queryFn: async () => {
      const { data } = await api.get('/overhead/periods')
      return data.data as PeriodRow[]
    },
  })

  const preview = useQuery({
    queryKey: ['overhead-preview', orgId, periodKey],
    queryFn: async () => {
      const url = periodKey ? `/overhead/preview?periodKey=${encodeURIComponent(periodKey)}` : '/overhead/preview'
      const { data } = await api.get(url)
      return data.data as Preview
    },
  })

  const history = useQuery({
    queryKey: ['overhead-history', orgId],
    queryFn: async () => {
      const { data } = await api.get('/overhead/history')
      return data.data as Allocation[]
    },
  })

  const refresh = () => {
    void preview.refetch()
    void history.refetch()
    void periods.refetch()
    void queryClient.invalidateQueries({ queryKey: ['costs-overview'] })
    void queryClient.invalidateQueries({ queryKey: ['costs-recycled'] })
  }

  const allocate = async () => {
    if (!preview.data) return
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      const { data } = await api.post('/overhead/allocate', {
        periodKey: preview.data.periodKey,
        notes,
      })
      setMessage(data.message)
      setNotes('')
      refresh()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not allocate overhead'))
      }
    } finally {
      setBusy(false)
    }
  }

  const p = preview.data

  const content = (
    <div className="space-y-3">
      {/* Compact Period & Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/90 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-zinc-700">Month</span>
          <Select
            value={periodKey || 'CURRENT'}
            onValueChange={(val) => {
              setPeriodKey(val === 'CURRENT' ? '' : val)
              setMessage(null)
              setError(null)
            }}
          >
            <SelectTrigger className="h-8 w-52 text-xs font-semibold">
              <SelectValue placeholder="Current month" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="CURRENT" className="text-xs">Current month</SelectItem>
              {(periods.data ?? []).map((row) => (
                <SelectItem key={row.periodKey} value={row.periodKey} className="text-xs">
                  {row.label} {row.allocated ? '· Closed' : '· Open'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {p ? (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span>
              Output basis: <strong className="text-zinc-800">{fmt(p.basisKg)} kg</strong> ({p.batchCount} batch{p.batchCount === 1 ? '' : 'es'})
            </span>
          </div>
        ) : null}
      </div>

      {p ? (
        <>
          {/* Compact 4-tile summary strip */}
          <div className="grid grid-cols-2 divide-x divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white lg:grid-cols-4 lg:divide-y-0">
            <div className="px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Factory bills</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-zinc-900 sm:text-base">{money(p.expensePool)}</p>
              <p className="text-[10px] text-zinc-400">{p.expenseCount} approved expenses</p>
            </div>
            <div className="px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Net payroll pool</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-zinc-900 sm:text-base">{money(p.payrollPool)}</p>
              <p className="text-[10px] text-zinc-400">
                {p.directLabourOffset > 0
                  ? `${money(p.payrollGross)} − ${money(p.directLabourOffset)} batch labour`
                  : `${p.payrollRunCount} payroll run${p.payrollRunCount === 1 ? '' : 's'}`}
              </p>
            </div>
            <div className="px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Total pool</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-zinc-900 sm:text-base">{money(p.totalPool)}</p>
              <p className="text-[10px] text-zinc-400">To spread over {p.periodLabel}</p>
            </div>
            <div className="bg-emerald-50/40 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Overhead rate</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700 sm:text-base">
                {p.ratePerKg > 0 ? `${money(p.ratePerKg)}/kg` : '₦0/kg'}
              </p>
              <p className="text-[10px] text-zinc-500">{fmt(p.basisKg)} kg output</p>
            </div>
          </div>

          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
            {/* Left: Pool formula, expense mix & batches */}
            <div className="space-y-3">
              <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
                <h3 className="text-xs font-semibold text-zinc-900">How this rate is calculated</h3>
                <div className="mt-2 divide-y divide-zinc-100 text-xs">
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-zinc-600">Approved factory bills ({p.expenseCount})</span>
                    <span className="font-semibold tabular-nums">{money(p.expensePool)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-zinc-600">Approved payroll ({p.payrollRunCount} runs)</span>
                    <span className="font-semibold tabular-nums">{money(p.payrollGross)}</span>
                  </div>
                  {p.directLabourOffset > 0 ? (
                    <div className="flex items-center justify-between py-1.5 text-amber-800">
                      <span>Less direct labour already on batches</span>
                      <span className="font-semibold tabular-nums">− {money(p.directLabourOffset)}</span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between py-1.5 font-semibold">
                    <span className="text-zinc-900">Net monthly pool</span>
                    <span className="tabular-nums text-zinc-900">{money(p.totalPool)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 text-zinc-600">
                    <span>Divided by dried output</span>
                    <span className="font-semibold tabular-nums">{fmt(p.basisKg)} kg</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 font-bold text-emerald-700">
                    <span>Rate per kg</span>
                    <span className="tabular-nums">{money(p.ratePerKg)} / kg</span>
                  </div>
                </div>

                {p.expenseBreakdown.length > 0 ? (
                  <div className="mt-3 border-t border-zinc-100 pt-2.5">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                      Expense categories in pool
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {p.expenseBreakdown.map((row) => (
                        <span
                          key={row.label}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px]"
                        >
                          <span className="text-zinc-600">{row.label}:</span>
                          <strong className="tabular-nums text-zinc-900">{money(row.amount)}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              {p.basisBatches.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                  <div className="border-b border-zinc-100 px-3.5 py-2">
                    <h4 className="text-xs font-semibold text-zinc-900">
                      {p.alreadyAllocated ? 'Batches carrying overhead' : 'Eligible batches'} ({p.basisBatches.length})
                    </h4>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-100 bg-zinc-50/60 text-[10px] uppercase tracking-wide text-zinc-500">
                        <tr>
                          <th className="px-3 py-1.5">Batch</th>
                          <th className="px-3 py-1.5 text-right">Output</th>
                          <th className="px-3 py-1.5 text-right">Share</th>
                          <th className="px-3 py-1.5 text-right">Overhead</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {p.basisBatches.map((row) => (
                          <tr key={row.batchNumber} className="hover:bg-zinc-50/70">
                            <td className="px-3 py-1.5">
                              <Link
                                to={`/batches/${row.batchNumber}`}
                                className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--accent-strong)] hover:underline"
                              >
                                {row.batchNumber}
                                <ExternalLink className="size-3 text-zinc-400" />
                              </Link>
                              {row.materialName ? (
                                <span className="ml-1.5 text-[11px] text-zinc-400">{row.materialName}</span>
                              ) : null}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{fmt(row.qtyOut)} kg</td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-zinc-500">
                              {(row.share * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-emerald-700">
                              {money(row.overheadAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Right: Month close console */}
            <div className="rounded-lg border border-zinc-200 bg-white p-3.5 space-y-3 lg:sticky lg:top-20">
              <div className="flex items-center gap-1.5 border-b border-zinc-100 pb-2">
                <Lock className="size-3.5 text-zinc-500" />
                <h3 className="text-xs font-semibold text-zinc-900">Close {p.periodLabel}</h3>
              </div>

              {p.alreadyAllocated ? (
                <div className="space-y-2 text-xs">
                  <div className="flex items-start gap-2 rounded-md border border-teal-200 bg-teal-50 p-2.5 text-teal-900">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-600" />
                    <div>
                      <p className="font-semibold">Closed as {p.allocationNumber}</p>
                      <p className="mt-0.5 text-[11px] text-teal-800/80">
                        Overhead is loaded onto batches. To change bills or payroll for this month, reverse below first.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[11px] leading-relaxed text-zinc-600">
                    Stamps <strong className="text-zinc-900">{money(p.ratePerKg)}/kg</strong> onto this month&apos;s output so batch costs and profit reports include shared bills and wages.
                  </p>
                  <Input
                    className="h-8 text-xs"
                    placeholder="Optional close note…"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                  {p.basisKg <= 0 ? (
                    <div className="flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                      <span>No dried output recorded in {p.periodLabel} yet.</span>
                    </div>
                  ) : null}
                  <Button
                    size="sm"
                    className="h-8 w-full gap-1.5 text-xs font-semibold"
                    disabled={canAllocate ? busy || p.totalPool <= 0 || p.basisKg <= 0 : true}
                    onClick={allocate}
                  >
                    <Layers className="size-3.5" />
                    {busy ? 'Allocating…' : `Allocate ${money(p.totalPool)}`}
                  </Button>
                  {!canAllocate ? (
                    <p className="text-center text-[10px] text-zinc-400">
                      Manager or admin permission required to close period.
                    </p>
                  ) : null}
                </div>
              )}

              {message ? (
                <div className="flex items-center gap-1.5 rounded-md border border-teal-200 bg-teal-50 p-2 text-[11px] font-medium text-teal-800">
                  <CheckCircle2 className="size-3.5 shrink-0 text-teal-600" />
                  <span>{message}</span>
                </div>
              ) : null}

              {error ? (
                <div className="flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 p-2 text-[11px] font-medium text-red-700">
                  <AlertCircle className="size-3.5 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              ) : null}
            </div>
          </div>
        </>
      ) : null}

      {/* History */}
      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
        <div className="border-b border-zinc-100 px-3.5 py-2">
          <h3 className="text-xs font-semibold text-zinc-900">Allocation history</h3>
        </div>
        <div className="overflow-x-auto">
          {history.data && history.data.length > 0 ? (
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-zinc-100 bg-zinc-50/60 text-[10px] uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Ref #</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Output</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Bills</th>
                  <th className="px-3 py-2 text-right">Wages</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {history.data.map((row) => (
                  <AllocationRow
                    key={row.id}
                    row={row}
                    canAllocate={canAllocate}
                    onChanged={refresh}
                  />
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-5 text-center text-xs text-zinc-400">
              No closed months yet. Unallocated bills and payroll are deducted directly in Reports.
            </p>
          )}
        </div>
      </div>
    </div>
  )

  if (embedded) return content

  return (
    <PageLayout
      title={
        <div className="flex flex-wrap items-center gap-2">
          <span>Overhead</span>
          {p?.alreadyAllocated ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
              <CheckCircle2 className="size-3 text-teal-600" />
              {p.periodLabel} closed
            </span>
          ) : p ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              {p.periodLabel} open
            </span>
          ) : null}
        </div>
      }
      description="Spread monthly factory bills and payroll into batch costs"
      actions={
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs font-medium"
          onClick={refresh}
          disabled={preview.isFetching}
        >
          <RefreshCw className={cn('size-3.5', preview.isFetching && 'animate-spin')} />
          <span>Refresh</span>
        </Button>
      }
    >
      {content}
    </PageLayout>
  )
}

function AllocationRow({
  row,
  canAllocate,
  onChanged,
}: {
  row: Allocation
  canAllocate: boolean
  onChanged: () => void
}) {
  const [reversing, setReversing] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reverse = async () => {
    setError(null)
    setBusy(true)
    try {
      await api.post(`/overhead/${row.allocationNumber}/reverse`, { reason })
      setReversing(false)
      setReason('')
      onChanged()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not reverse the allocation'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <tr className="hover:bg-zinc-50/70">
        <td className="px-3 py-2">
          <p className="font-semibold text-zinc-900">{row.periodLabel}</p>
          {row.notes ? <p className="text-[11px] text-zinc-400">{row.notes}</p> : null}
        </td>
        <td className="px-3 py-2 font-mono font-semibold text-zinc-700">{row.allocationNumber}</td>
        <td className="px-3 py-2">
          <span
            className={cn(
              'inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase',
              row.status === 'ALLOCATED'
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : 'border-zinc-200 bg-zinc-100 text-zinc-600',
            )}
          >
            {row.status}
          </span>
        </td>
        <td className="px-3 py-2 text-right tabular-nums">{fmt(row.basisKg)} kg</td>
        <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
          {money(row.ratePerKg)}/kg
        </td>
        <td className="px-3 py-2 text-right tabular-nums text-zinc-600">{money(row.expensePool)}</td>
        <td className="px-3 py-2 text-right tabular-nums text-zinc-600">{money(row.payrollPool)}</td>
        <td className="px-3 py-2 text-right font-bold tabular-nums">{money(row.totalPool)}</td>
        <td className="px-3 py-2 text-right">
          {row.status === 'ALLOCATED' && canAllocate && !reversing ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1 border-red-200 px-2 text-xs font-medium text-red-600 hover:bg-red-50"
              onClick={() => setReversing(true)}
            >
              <RotateCcw className="size-3" />
              Reverse
            </Button>
          ) : null}
        </td>
      </tr>
      {reversing ? (
        <tr className="border-b border-red-200 bg-red-50/40">
          <td colSpan={9} className="p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="h-8 max-w-sm flex-1 bg-white text-xs"
                placeholder={`Reason to reverse ${row.allocationNumber}…`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setReversing(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                className="h-8 bg-red-600 text-xs font-semibold text-white hover:bg-red-700"
                disabled={busy || !reason.trim()}
                onClick={reverse}
              >
                {busy ? 'Reversing…' : 'Confirm reverse'}
              </Button>
            </div>
            {error ? <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p> : null}
          </td>
        </tr>
      ) : null}
    </>
  )
}
