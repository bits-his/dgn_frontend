import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { api } from '@/lib/api'
import { formatBusinessDate } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

type AttendanceRecord = {
  id: number
  employeeId: number
  employeeCode: string | null
  employeeName: string
  department: string
  shiftName: string
  businessDate: string | null
  status: string
  checkInAt: string | null
  checkOutAt: string | null
  hoursWorked: number
  overtimeHours: number
  notes: string | null
}

type AttendanceResponse = {
  factory: { id: number; name: string }
  records: AttendanceRecord[]
  summary: { total: number; present: number; late: number; absent: number }
}

function statusPill(status: string) {
  const s = String(status || '').toUpperCase()
  if (s === 'ABSENT') return 'bg-red-50 text-red-700 border-red-200/80'
  if (s === 'LATE') return 'bg-amber-50 text-amber-800 border-amber-200/80'
  if (s === 'HALF_DAY') return 'bg-sky-50 text-sky-700 border-sky-200/80'
  return 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
}

export function GroupAttendanceDetailPage() {
  const { orgId = '' } = useParams()
  const [date, setDate] = useState('')
  const [status, setStatus] = useState('ALL')
  const [search, setSearch] = useState('')

  const q = useQuery({
    queryKey: ['group-attendance', orgId, date, status, search],
    enabled: Boolean(orgId),
    queryFn: async () => {
      const { data } = await api.get(`/group/people/${orgId}/attendance`, {
        params: {
          businessDate: date || undefined,
          status: status === 'ALL' ? undefined : status,
          search: search.trim() || undefined,
        },
      })
      return data.data as AttendanceResponse
    },
  })

  const d = q.data
  const records = d?.records || []

  return (
    <PageLayout
      back
      backTo="/group/people"
      backLabel="Payroll & attendance"
      title={d?.factory?.name ? `${d.factory.name} · Attendance` : 'Factory attendance'}
      description="Filter attendance records by date, status, or employee."
    >
      <div className="space-y-3">
        {d && (
          <div className="grid grid-cols-4 divide-x divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Records</p>
              <p className="text-sm font-bold tabular-nums text-slate-900">{d.summary.total}</p>
            </div>
            <div className="px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Present</p>
              <p className="text-sm font-bold tabular-nums text-emerald-700">{d.summary.present}</p>
            </div>
            <div className="px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Late</p>
              <p className="text-sm font-bold tabular-nums text-amber-700">{d.summary.late}</p>
            </div>
            <div className="px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Absent</p>
              <p className="text-sm font-bold tabular-nums text-red-700">{d.summary.absent}</p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, department…"
              className="h-9 bg-white pl-8 text-xs"
            />
          </div>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 w-full sm:w-40 bg-white text-xs"
          />
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 w-full sm:w-40 bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="PRESENT">Present</SelectItem>
              <SelectItem value="LATE">Late</SelectItem>
              <SelectItem value="HALF_DAY">Half day</SelectItem>
              <SelectItem value="ABSENT">Absent</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {q.isLoading ? (
            <p className="p-8 text-center text-xs text-slate-500">Loading attendance…</p>
          ) : records.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">No attendance records match your filter.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Employee</th>
                    <th className="px-3 py-2.5">Department</th>
                    <th className="px-3 py-2.5">Shift</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Check in</th>
                    <th className="px-3 py-2.5 text-right">Check out</th>
                    <th className="px-4 py-2.5 text-right">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-600">
                        {formatBusinessDate(r.businessDate)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{r.employeeName}</p>
                        {r.employeeCode ? (
                          <p className="font-mono text-[10px] text-slate-400">{r.employeeCode}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{r.department}</td>
                      <td className="px-3 py-2.5 text-slate-600">{r.shiftName}</td>
                      <td className="px-3 py-2.5">
                        <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold', statusPill(r.status))}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                        {r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                        {r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {r.hoursWorked > 0 ? `${r.hoursWorked}h` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PageLayout>
  )
}
