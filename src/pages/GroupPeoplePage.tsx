import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { PageLayout } from '@/components/PageLayout'
import { cn } from '@/lib/utils'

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
  payrollRuns: Array<{
    id: string
    organizationId: number
    factoryName: string
    periodLabel: string
    status: string
    totalGross: number
    totalNet: number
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
  const showFactoryCol = orgId === 'all'

  return (
    <PageLayout
      title="Payroll & attendance"
      description="Today’s headcount and wage bill summary across sub-factories."
    >
      <div className="space-y-4">
        {/* Factory selector buttons */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setOrgId('all')}
            className={cn('rounded-lg border px-3 py-1.5 text-xs font-semibold transition', orgId === 'all' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
          >
            All factories
          </button>
          {factories.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setOrgId(String(f.id))}
              className={cn('rounded-lg border px-3 py-1.5 text-xs font-semibold transition', orgId === String(f.id) ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
            >
              {f.name}
            </button>
          ))}
        </div>

        {q.isLoading || !d ? (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => <div key={n} className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />)}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-3">
              <Tile label="Active employees" value={String(d.totals.employees)} />
              <Tile label="Staff" value={String(d.totals.staff ?? 0)} />
              <Tile label="Operators" value={String(d.totals.operators ?? 0)} />
              <Tile label="Present today" value={String(d.totals.presentToday)} tone="good" />
              <Tile label="Absent today" value={String(d.totals.absentToday)} tone={d.totals.absentToday > 0 ? 'warn' : 'neutral'} />
              <Tile label="Recent wage bill" value={formatMoney(d.totals.wageBill, 'NGN', { maximumFractionDigits: 0 })} />
            </div>

            {showFactoryCol && (
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-4 py-2.5">
                  <h2 className="text-sm font-semibold text-slate-900">By factory</h2>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Factory</th>
                      <th className="px-3 py-2 text-right">Staff</th>
                      <th className="px-3 py-2 text-right">Operators</th>
                      <th className="px-3 py-2 text-right">Employees</th>
                      <th className="px-3 py-2 text-right">Present</th>
                      <th className="px-3 py-2 text-right">Absent</th>
                      <th className="px-4 py-2 text-right">Latest payroll</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.byFactory.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{f.name}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{f.staff ?? 0}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{f.operators ?? 0}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{f.employees}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-700">{f.presentToday}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-amber-700">{f.absentToday}</td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                          {f.latestWageBill > 0 ? formatMoney(f.latestWageBill, 'NGN', { maximumFractionDigits: 0 }) : '—'}
                          {f.latestPayrollStatus ? (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                              {f.latestPayrollStatus}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-4 py-2.5">
                <h2 className="text-sm font-semibold text-slate-900">Recent payroll runs</h2>
              </div>
              {d.payrollRuns.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">No payroll runs recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {d.payrollRuns.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{r.periodLabel}</p>
                        {showFactoryCol && <p className="text-[11px] text-slate-500">{r.factoryName}</p>}
                      </div>
                      <div className="text-right">
                        <p className="font-bold tabular-nums text-slate-900">
                          {formatMoney(r.totalNet || r.totalGross, 'NGN', { maximumFractionDigits: 0 })}
                        </p>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">{r.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </PageLayout>
  )
}

function Tile({ label, value, tone = 'neutral' }: { label: string; value: string; tone?: 'neutral' | 'good' | 'warn' }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={cn('mt-0.5 text-base font-bold tabular-nums', tone === 'good' ? 'text-emerald-700' : tone === 'warn' ? 'text-amber-700' : 'text-slate-900')}>
        {value}
      </p>
    </div>
  )
}
