import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { PageLayout } from '@/components/PageLayout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type PayrollLine = {
  id: number
  employeeCode: string | null
  employeeName: string
  department: string
  grossPay: number
  deductions: number
  netPay: number
}

type PayrollRun = {
  id: number
  periodLabel: string
  status: string
  totalGross: number
  totalDeductions: number
  totalNet: number
  createdAt: string
  lines: PayrollLine[]
}

type PayrollResponse = {
  factory: { id: number; name: string }
  runs: PayrollRun[]
}

export function GroupPayrollDetailPage() {
  const { orgId = '' } = useParams()
  const [status, setStatus] = useState('ALL')
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null)

  const q = useQuery({
    queryKey: ['group-payroll', orgId, status],
    enabled: Boolean(orgId),
    queryFn: async () => {
      const { data } = await api.get(`/group/people/${orgId}/payroll`, {
        params: { status: status === 'ALL' ? undefined : status },
      })
      return data.data as PayrollResponse
    },
  })

  const d = q.data
  const runs = d?.runs || []
  const activeRun = runs.find((r) => r.id === selectedRunId) || runs[0] || null

  return (
    <PageLayout
      back
      backTo="/group/people"
      backLabel="Payroll & attendance"
      title={d?.factory?.name ? `${d.factory.name} · Payroll` : 'Factory payroll'}
      description="Inspect payroll runs and employee net pay breakdown."
      actions={
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 w-40 bg-white text-xs font-medium">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="DRAFT">Draft</SelectItem>
            <SelectItem value="APPROVED">Approved</SelectItem>
            <SelectItem value="PAID">Paid</SelectItem>
          </SelectContent>
        </Select>
      }
    >
      <div className="space-y-3">
        {q.isLoading ? (
          <p className="p-8 text-center text-xs text-slate-500">Loading payroll…</p>
        ) : runs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            No payroll runs match this filter.
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Payroll runs ({runs.length})
              </div>
              <div className="divide-y divide-slate-100">
                {runs.map((r) => {
                  const active = activeRun?.id === r.id
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRunId(r.id)}
                      className={`w-full px-3.5 py-2.5 text-left transition ${
                        active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold">{r.periodLabel}</p>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <p className={`mt-0.5 text-xs font-bold tabular-nums ${active ? 'text-white' : 'text-slate-900'}`}>
                        {formatMoney(r.totalNet || r.totalGross, 'NGN', { maximumFractionDigits: 0 })}
                      </p>
                    </button>
                  )
                })}
              </div>
            </section>

            {activeRun && (
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{activeRun.periodLabel}</h2>
                    <p className="text-[11px] text-slate-500">
                      {activeRun.lines.length} employee{activeRun.lines.length === 1 ? '' : 's'} · Status {activeRun.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total net</p>
                    <p className="text-base font-bold tabular-nums text-slate-900">
                      {formatMoney(activeRun.totalNet || activeRun.totalGross, 'NGN', { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                </div>

                {activeRun.lines.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">No line items recorded for this run.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-2">Employee</th>
                          <th className="px-3 py-2">Department</th>
                          <th className="px-3 py-2 text-right">Gross</th>
                          <th className="px-3 py-2 text-right">Deductions</th>
                          <th className="px-4 py-2 text-right">Net pay</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeRun.lines.map((l) => (
                          <tr key={l.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5">
                              <p className="font-semibold text-slate-900">{l.employeeName}</p>
                              {l.employeeCode ? (
                                <p className="font-mono text-[10px] text-slate-400">{l.employeeCode}</p>
                              ) : null}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">{l.department}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                              {formatMoney(l.grossPay, 'NGN', { maximumFractionDigits: 0 })}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-red-600">
                              {l.deductions > 0 ? `-${formatMoney(l.deductions, 'NGN', { maximumFractionDigits: 0 })}` : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                              {formatMoney(l.netPay, 'NGN', { maximumFractionDigits: 0 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </PageLayout>
  )
}
