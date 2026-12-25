import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, Check, Play, Trash2, Eye } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import CustomTable1 from '@/components/CustomTable1'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'

type PreviewLine = {
  employeeId: number
  name: string
  department: string | null
  payType: string
  payRate: number
  daysWorked: number
  daysAbsent: number
  hoursWorked: number
  overtimeHours: number
  piecesProduced: number
  basePay: number
  overtimePay: number
  deductions: number
  advanceBalance: number
  advanceRecovery: number
  loanDeduction?: number
  netPay: number
  attendanceDays: number
  overtimeUnpaid: boolean
}

type PayPreset = {
  id: string
  label: string
  periodKey: string
  periodStart: string
  periodEnd: string
}

type Preview = {
  periodKey: string
  periodLabel: string
  periodStart: string
  periodEnd: string
  isPartial: boolean
  presets: PayPreset[]
  lines: PreviewLine[]
  totals: {
    employeeCount: number
    totalBase: number
    totalOvertime: number
    totalGross: number
    totalAdvances: number
    totalDeductions: number
    totalNet: number
    noAttendanceCount: number
    unpaidOvertimeCount: number
  }
  existingRun: {
    runNumber: string
    status: string
    periodStart?: string | null
    periodEnd?: string | null
  } | null
}

type RunRow = {
  id: number
  runNumber: string
  periodLabel: string
  status: string
  employeeCount: number
  totalGross: number
  totalDeductions: number
  totalNet: number
  totalPaid: number
  outstanding: number
  preparedBy: string | null
  approvedBy: string | null
}

type RunLine = {
  id: number
  name: string | null
  employeeCode: string | null
  department: string | null
  payType: string
  payRate: number
  daysWorked: number
  daysAbsent: number
  hoursWorked: number
  overtimeHours: number
  piecesProduced: number
  basePay: number
  overtimePay: number
  bonus: number
  deductions: number
  netPay: number
  amountPaid: number
  outstanding: number
  paymentStatus: string
  notes: string | null
}

type RunDetail = RunRow & { notes: string | null; lines: RunLine[] }

const PAY_TYPE_LABEL: Record<string, string> = {
  MONTHLY: 'Monthly',
  DAILY: 'Daily',
  HOURLY: 'Hourly',
  PIECE_RATE: 'Per piece',
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function fmt(n: number) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })
}

export function PayrollPage() {
  const user = useAuthStore((s) => s.user)
  const canRun = hasPermission(user, 'payroll.run')

  const runs = useQuery({
    queryKey: ['payroll-runs'],
    queryFn: async () => {
      const { data } = await api.get('/payroll')
      return data.data as RunRow[]
    },
  })

  const runColumns = useMemo<ColumnDef<RunRow>[]>(
    () => [
      {
        accessorKey: 'periodLabel',
        header: 'Period & Run',
        cell: ({ row }) => (
          <Link
            to={`/payroll/${row.original.runNumber}`}
            className="block hover:opacity-80"
          >
            <p className="font-semibold text-xs text-zinc-900">{row.original.periodLabel}</p>
            <p className="font-mono text-[11px] text-teal-700 mt-0.5">
              {row.original.runNumber}
            </p>
          </Link>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const s = row.original.status
          return (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                s === 'PAID'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : s === 'APPROVED'
                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                    : s === 'DRAFT'
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              {s}
            </span>
          )
        },
      },
      {
        accessorKey: 'employeeCount',
        header: 'Workers',
        cell: ({ row }) => (
          <span className="text-xs font-medium text-zinc-700">
            {row.original.employeeCount}
          </span>
        ),
      },
      {
        accessorKey: 'totalGross',
        header: 'Gross Wage',
        cell: ({ row }) => (
          <span className="text-xs font-semibold tabular-nums text-zinc-900">
            {money(row.original.totalGross)}
          </span>
        ),
      },
      {
        accessorKey: 'totalNet',
        header: 'Net Wage Bill',
        cell: ({ row }) => (
          <span className="text-xs font-semibold tabular-nums text-teal-700">
            {money(row.original.totalNet)}
          </span>
        ),
      },
      {
        id: 'settled',
        header: 'Paid / Due',
        cell: ({ row }) => {
          const r = row.original
          return (
            <div>
              <p className="text-xs font-medium tabular-nums text-zinc-800">
                Paid: {money(r.totalPaid)}
              </p>
              {r.outstanding > 0 ? (
                <p className="text-[11px] font-semibold tabular-nums text-red-700">
                  Due: {money(r.outstanding)}
                </p>
              ) : (
                <p className="text-[11px] text-teal-700">All settled</p>
              )}
            </div>
          )
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs font-semibold"
              asChild
            >
              <Link to={`/payroll/${row.original.runNumber}`}>Open run</Link>
            </Button>
          </div>
        ),
      },
    ],
    []
  )

  const runTotals = useMemo(() => {
    if (!runs.data || runs.data.length === 0) return null
    return runs.data.reduce(
      (acc, r) => ({
        gross: acc.gross + (Number(r.totalGross) || 0),
        net: acc.net + (Number(r.totalNet) || 0),
        paid: acc.paid + (Number(r.totalPaid) || 0),
        due: acc.due + (Number(r.outstanding) || 0),
        workers: Math.max(acc.workers, Number(r.employeeCount) || 0),
      }),
      { gross: 0, net: 0, paid: 0, due: 0, workers: 0 }
    )
  }, [runs.data])

  return (
    <PageLayout
      title="Payroll"
      description="Select pay window → preview wages → create run. History is below."
    >
      <div className="space-y-2.5">
        {runTotals && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 text-[11px] text-zinc-600">
            <span>
              Net{' '}
              <span className="font-semibold tabular-nums text-teal-700">{money(runTotals.net)}</span>
            </span>
            <span className="text-zinc-300">·</span>
            <span>
              Paid{' '}
              <span className="font-semibold tabular-nums text-zinc-900">{money(runTotals.paid)}</span>
            </span>
            <span className="text-zinc-300">·</span>
            <span>
              Due{' '}
              <span
                className={`font-semibold tabular-nums ${
                  runTotals.due > 0 ? 'text-amber-700' : 'text-zinc-900'
                }`}
              >
                {money(runTotals.due)}
              </span>
            </span>
            <span className="text-zinc-300">·</span>
            <span>
              <span className="font-semibold text-zinc-900">{runs.data?.length ?? 0}</span> runs
              <span className="text-zinc-400"> · peak {runTotals.workers}</span>
            </span>
          </div>
        )}

        {canRun && <PayrollPreview onCreated={() => runs.refetch()} />}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-zinc-900">Run history</h2>
            <span className="text-[11px] text-zinc-500">{runs.data?.length ?? 0}</span>
          </div>
          <CustomTable1
            columns={runColumns}
            data={runs.data ?? []}
            loading={runs.isLoading}
          />
        </div>
      </div>
    </PageLayout>
  )
}

function isoToYymmdd(iso: string) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return ''
  return `${m[1].slice(2)}${m[2]}${m[3]}`
}

function PayrollPreview({ onCreated }: { onCreated: () => void }) {
  const queryClient = useQueryClient()
  const [periodKey, setPeriodKey] = useState('')
  const [rangeMode, setRangeMode] = useState<'H1' | 'H2' | 'FULL' | 'CUSTOM'>('H1')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [previewParams, setPreviewParams] = useState<{
    periodKey?: string
    periodStart?: string
    periodEnd?: string
  } | null>(null)

  const periods = useQuery({
    queryKey: ['overhead-periods'],
    queryFn: async () => {
      const { data } = await api.get('/overhead/periods')
      return data.data as { periodKey: string; label: string }[]
    },
  })

  const monthKey = periodKey || (periods.data?.[0]?.periodKey ?? '')

  const buildRangeParams = () => {
    const key = periodKey || undefined
    if (rangeMode === 'CUSTOM') {
      if (!customStart || !customEnd) return null
      return {
        periodKey: key,
        periodStart: isoToYymmdd(customStart) || customStart,
        periodEnd: isoToYymmdd(customEnd) || customEnd,
      }
    }
    if (!monthKey) return { periodKey: key }
    const yy = monthKey.slice(0, 2)
    const mm = monthKey.slice(2, 4)
    const lastDay = new Date(2000 + Number(yy), Number(mm), 0).getDate()
    const start = `${monthKey}01`
    const mid = `${monthKey}15`
    const second = `${monthKey}16`
    const end = `${monthKey}${String(lastDay).padStart(2, '0')}`
    if (rangeMode === 'H1') return { periodKey: monthKey, periodStart: start, periodEnd: mid }
    if (rangeMode === 'H2') return { periodKey: monthKey, periodStart: second, periodEnd: end }
    return { periodKey: monthKey, periodStart: start, periodEnd: end }
  }

  const preview = useQuery({
    queryKey: ['payroll-preview', previewParams],
    queryFn: async () => {
      const { data } = await api.get('/payroll/preview', {
        params: previewParams || {},
      })
      return data.data as Preview
    },
    enabled: Boolean(previewParams),
  })

  const runPreview = () => {
    setError(null)
    const params = buildRangeParams()
    if (!params) {
      setError('Pick a pay window (and both dates for custom).')
      return
    }
    setPreviewParams(params)
  }

  const create = async () => {
    if (!preview.data) return
    setError(null)
    setSaving(true)
    try {
      await api.post('/payroll', {
        periodKey: preview.data.periodKey,
        periodStart: preview.data.periodStart,
        periodEnd: preview.data.periodEnd,
        notes,
        recoverAdvances: true,
      })
      queryClient.invalidateQueries({ queryKey: ['payroll-runs'] })
      queryClient.invalidateQueries({ queryKey: ['payroll-preview'] })
      queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
      setPreviewParams(null)
      onCreated()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not create the payroll run'))
      }
    } finally {
      setSaving(false)
    }
  }

  const p = previewParams ? preview.data : undefined
  const canClickPreview = rangeMode !== 'CUSTOM' || Boolean(customStart && customEnd)

  const previewColumns = useMemo<ColumnDef<PreviewLine>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Worker',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-xs text-zinc-900">{row.original.name}</p>
            {row.original.department && (
              <p className="text-[11px] text-zinc-400">{row.original.department}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'payType',
        header: 'Basis',
        cell: ({ row }) => (
          <div>
            <p className="text-xs text-zinc-700">
              {PAY_TYPE_LABEL[row.original.payType] ?? row.original.payType}
            </p>
            <p className="text-[11px] text-zinc-400">{money(row.original.payRate)}</p>
          </div>
        ),
      },
      {
        accessorKey: 'daysWorked',
        header: 'Days',
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-zinc-800">
            {fmt(row.original.daysWorked)}
            {row.original.daysAbsent > 0 ? ` (${fmt(row.original.daysAbsent)} abs)` : ''}
          </span>
        ),
      },
      {
        accessorKey: 'hoursWorked',
        header: 'Hours',
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-zinc-800">
            {fmt(row.original.hoursWorked)}
          </span>
        ),
      },
      {
        accessorKey: 'overtimeHours',
        header: 'Overtime',
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-zinc-800">
            {row.original.overtimeHours > 0 ? `${fmt(row.original.overtimeHours)} hrs` : '—'}
          </span>
        ),
      },
      {
        id: 'deductions',
        header: 'Deductions',
        cell: ({ row }) => {
          const loan = Number(row.original.loanDeduction || 0)
          const total = Number(row.original.deductions ?? (row.original.advanceRecovery + loan))
          return total > 0 ? (
            <div className="tabular-nums text-xs">
              <span className="font-medium text-rose-700">−{money(total)}</span>
              {loan > 0 ? <p className="text-[10px] text-zinc-500">Loan {money(loan)}</p> : null}
            </div>
          ) : (
            <span className="text-xs text-zinc-400">—</span>
          )
        },
      },
      {
        id: 'advance',
        header: 'Advance',
        cell: ({ row }) =>
          row.original.advanceRecovery > 0 ? (
            <span className="tabular-nums text-xs text-amber-700 font-medium">
              −{money(row.original.advanceRecovery)}
            </span>
          ) : Number(row.original.advanceBalance) > 0 ? (
            <span className="text-[11px] text-zinc-400">
              owed {money(row.original.advanceBalance)}
            </span>
          ) : (
            <span className="text-xs text-zinc-400">—</span>
          ),
      },
      {
        accessorKey: 'netPay',
        header: 'Net pay',
        cell: ({ row }) => (
          <span className="font-semibold text-xs tabular-nums text-teal-700">
            {money(row.original.netPay)}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div className="rounded-lg border border-zinc-200/80 bg-white px-2.5 py-2.5 space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-2">
        <div className="grid grid-cols-2 gap-2 flex-1 sm:flex sm:flex-wrap sm:items-end">
          <div className="min-w-0 sm:w-40">
            <Label className="text-[10px] text-zinc-500 mb-0.5 block">Month</Label>
            <Select
              value={periodKey || 'CURRENT'}
              onValueChange={(val) => {
                setPeriodKey(val === 'CURRENT' ? '' : val)
                setPreviewParams(null)
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="This month" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CURRENT">This month</SelectItem>
                {(periods.data ?? []).map((row) => (
                  <SelectItem key={row.periodKey} value={row.periodKey}>
                    {row.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 sm:w-44">
            <Label className="text-[10px] text-zinc-500 mb-0.5 block">Pay window</Label>
            <Select
              value={rangeMode}
              onValueChange={(val) => {
                setRangeMode(val as typeof rangeMode)
                setPreviewParams(null)
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="H1">1st half (1–15)</SelectItem>
                <SelectItem value="H2">2nd half (16–end)</SelectItem>
                <SelectItem value="FULL">Full month</SelectItem>
                <SelectItem value="CUSTOM">Custom dates</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {rangeMode === 'CUSTOM' && (
            <>
              <div className="min-w-0 sm:w-36">
                <Label className="text-[10px] text-zinc-500 mb-0.5 block">From</Label>
                <Input
                  type="date"
                  className="h-8 text-xs"
                  value={customStart}
                  onChange={(e) => {
                    setCustomStart(e.target.value)
                    setPreviewParams(null)
                  }}
                />
              </div>
              <div className="min-w-0 sm:w-36">
                <Label className="text-[10px] text-zinc-500 mb-0.5 block">To</Label>
                <Input
                  type="date"
                  className="h-8 text-xs"
                  value={customEnd}
                  onChange={(e) => {
                    setCustomEnd(e.target.value)
                    setPreviewParams(null)
                  }}
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            className="h-8 px-3 text-xs font-semibold gap-1.5"
            disabled={!canClickPreview || preview.isFetching}
            onClick={runPreview}
          >
            <Eye className="size-3.5" />
            {preview.isFetching ? 'Loading…' : 'Preview'}
          </Button>
          {p && !p.existingRun && p.lines.length > 0 && (
            <Button
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5"
              disabled={saving}
              onClick={create}
            >
              <Play className="size-3.5" />
              {saving ? 'Creating…' : 'Create'}
            </Button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-zinc-500">
        Choose the pay window, click Preview, then Create. Advances deduct automatically.
      </p>

      {error && (
        <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 border border-red-200">
          {error}
        </p>
      )}

      {!previewParams && (
        <div className="rounded-md border border-dashed border-zinc-200 px-3 py-5 text-center text-[11px] text-zinc-500">
          Select month and pay window, then click <span className="font-semibold">Preview</span>.
        </div>
      )}

      {p && p.existingRun && (
        <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 border border-amber-200 font-medium">
          {p.periodLabel} overlaps{' '}
          <Link
            to={`/payroll/${p.existingRun.runNumber}`}
            className="font-semibold underline underline-offset-2"
          >
            {p.existingRun.runNumber}
          </Link>{' '}
          ({p.existingRun.status.toLowerCase()}). Open that run or pick another window.
        </p>
      )}

      {p && p.lines.length === 0 && (
        <p className="text-[11px] text-zinc-500">
          No payable attendance for {p.periodLabel}. Mark attendance and set wage rates first.
        </p>
      )}

      {p && p.lines.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-zinc-100 bg-zinc-50/80 px-2.5 py-1.5 text-[11px] text-zinc-600">
            <span>
              <span className="font-semibold text-zinc-900">{p.totals.employeeCount}</span> workers
            </span>
            <span className="text-zinc-300">·</span>
            <span>
              Base{' '}
              <span className="font-semibold tabular-nums text-zinc-900">
                {money(p.totals.totalBase)}
              </span>
            </span>
            <span className="text-zinc-300">·</span>
            <span>
              OT{' '}
              <span className="font-semibold tabular-nums text-zinc-900">
                {money(p.totals.totalOvertime)}
              </span>
            </span>
            {p.totals.totalAdvances > 0 && (
              <>
                <span className="text-zinc-300">·</span>
                <span>
                  Advances{' '}
                  <span className="font-semibold tabular-nums text-amber-700">
                    −{money(p.totals.totalAdvances)}
                  </span>
                </span>
              </>
            )}
            <span className="text-zinc-300">·</span>
            <span>
              Net{' '}
              <span className="font-semibold tabular-nums text-teal-700">
                {money(p.totals.totalNet)}
              </span>
            </span>
          </div>

          {p.totals.unpaidOvertimeCount > 0 && (
            <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 border border-amber-200">
              {p.totals.unpaidOvertimeCount} worker
              {p.totals.unpaidOvertimeCount === 1 ? '' : 's'} have OT hours with no overtime rate.
            </p>
          )}

          <CustomTable1
            columns={previewColumns}
            data={p.lines}
            loading={preview.isLoading || preview.isFetching}
          />

          {!p.existingRun && (
            <Input
              className="h-8 text-xs"
              placeholder="Optional notes…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
        </div>
      )}
    </div>
  )
}

export function PayrollRunPage() {
  const { runNumber } = useParams<{ runNumber: string }>()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const canRun = hasPermission(user, 'payroll.run')
  const canApprove = hasPermission(user, 'expense.approve')

  if (!runNumber) {
    return <Navigate to="/payroll" replace />
  }

  return (
    <RunDetailView
      runNumber={runNumber}
      canRun={canRun}
      canApprove={canApprove}
      onBack={() => navigate('/payroll')}
    />
  )
}

function RunDetailView({
  runNumber,
  canRun,
  canApprove,
  onBack,
}: {
  runNumber: string
  canRun: boolean
  canApprove: boolean
  onBack: () => void
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState<RunLine | null>(null)

  const run = useQuery({
    queryKey: ['payroll-run', runNumber],
    queryFn: async () => {
      const { data } = await api.get(`/payroll/${runNumber}`)
      return data.data as RunDetail
    },
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['payroll-run', runNumber] })
    queryClient.invalidateQueries({ queryKey: ['payroll-runs'] })
    queryClient.invalidateQueries({ queryKey: ['overhead-preview'] })
  }

  const approve = async () => {
    setError(null)
    setBusy(true)
    try {
      await api.post(`/payroll/${runNumber}/approve`)
      refresh()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      setError(String((body && body.err) || 'Could not approve the run'))
    } finally {
      setBusy(false)
    }
  }

  const r = run.data

  const lineColumns = useMemo<ColumnDef<RunLine>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Worker',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-xs text-zinc-900">{row.original.name}</p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {row.original.employeeCode}
              {row.original.department ? ` · ${row.original.department}` : ''}
            </p>
          </div>
        ),
      },
      {
        id: 'work',
        header: 'Work summary',
        cell: ({ row }) => {
          const l = row.original
          return (
            <div className="text-xs text-zinc-700">
              <p>
                {fmt(l.daysWorked)} days{l.daysAbsent > 0 ? `, ${fmt(l.daysAbsent)} absent` : ''} · {fmt(l.hoursWorked)} hrs
              </p>
              {l.overtimeHours > 0 && (
                <p className="text-[11px] text-zinc-500">OT: {fmt(l.overtimeHours)} hrs</p>
              )}
            </div>
          )
        },
      },
      {
        id: 'breakdown',
        header: 'Pay breakdown',
        cell: ({ row }) => {
          const l = row.original
          return (
            <div className="text-xs text-zinc-600">
              <span>Base {money(l.basePay)}</span>
              {l.overtimePay > 0 && <span> + OT {money(l.overtimePay)}</span>}
              {l.bonus > 0 && <span> + Bonus {money(l.bonus)}</span>}
              {l.deductions > 0 && <span> − Ded {money(l.deductions)}</span>}
            </div>
          )
        },
      },
      {
        accessorKey: 'netPay',
        header: 'Net Pay',
        cell: ({ row }) => (
          <span className="font-semibold text-xs tabular-nums text-zinc-900">
            {money(row.original.netPay)}
          </span>
        ),
      },
      {
        accessorKey: 'paymentStatus',
        header: 'Status',
        cell: ({ row }) => {
          const st = row.original.paymentStatus
          return (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                st === 'PAID'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : st === 'PARTIAL'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {st}
            </span>
          )
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const l = row.original
          return (
            <div className="flex items-center justify-end">
              {l.outstanding > 0 && canRun && r?.status !== 'DRAFT' && (
                <Button
                  size="sm"
                  className="h-7 px-2.5 text-xs font-semibold gap-1.5"
                  onClick={() => setPaying(l)}
                >
                  <Banknote className="size-3.5" />
                  <span>Pay {money(l.outstanding)}</span>
                </Button>
              )}
            </div>
          )
        },
      },
    ],
    [canRun, r?.status]
  )

  if (!r) {
    return <p className="text-xs text-zinc-500 py-6 text-center">Loading payroll details…</p>
  }

  return (
    <PageLayout
      title={`Payroll: ${r.runNumber}`}
      description={`${r.periodLabel} · ${r.status} · ${r.employeeCount} workers`}
      back={true}
      backLabel="All runs"
      onBack={onBack}
      actions={
        <div className="flex items-center gap-2">
          {canApprove && r.status === 'DRAFT' && (
            <Button
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5"
              disabled={busy}
              onClick={approve}
            >
              <Check className="size-3.5" /> Approve payroll
            </Button>
          )}
          {canRun && r.status === 'DRAFT' && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50"
              disabled={busy}
              onClick={async () => {
                setError(null)
                setBusy(true)
                try {
                  await api.delete(`/payroll/${runNumber}`)
                  queryClient.invalidateQueries({ queryKey: ['payroll-runs'] })
                  queryClient.invalidateQueries({ queryKey: ['payroll-preview'] })
                  onBack()
                } catch (err: unknown) {
                  const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
                  setError(String((body && body.err) || 'Could not discard the draft'))
                  setBusy(false)
                }
              }}
            >
              <Trash2 className="size-3.5" /> Discard draft
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 text-[11px] text-zinc-600">
          <span>
            Gross{' '}
            <span className="font-semibold tabular-nums text-zinc-900">{money(r.totalGross)}</span>
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            Deductions{' '}
            <span className="font-semibold tabular-nums text-zinc-900">
              {money(r.totalDeductions)}
            </span>
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            Net{' '}
            <span className="font-semibold tabular-nums text-teal-700">{money(r.totalNet)}</span>
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            Paid{' '}
            <span className="font-semibold tabular-nums text-zinc-900">{money(r.totalPaid)}</span>
          </span>
          {r.outstanding > 0 ? (
            <>
              <span className="text-zinc-300">·</span>
              <span>
                Due{' '}
                <span className="font-semibold tabular-nums text-rose-700">
                  {money(r.outstanding)}
                </span>
              </span>
            </>
          ) : (
            <>
              <span className="text-zinc-300">·</span>
              <span className="font-semibold text-emerald-700">Settled</span>
            </>
          )}
          <span className="text-zinc-300">·</span>
          <span>
            <span className="font-semibold text-zinc-900">{r.employeeCount}</span> workers
          </span>
        </div>

        {r.status === 'DRAFT' && (
          <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 border border-amber-200 font-medium">
            Draft — approve before logging disbursements.
          </p>
        )}

        {error && (
          <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 border border-red-200 font-medium">
            {error}
          </p>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-zinc-900">Wage Register</h2>
            <span className="text-[11px] text-zinc-500">{r.lines.length} lines</span>
          </div>

          <CustomTable1
            columns={lineColumns}
            data={r.lines}
            loading={false}
          />
        </div>

        {paying && (
          <PayDialog
            line={paying}
            onClose={() => setPaying(null)}
            onSaved={() => {
              setPaying(null)
              refresh()
            }}
          />
        )}
      </div>
    </PageLayout>
  )
}

function PayDialog({
  line,
  onClose,
  onSaved,
}: {
  line: RunLine
  onClose: () => void
  onSaved: () => void
}) {
  const [amount, setAmount] = useState(String(line.outstanding))
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await api.post('/payroll/payments', {
        payrollLineId: line.id,
        amount: Number(amount),
        paymentMethod,
        notes,
      })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not record the payment'))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Disburse pay · {line.name}</DialogTitle>
          <DialogDescription>
            {money(line.outstanding)} outstanding of {money(line.netPay)} net wage earned.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-3 mt-2">
          <div>
            <Label className="text-xs mb-1 block">Amount (₦)</Label>
            <Input
              type="number"
              inputMode="decimal"
              className="h-8 text-xs font-semibold"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div>
            <Label className="text-xs mb-1 block">Payment method</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['CASH', 'TRANSFER', 'POS', 'CHEQUE'].map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs mb-1 block">Notes / Reference</Label>
            <Input
              className="h-8 text-xs"
              placeholder="e.g. Bank transfer ref or cash voucher #"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
            <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-8 text-xs font-semibold"
              disabled={saving || !(Number(amount) > 0)}
            >
              {saving ? 'Saving…' : 'Record payment'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
