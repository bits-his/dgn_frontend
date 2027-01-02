import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, ScanLine } from 'lucide-react'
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
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'

type SheetRow = {
  employeeId: number
  employeeCode: string
  name: string
  department: string | null
  designation?: string | null
  roleType?: string | null
  isOperator?: boolean
  payType: string
  payRate: number
  recorded: boolean
  status: string | null
  hoursWorked: number
  overtimeHours: number
  piecesProduced: number
  shiftId: number | null
}

type Shift = { id: number; code: string; name: string }

type Sheet = {
  businessDate: string
  shiftId: number | null
  shift: Shift | null
  rows: SheetRow[]
  shifts: Shift[]
  statuses: string[]
  totals: {
    workforce: number
    recorded: number
    notRecorded: number
    present: number
    halfDay: number
    absent: number
    onLeave: number
    totalHours: number
    totalOvertime: number
  }
}

type LabourSummary = {
  periodLabel: string
  workforce: number
  daysRecorded: number
  manDays: number
  attendanceRatePercent: number
  wageBill: number | null
  payrollRun: { runNumber: string; status: string } | null
}

const STATUS_LABEL: Record<string, string> = {
  PRESENT: 'Present',
  HALF_DAY: 'Half',
  ABSENT: 'Absent',
  LEAVE: 'Leave',
}

const STATUS_STYLE: Record<string, string> = {
  PRESENT: 'bg-teal-600 text-white border-teal-600',
  HALF_DAY: 'bg-amber-500 text-white border-amber-500',
  ABSENT: 'bg-red-600 text-white border-red-600',
  LEAVE: 'bg-slate-600 text-white border-slate-600',
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
}

function fmt(n: number) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

export function AttendancePage() {
  const user = useAuthStore((s) => s.user)
  const canManage = hasPermission(user, 'labour.manage')

  return (
    <PageLayout
      title="Attendance"
      description="Mark who worked. Wages calculate later on Payroll."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link to="/attendance/live">Live monitoring</Link>
          </Button>
          {canManage ? (
            <Button size="sm" variant="outline" asChild>
              <Link to="/settings/attendance-devices">
                <ScanLine className="size-3.5" />
                Attendance devices
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      <BiometricAttendanceStrip />
      <AttendanceSheet canManage={canManage} />
    </PageLayout>
  )
}

function BiometricAttendanceStrip() {
  const query = useQuery({
    queryKey: ['attendance-device-dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/attendance-devices/dashboard')
      return data.data as {
        registered: number
        online: number
        offline: number
        totalTransactions: number
        failedEvents: number
        lastSyncAt: string | null
        nextStep?: string
      }
    },
    refetchInterval: 4000,
  })
  const dash = query.data
  if (!dash || dash.registered === 0) return null
  return (
    <div className="mb-4 space-y-2">
      {dash.nextStep ? (
        <Link to="/settings/attendance-devices" className="block rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-950">
          SF300: {dash.nextStep}
        </Link>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Devices', dash.registered],
          ['Online', dash.online],
          ['Offline', dash.offline],
          ['Scans', dash.totalTransactions],
          ['Failed', dash.failedEvents],
          ['Last sync', dash.lastSyncAt ? new Date(dash.lastSyncAt).toLocaleString() : '—'],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
            <div className="text-sm font-semibold text-slate-900">{value}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function AttendanceSheet({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [date, setDate] = useState(todayIso)
  const [shiftId, setShiftId] = useState<number | null>(null)
  const [workforce, setWorkforce] = useState<'all' | 'staff' | 'operators'>('all')
  const [draft, setDraft] = useState<Record<number, Partial<SheetRow>>>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const sheet = useQuery({
    queryKey: ['attendance', date, shiftId, workforce],
    queryFn: async () => {
      const { data } = await api.get('/labour/attendance', {
        params: {
          date,
          shiftId: shiftId ?? undefined,
          workforce,
        },
      })
      return data.data as Sheet
    },
  })

  const shifts = sheet.data?.shifts ?? []

  useEffect(() => {
    if (shiftId != null) return
    if (!shifts.length) return
    const morning = shifts.find((s) => s.code === 'MORNING') || shifts[0]
    setShiftId(morning.id)
  }, [shiftId, shifts.length, shifts[0]?.id])

  const summary = useQuery({
    queryKey: ['labour-summary'],
    queryFn: async () => {
      const { data } = await api.get('/labour/summary')
      return data.data as LabourSummary
    },
  })

  const effective = (row: SheetRow) => {
    const edit = draft[row.employeeId]
    return {
      status: edit?.status ?? row.status,
      hoursWorked: edit?.hoursWorked ?? row.hoursWorked,
      overtimeHours: edit?.overtimeHours ?? row.overtimeHours,
      piecesProduced: edit?.piecesProduced ?? row.piecesProduced,
      shiftId: shiftId ?? edit?.shiftId ?? row.shiftId,
    }
  }

  const pickDate = (value: string) => {
    setDate(value)
    setDraft({})
    setMessage(null)
    setError(null)
  }

  const pickShift = (id: number) => {
    setShiftId(id)
    setDraft({})
    setMessage(null)
    setError(null)
  }

  const patch = (row: SheetRow, changes: Partial<SheetRow>) => {
    setDraft((prev) => ({
      ...prev,
      [row.employeeId]: { ...effective(row), ...prev[row.employeeId], ...changes },
    }))
  }

  const setStatus = (row: SheetRow, status: string) => {
    const current = effective(row)
    const working = status === 'PRESENT' || status === 'HALF_DAY'
    patch(row, {
      status,
      hoursWorked: working
        ? Number(current.hoursWorked) > 0
          ? current.hoursWorked
          : status === 'HALF_DAY'
            ? 4
            : 8
        : 0,
      overtimeHours: working ? current.overtimeHours ?? 0 : 0,
      piecesProduced: working ? current.piecesProduced ?? 0 : 0,
    })
  }

  const markAll = (status: string) => {
    if (!sheet.data) return
    for (const row of sheet.data.rows) setStatus(row, status)
  }

  const save = async () => {
    if (!sheet.data || !shiftId) return
    setError(null)
    setMessage(null)
    setSaving(true)
    try {
      const entries = sheet.data.rows
        .map((row) => ({ row, entry: effective(row) }))
        .filter(({ entry }) => entry.status)
        .map(({ row, entry }) => ({
          employeeId: row.employeeId,
          status: entry.status,
          hoursWorked: Number(entry.hoursWorked ?? 0),
          overtimeHours: Number(entry.overtimeHours ?? 0),
          piecesProduced: Number(entry.piecesProduced ?? 0),
        }))

      const { data } = await api.post('/labour/attendance', {
        date,
        shiftId,
        entries,
      })
      setDraft({})
      setMessage(data.message)
      queryClient.invalidateQueries({ queryKey: ['attendance'] })
      queryClient.invalidateQueries({ queryKey: ['labour-summary'] })
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not save attendance'))
      }
    } finally {
      setSaving(false)
    }
  }

  const s = summary.data
  const t = sheet.data?.totals
  const shiftName = shifts.find((row) => row.id === shiftId)?.name

  const markedCount = Object.keys(draft).length
    ? Object.values(draft).filter((e) => e?.status).length
    : (t?.recorded ?? 0)

  return (
    <div className="space-y-3 pb-20 sm:pb-0">
      {/* Compact month strip */}
      {s && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 text-[11px] text-zinc-600">
          <span>
            <span className="font-semibold text-zinc-900">{s.workforce}</span> workers
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            <span className="font-semibold text-zinc-900">{fmt(s.manDays)}</span> man-days
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            <span className="font-semibold text-zinc-900">{fmt(s.attendanceRatePercent)}%</span> rate
          </span>
          <span className="text-zinc-300 hidden sm:inline">·</span>
          <span className="hidden sm:inline">
            Wage bill{' '}
            <span className="font-semibold text-zinc-900">
              {s.wageBill != null ? money(s.wageBill) : '—'}
            </span>
          </span>
          <Link
            to="/payroll"
            className="ml-auto font-semibold text-teal-700 hover:underline shrink-0"
          >
            Payroll →
          </Link>
        </div>
      )}

      {/* Toolbar */}
      <div className="rounded-lg border border-zinc-200/80 bg-white px-3 py-2.5 space-y-2">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>
            <Label className="text-[10px] text-zinc-500 mb-0.5 block">Date</Label>
            <Input
              type="date"
              className="h-8 text-xs"
              value={date}
              onChange={(e) => pickDate(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-[10px] text-zinc-500 mb-0.5 block">Shift</Label>
            <Select
              value={shiftId ? String(shiftId) : ''}
              onValueChange={(val) => pickShift(Number(val))}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Shift" />
              </SelectTrigger>
              <SelectContent>
                {shifts.map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {row.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px] text-zinc-500 mb-0.5 block">Show</Label>
            <Select
              value={workforce}
              onValueChange={(val) => {
                setWorkforce(val as 'all' | 'staff' | 'operators')
                setDraft({})
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Everyone</SelectItem>
                <SelectItem value="staff">Staff</SelectItem>
                <SelectItem value="operators">Operators</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {canManage && sheet.data && shiftId ? (
            <div className="flex items-end gap-1.5 col-span-2 sm:col-span-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 flex-1 text-[11px] px-2"
                onClick={() => markAll('PRESENT')}
              >
                All present
              </Button>
              <Button
                size="sm"
                className="h-8 flex-1 text-[11px] font-semibold gap-1 px-2 hidden sm:inline-flex"
                disabled={saving}
                onClick={save}
              >
                <Save className="size-3.5" />
                {saving ? '…' : `Save ${markedCount}`}
              </Button>
            </div>
          ) : (
            <div className="hidden sm:block" />
          )}
        </div>

        {t && shiftId && (
          <p className="text-[11px] text-zinc-500 leading-snug">
            {shiftName}: {t.recorded}/{t.workforce} recorded
            <span className="text-zinc-300 mx-1">·</span>
            {t.present} present, {t.halfDay} half, {t.absent} absent, {t.onLeave} leave
          </p>
        )}

        {message && (
          <p className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800 border border-emerald-200">
            {message}
          </p>
        )}
        {error && (
          <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 border border-red-200">
            {error}
          </p>
        )}
      </div>

      {/* Worker list — dense rows */}
      {shiftId && (
        <div className="rounded-lg border border-zinc-200/80 bg-white overflow-hidden divide-y divide-zinc-100">
          {(sheet.data?.rows ?? []).map((row) => {
            const entry = effective(row)
            const working = entry.status === 'PRESENT' || entry.status === 'HALF_DAY'
            return (
              <div key={row.employeeId} className="px-3 py-2.5 hover:bg-zinc-50/80">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-semibold text-xs text-zinc-900 truncate">{row.name}</p>
                      {row.isOperator && (
                        <span className="shrink-0 rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide bg-amber-50 text-amber-800 border border-amber-200">
                          Op
                        </span>
                      )}
                      {row.recorded && (
                        <span className="shrink-0 text-[10px] text-zinc-400">saved</span>
                      )}
                    </div>
                    <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                      {row.isOperator ? 'Operator' : row.department || 'Staff'}
                      {Number(row.payRate) > 0 ? ` · ${money(row.payRate)}` : ''}
                    </p>
                  </div>

                  {working && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="flex items-center gap-1">
                        <span className="text-[10px] text-zinc-400">Hrs</span>
                        <Input
                          type="number"
                          className="h-7 w-12 text-xs px-1.5 text-center"
                          inputMode="decimal"
                          disabled={!canManage}
                          value={String(entry.hoursWorked ?? '')}
                          onChange={(e) => patch(row, { hoursWorked: Number(e.target.value) })}
                        />
                      </label>
                      <label className="flex items-center gap-1">
                        <span className="text-[10px] text-zinc-400">OT</span>
                        <Input
                          type="number"
                          className="h-7 w-12 text-xs px-1.5 text-center"
                          inputMode="decimal"
                          disabled={!canManage}
                          value={String(entry.overtimeHours ?? '')}
                          onChange={(e) => patch(row, { overtimeHours: Number(e.target.value) })}
                        />
                      </label>
                      {row.payType === 'PIECE_RATE' && (
                        <label className="flex items-center gap-1">
                          <span className="text-[10px] text-zinc-400">Pcs</span>
                          <Input
                            type="number"
                            className="h-7 w-12 text-xs px-1.5 text-center"
                            inputMode="decimal"
                            disabled={!canManage}
                            value={String(entry.piecesProduced ?? '')}
                            onChange={(e) =>
                              patch(row, { piecesProduced: Number(e.target.value) })
                            }
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {(sheet.data?.statuses ?? []).map((status) => (
                    <button
                      key={status}
                      type="button"
                      disabled={!canManage}
                      onClick={() => setStatus(row, status)}
                      className={`min-h-8 rounded-md border px-1 text-[11px] font-semibold transition cursor-pointer ${
                        entry.status === status
                          ? STATUS_STYLE[status]
                          : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      {STATUS_LABEL[status] ?? status}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}

          {!sheet.isLoading && sheet.data?.rows.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-zinc-500 space-y-1">
              <p>No workers on {shiftName || 'this shift'}.</p>
              <p>
                Assign shifts on{' '}
                <Link to="/staff" className="font-semibold text-teal-700 hover:underline">
                  Staff
                </Link>{' '}
                or{' '}
                <Link to="/operators" className="font-semibold text-teal-700 hover:underline">
                  Operators
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      )}

      {/* Mobile sticky save */}
      {canManage && sheet.data && shiftId && (
        <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="flex gap-2 max-w-lg mx-auto">
            <Button
              variant="outline"
              size="sm"
              className="h-9 flex-1 text-xs"
              onClick={() => markAll('PRESENT')}
            >
              All present
            </Button>
            <Button
              size="sm"
              className="h-9 flex-[1.4] text-xs font-semibold gap-1.5"
              disabled={saving}
              onClick={save}
            >
              <Save className="size-3.5" />
              {saving ? 'Saving…' : `Save ${markedCount}`}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
