import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type PeopleData = {
  factories: Array<{ id: number; name: string; factoryType: string }>
  totals: {
    employees: number
    staff: number
    operators: number
    presentToday: number
    absentToday: number
    wageBill: number
  }
  byFactory: Array<{
    id: number
    name: string
    factoryType: string
    employees: number
    staff: number
    operators: number
    presentToday: number
    absentToday: number
    latestWageBill: number
    latestPayrollStatus: string | null
    totalWageBill: number
  }>
}

export function GroupPeoplePage() {
  const [orgId, setOrgId] = useState('all')

  const q = useQuery({
    queryKey: ['group-people', orgId],
    queryFn: async () => {
      const { data } = await api.get('/group/people', {
        params: orgId === 'all' ? undefined : { organizationId: orgId },
      })
      return data.data as PeopleData
    },
  })

  const d = q.data
  const factories = d?.factories || []
  const rows = d?.byFactory || []

  return (
    <PageLayout
      title="Payroll & attendance"
      description="View attendance and payroll across sub-factories."
      actions={
        <Select value={orgId} onValueChange={setOrgId}>
          <SelectTrigger className="h-8 w-[180px] sm:w-[210px] bg-white text-xs font-medium">
            <SelectValue placeholder="All factories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All factories</SelectItem>
            {factories.map((f) => (
              <SelectItem key={f.id} value={String(f.id)} className="text-xs">
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <div className="space-y-3">
        {q.isLoading || !d ? (
          <div className="h-14 animate-pulse rounded-lg border border-slate-200 bg-slate-100" />
        ) : (
          <>
            {/* Compact single divided KPI strip */}
            <div className="grid grid-cols-3 sm:grid-cols-6 divide-x divide-y sm:divide-y-0 divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <StatCell label="Employees" value={String(d.totals.employees)} />
              <StatCell label="Staff" value={String(d.totals.staff ?? 0)} />
              <StatCell label="Operators" value={String(d.totals.operators ?? 0)} />
              <StatCell label="Present" value={String(d.totals.presentToday)} tone="good" />
              <StatCell label="Absent" value={String(d.totals.absentToday)} tone={d.totals.absentToday > 0 ? 'warn' : 'neutral'} />
              <StatCell label="Wage bill" value={formatMoney(d.totals.wageBill, 'NGN', { maximumFractionDigits: 0 })} />
            </div>

            {/* Clean factory table with Attendance & Payroll View buttons */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {rows.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">No sub-factories found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Factory</th>
                        <th className="px-3 py-2.5 text-right">Staff</th>
                        <th className="px-3 py-2.5 text-right">Operators</th>
                        <th className="px-3 py-2.5 text-right">Present</th>
                        <th className="px-3 py-2.5 text-right">Absent</th>
                        <th className="px-3 py-2.5 text-right">Latest payroll</th>
                        <th className="px-4 py-2.5 text-right">View</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{f.name}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{f.staff ?? 0}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{f.operators ?? 0}</td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-700">{f.presentToday}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-amber-700">{f.absentToday}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            <span className="font-bold text-slate-900">
                              {f.latestWageBill > 0 ? formatMoney(f.latestWageBill, 'NGN', { maximumFractionDigits: 0 }) : '—'}
                            </span>
                            {f.latestPayrollStatus ? (
                              <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                                {f.latestPayrollStatus}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-[11px] font-semibold gap-1">
                                <Link to={`/group/people/${f.id}/attendance`}>
                                  <CalendarCheck className="size-3" />
                                  Attendance
                                </Link>
                              </Button>
                              <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-[11px] font-semibold gap-1">
                                <Link to={`/group/people/${f.id}/payroll`}>
                                  <Wallet className="size-3" />
                                  Payroll
                                </Link>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </PageLayout>
  )
}

function StatCell({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: string
  tone?: 'neutral' | 'good' | 'warn'
}) {
  return (
    <div className="px-2.5 py-2 sm:px-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p
        className={`text-sm font-bold tabular-nums leading-tight ${
          tone === 'good' ? 'text-emerald-700' : tone === 'warn' ? 'text-amber-700' : 'text-slate-900'
        }`}
      >
        {value}
      </p>
    </div>
  )
}
