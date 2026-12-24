import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Fingerprint, Save } from 'lucide-react'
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
import CustomTable1 from '@/components/CustomTable1'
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

const STATUS_LABEL: Record<string, string> = {
  PRESENT: 'Came',
  HALF_DAY: 'Half day',
  ABSENT: 'Did not come',
  LEAVE: 'Leave',
}

const STATUS_STYLE: Record<string, string> = {
  PRESENT: 'bg-teal-700 text-white border-teal-700',
  HALF_DAY: 'bg-amber-600 text-white border-amber-600',
  ABSENT: 'bg-red-700 text-white border-red-700',
  LEAVE: 'bg-slate-700 text-white border-slate-700',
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
      description="Mark who came and who did not. Managers can change a saved day."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link to="/attendance/rates">Pay rates</Link>
          </Button>
          {canManage ? (
            <Button size="sm" asChild>
              <Link to="/attendance/check-in">
                <Fingerprint className="size-3.5" />
                Check-in
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      <AttendanceSheet canManage={canManage} />
    </PageLayout>
  )
}

function AttendanceSheet({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [date, setDate] = useState(todayIso)
  const [shiftId, setShiftId] = useState<number | null>(null)
  const [workforce, setWorkforce] = useState<'all' | 'staff' | 'operators'>('all')
  const [presence, setPresence] = useState<'all' | 'came' | 'missing' | 'unmarked'>('all')
  const [draft, setDraft] = useState<Record<number, Partial<SheetRow>>>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const sheet = useQuery({
    queryKey: ['attendance', date, shiftId, workforce],
    queryFn: async () => {
      const { data } = await api.get('/labour/attendance', {
        params: { date, shiftId: shiftId ?? undefined, workforce },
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
  }, [shiftId, shifts])

  const effective = (row: SheetRow) => {
    const edit = draft[row.employeeId]
    return {
      status: edit?.status ?? row.status,
      hoursWorked: edit?.hoursWorked ?? row.hoursWorked,
      overtimeHours: edit?.overtimeHours ?? row.overtimeHours,
      piecesProduced: edit?.piecesProduced ?? row.piecesProduced,
    }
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
      hoursWorked: working ? (Number(current.hoursWorked) > 0 ? current.hoursWorked : status === 'HALF_DAY' ? 4 : 8) : 0,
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

      const { data } = await api.post('/labour/attendance', { date, shiftId, entries })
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

  const rows = useMemo(() => {
    return (sheet.data?.rows ?? []).filter((row) => {
      const status = effective(row).status
      if (presence === 'came') return status === 'PRESENT' || status === 'HALF_DAY'
      if (presence === 'missing') return status === 'ABSENT' || status === 'LEAVE'
      if (presence === 'unmarked') return !status
      return true
    })
  }, [sheet.data, presence, draft])

  const columns = useMemo<ColumnDef<SheetRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Worker',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">{row.original.name}</p>
            <p className="text-xs text-zinc-500">
              {row.original.employeeCode} · {row.original.isOperator ? 'Operator' : row.original.department || 'Staff'}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Attendance',
        cell: ({ row }) => {
          const entry = effective(row.original)
          return (
            <div className="flex flex-wrap gap-1">
              {(sheet.data?.statuses ?? []).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={!canManage}
                  onClick={() => setStatus(row.original, status)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                    entry.status === status ? STATUS_STYLE[status] : 'border-zinc-200 bg-white text-zinc-700'
                  }`}
                >
                  {STATUS_LABEL[status] ?? status}
                </button>
              ))}
            </div>
          )
        },
      },
      {
        id: 'hours',
        header: 'Hours',
        cell: ({ row }) => {
          const entry = effective(row.original)
          const working = entry.status === 'PRESENT' || entry.status === 'HALF_DAY'
          if (!working) return '—'
          return (
            <Input
              type="number"
              className="h-8 w-16 text-xs"
              disabled={!canManage}
              value={String(entry.hoursWorked ?? '')}
              onChange={(e) => patch(row.original, { hoursWorked: Number(e.target.value) })}
            />
          )
        },
      },
      {
        id: 'ot',
        header: 'Overtime',
        cell: ({ row }) => {
          const entry = effective(row.original)
          const working = entry.status === 'PRESENT' || entry.status === 'HALF_DAY'
          if (!working) return '—'
          return (
            <Input
              type="number"
              className="h-8 w-16 text-xs"
              disabled={!canManage}
              value={String(entry.overtimeHours ?? '')}
              onChange={(e) => patch(row.original, { overtimeHours: Number(e.target.value) })}
            />
          )
        },
      },
      {
        id: 'saved',
        header: 'Saved',
        cell: ({ row }) => (draft[row.original.employeeId] ? 'Changed' : row.original.recorded ? 'Saved' : 'Not marked'),
      },
    ],
    [canManage, sheet.data, draft],
  )

  const t = sheet.data?.totals

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label className="mb-1 block text-xs">Date</Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              setDraft({})
            }}
          />
        </div>
        <div>
          <Label className="mb-1 block text-xs">Shift</Label>
          <Select value={shiftId ? String(shiftId) : ''} onValueChange={(val) => { setShiftId(Number(val)); setDraft({}) }}>
            <SelectTrigger>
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
          <Label className="mb-1 block text-xs">Workers</Label>
          <Select value={workforce} onValueChange={(val) => { setWorkforce(val as typeof workforce); setDraft({}) }}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              <SelectItem value="staff">Staff</SelectItem>
              <SelectItem value="operators">Operators</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="mb-1 block text-xs">Show</Label>
          <Select value={presence} onValueChange={(val) => setPresence(val as typeof presence)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="came">Came</SelectItem>
              <SelectItem value="missing">Did not come</SelectItem>
              <SelectItem value="unmarked">Not marked</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {t && shiftId ? (
        <p className="text-xs text-zinc-600">
          {t.present} came, {t.halfDay} half day, {t.absent} did not come, {t.onLeave} leave, {t.notRecorded} not marked.
        </p>
      ) : null}

      {canManage && sheet.data && shiftId ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => markAll('PRESENT')}>
            Mark all came
          </Button>
          <Button variant="outline" size="sm" onClick={() => markAll('ABSENT')}>
            Mark all did not come
          </Button>
          <Button size="sm" disabled={saving} onClick={save}>
            <Save className="size-3.5" />
            {saving ? 'Saving…' : 'Save attendance'}
          </Button>
        </div>
      ) : null}

      {message && <p className="text-xs text-emerald-800">{message}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}

      {shiftId ? <CustomTable1 data={rows} columns={columns} filter loading={sheet.isLoading} /> : null}
    </div>
  )
}
