import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PeoplePayrollNav } from '@/components/PeoplePayrollNav'

type LiveRow = {
  employeeId: number
  employeeCode: string
  name: string
  shiftId: number
  shiftName: string
  checkInAt: string | null
  checkOutAt?: string | null
  lateMinutes: number
  status: string
  businessDate: string
  enrolled?: boolean
}

type Snapshot = {
  now: string
  availableShifts: Array<{ id: number; name: string }>
  shifts: Array<{ id: number; name: string; state: string }>
  summary: {
    scheduled: number
    present: number
    late: number
    absent: number
    awaiting: number
    clockedOut: number
  }
  employees: LiveRow[]
  activity: Array<{
    id: number
    employeeName: string | null
    scannedAt: string
    classification: string
  }>
  devices: { online: number; lastSyncAt: string | null }
  warnings: Array<{ code: string; message: string }>
}

const FILTERS = [
  ['all', 'Everyone'],
  ['present', 'Here'],
  ['late', 'Late'],
  ['notcheckedin', 'Not in'],
] as const

function formatTime(value?: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function statusLabel(row: LiveRow) {
  if (row.status === 'CLOCKED_OUT') return 'Left'
  if (row.status === 'LATE') return 'Late'
  if (row.checkInAt) return 'Here'
  if (row.status === 'UPCOMING' || row.status === 'AWAITING_CHECK_IN') return 'Waiting'
  if (row.status === 'ABSENT') return 'Not in'
  if (row.status === 'LEAVE') return 'Leave'
  return row.status
}

function statusClass(row: LiveRow) {
  if (row.status === 'CLOCKED_OUT') return 'bg-slate-100 text-slate-700'
  if (row.status === 'LATE') return 'bg-amber-100 text-amber-900'
  if (row.checkInAt) return 'bg-teal-100 text-teal-900'
  if (row.status === 'ABSENT') return 'bg-rose-100 text-rose-800'
  return 'bg-slate-100 text-slate-600'
}

export function LiveAttendancePage() {
  const qc = useQueryClient()
  const [shiftId, setShiftId] = useState('')
  const [quick, setQuick] = useState('all')
  const [search, setSearch] = useState('')

  const params = {
    shiftId: shiftId || 'all',
    search: search || undefined,
    quick: quick === 'all' ? undefined : quick,
    sort: 'name',
  }

  const query = useQuery({
    queryKey: ['attendance-live', params],
    queryFn: async () => {
      const { data } = await api.get('/labour/attendance/live', { params })
      return data.data as Snapshot
    },
    refetchInterval: 2000,
    placeholderData: (previous) => previous,
  })

  useEffect(() => {
    const token = localStorage.getItem('dgn_token')
    const orgId = localStorage.getItem('dgn_active_org_id')
    if (!token) return
    const controller = new AbortController()
    const base = api.defaults.baseURL || ''
    let stopped = false

    const listen = async () => {
      while (!stopped) {
        try {
          const response = await fetch(`${base}/labour/attendance/live/stream`, {
            headers: {
              Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}`,
              ...(orgId ? { 'X-Organization-Id': orgId } : {}),
            },
            signal: controller.signal,
          })
          if (!response.ok || !response.body) throw new Error('Live stream unavailable')
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          while (!stopped) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const chunks = buffer.split('\n\n')
            buffer = chunks.pop() || ''
            if (chunks.some((chunk) => chunk.includes('event: attendance') || chunk.includes('event: ready'))) {
              await qc.invalidateQueries({ queryKey: ['attendance-live'] })
            }
          }
        } catch {
          if (stopped || controller.signal.aborted) return
        }
        if (!stopped) await new Promise((resolve) => setTimeout(resolve, 1000))
      }
    }

    void listen()
    return () => {
      stopped = true
      controller.abort()
    }
  }, [qc])

  const snapshot = query.data

  useEffect(() => {
    if (shiftId || !snapshot?.shifts?.length) return
    const active = snapshot.shifts.find((shift) => shift.state === 'ACTIVE')
    setShiftId(active ? String(active.id) : 'all')
  }, [shiftId, snapshot?.shifts])

  const here = snapshot?.summary.present ?? 0
  const late = snapshot?.summary.late ?? 0
  const notIn = snapshot ? snapshot.summary.scheduled - snapshot.summary.present : 0
  const recent = useMemo(
    () => (snapshot?.activity || []).filter((event) => event.employeeName).slice(0, 6),
    [snapshot?.activity],
  )

  return (
    <PageLayout
      title="Live attendance"
      description="Who has checked in for this shift."
      actions={
        <Button size="sm" variant="outline" asChild>
          <Link to="/attendance">Attendance sheet</Link>
        </Button>
      }
    >
      <PeoplePayrollNav />
      <div className="space-y-4">
        {snapshot?.warnings?.map((warning) => (
          <p key={warning.code} className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Fingerprint machine is offline. New check-ins will appear when it reconnects.
          </p>
        ))}

        <div className="grid grid-cols-3 gap-2">
          {[
            ['Here', here],
            ['Late', late],
            ['Not in', Math.max(0, notIn)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-slate-50 px-4 py-3">
              <div className="text-xs text-slate-500">{label}</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">{value}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(snapshot?.availableShifts || snapshot?.shifts || []).map((shift) => (
            <Button
              key={shift.id}
              size="sm"
              variant={shiftId === String(shift.id) ? 'default' : 'outline'}
              onClick={() => setShiftId(String(shift.id))}
            >
              {shift.name}
            </Button>
          ))}
          <Button size="sm" variant={shiftId === 'all' ? 'default' : 'outline'} onClick={() => setShiftId('all')}>
            All
          </Button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or ID"
            className="sm:max-w-xs"
          />
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(([value, label]) => (
              <Button key={value} size="sm" variant={quick === value ? 'default' : 'outline'} onClick={() => setQuick(value)}>
                {label}
              </Button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {(snapshot?.employees || []).map((row) => (
            <div key={`${row.employeeId}-${row.shiftId}`} className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0">
              <div className="min-w-0">
                <div className="truncate font-medium text-slate-900">{row.name}</div>
                <div className="text-xs text-slate-500">
                  {row.employeeCode}
                  {shiftId === 'all' ? ` · ${row.shiftName}` : ''}
                  {row.checkInAt ? ` · ${formatTime(row.checkInAt)}` : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {row.enrolled ? (
                  <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                    Enrolled
                  </span>
                ) : null}
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(row)}`}>
                  {statusLabel(row)}
                </span>
              </div>
            </div>
          ))}
          {!query.isLoading && !(snapshot?.employees || []).length ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">No one to show.</p>
          ) : null}
        </div>

        {recent.length ? (
          <section>
            <h2 className="mb-2 text-sm font-medium text-slate-700">Just checked in</h2>
            <div className="space-y-1 text-sm text-slate-600">
              {recent.map((event) => (
                <div key={event.id}>
                  {event.employeeName} · {formatTime(event.scannedAt)}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {snapshot ? (
          <p className="text-xs text-slate-400">
            {snapshot.devices.online ? 'Fingerprint machine connected' : 'Waiting for fingerprint machine'}
            {snapshot.now ? ` · ${formatTime(snapshot.now)}` : ''}
          </p>
        ) : null}
      </div>
    </PageLayout>
  )
}
