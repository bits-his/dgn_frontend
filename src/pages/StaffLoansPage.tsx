import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, ChevronDown, ChevronUp, Plus, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type Worker = {
  id: number
  name: string
  employeeCode: string
  isActive: boolean
}

type LoanPayment = {
  id: number
  periodKey: string
  periodLabel: string
  amount: number
  balanceAfter: number
  source: 'PAYROLL' | 'MANUAL'
  reference?: string | null
  notes?: string | null
  paidAt: string
}

type LoanRow = {
  id: number
  employeeId: number
  employeeName: string
  employeeCode: string | null
  principalAmount: number
  monthlyDeduction: number
  totalMonths: number
  balanceRemaining: number
  totalRepaid: number
  monthsPaid: number
  monthsRemaining: number
  startPeriodKey: string
  startPeriodLabel: string
  status: 'ACTIVE' | 'PAUSED' | 'PAID_OFF'
  paymentMethod: string | null
  payments: LoanPayment[]
}

type LoanSummary = {
  activeCount: number
  totalPrincipal: number
  totalRepaid: number
  totalOutstanding: number
  monthlyRecovery: number
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function currentPeriodKey() {
  const now = new Date()
  return `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function StaffLoansPage() {
  const qc = useQueryClient()
  const [loanOpen, setLoanOpen] = useState(false)
  const [advOpen, setAdvOpen] = useState(false)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [payPeriod, setPayPeriod] = useState(currentPeriodKey)
  const [payAmount, setPayAmount] = useState('')
  const [error, setError] = useState('')

  // Loan modal state
  const [employeeId, setEmployeeId] = useState('')
  const [principalAmount, setPrincipalAmount] = useState('')
  const [totalMonths, setTotalMonths] = useState('3')
  const [monthlyDeduction, setMonthlyDeduction] = useState('')
  const [startPeriodKey, setStartPeriodKey] = useState(currentPeriodKey)
  const [notes, setNotes] = useState('')

  // Advance modal state
  const [advEmployeeId, setAdvEmployeeId] = useState('')
  const [advAmount, setAdvAmount] = useState('')
  const [advNotes, setAdvNotes] = useState('')

  const workersQuery = useQuery({
    queryKey: ['staff-loans-workers'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees')
      const rows = Array.isArray(data?.data) ? (data.data as Worker[]) : []
      return rows.filter((w) => w.isActive)
    },
  })

  const loansQuery = useQuery({
    queryKey: ['staff-loans'],
    queryFn: async () => {
      const { data } = await api.get('/staff-loans')
      return data as { data: LoanRow[]; summary: LoanSummary }
    },
  })

  const advancesQuery = useQuery({
    queryKey: ['wage-advances'],
    queryFn: async () => {
      const { data } = await api.get('/labour/advances')
      return (Array.isArray(data?.data) ? data.data : []) as Array<{
        id: number
        entryType: string
        amount: number
        balanceAfter: number
        businessDate?: string | null
        reference?: string | null
        notes?: string | null
        employeeName?: string | null
        employee?: { firstname?: string; lastname?: string } | null
      }>
    },
  })

  const principalNum = Number(principalAmount) || 0
  const monthsNum = Number(totalMonths) || 0
  const previewMonthly =
    Number(monthlyDeduction) > 0
      ? Number(monthlyDeduction)
      : principalNum > 0 && monthsNum > 0
        ? Number((principalNum / monthsNum).toFixed(2))
        : 0

  const createLoan = useMutation({
    mutationFn: async () => {
      await api.post('/staff-loans', {
        employeeId: Number(employeeId),
        principalAmount: principalNum,
        totalMonths: monthsNum > 0 ? monthsNum : undefined,
        monthlyDeduction: Number(monthlyDeduction) > 0 ? Number(monthlyDeduction) : undefined,
        startPeriodKey,
        notes: notes || undefined,
      })
    },
    onSuccess: async () => {
      setEmployeeId('')
      setPrincipalAmount('')
      setMonthlyDeduction('')
      setNotes('')
      setError('')
      setLoanOpen(false)
      await qc.invalidateQueries({ queryKey: ['staff-loans'] })
      await qc.invalidateQueries({ queryKey: ['payroll-preview'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not issue loan.')
    },
  })

  const createAdvance = useMutation({
    mutationFn: async () => {
      await api.post('/labour/advances', {
        employeeId: Number(advEmployeeId),
        amount: Number(advAmount),
        paymentMethod: 'CASH',
        notes: advNotes || undefined,
      })
    },
    onSuccess: async () => {
      setAdvEmployeeId('')
      setAdvAmount('')
      setAdvNotes('')
      setError('')
      setAdvOpen(false)
      await qc.invalidateQueries({ queryKey: ['wage-advances'] })
      await qc.invalidateQueries({ queryKey: ['payroll-preview'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not record advance.')
    },
  })

  const recordPayment = useMutation({
    mutationFn: async ({ loanId, amount, periodKey }: { loanId: number; amount: number; periodKey: string }) => {
      await api.post(`/staff-loans/${loanId}/payments`, { amount, periodKey, source: 'MANUAL' })
    },
    onSuccess: async () => {
      setPayAmount('')
      setError('')
      await qc.invalidateQueries({ queryKey: ['staff-loans'] })
      await qc.invalidateQueries({ queryKey: ['payroll-preview'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not record repayment.')
    },
  })

  const toggleStatus = useMutation({
    mutationFn: async ({ loanId, status }: { loanId: number; status: 'ACTIVE' | 'PAUSED' }) => {
      await api.patch(`/staff-loans/${loanId}`, { status })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['staff-loans'] })
    },
  })

  const loans = loansQuery.data?.data || []
  const advances = advancesQuery.data || []
  const summary = loansQuery.data?.summary || {
    activeCount: 0,
    totalPrincipal: 0,
    totalRepaid: 0,
    totalOutstanding: 0,
    monthlyRecovery: 0,
  }

  return (
    <PageLayout
      title="Loans & advances"
      description="Multi-month loans and short-term wage advances. Both auto-deduct on Payroll."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => { setError(''); setAdvOpen(true) }}>
            <Banknote className="size-3.5 mr-1" />
            Issue advance
          </Button>
          <Button size="sm" onClick={() => { setError(''); setLoanOpen(true) }}>
            <Plus className="size-3.5 mr-1" />
            Issue loan
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <Stat label="Active loans" value={String(summary.activeCount)} note="Repaying" tone="navy" />
          <Stat label="Issued" value={money(summary.totalPrincipal)} note="Total loans" tone="sky" />
          <Stat label="Repaid" value={money(summary.totalRepaid)} note="Collected back" tone="teal" />
          <Stat label="Outstanding" value={money(summary.totalOutstanding)} note={`${money(summary.monthlyRecovery)}/mo`} tone="amber" />
        </div>

        {error && !loanOpen && !advOpen ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        ) : null}

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Wallet className="size-4 text-slate-700" />
              Staff loans ({loans.length})
            </h2>
          </div>
          {loans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
              <p className="text-xs text-slate-600">No staff loans recorded yet.</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => setLoanOpen(true)}>
                <Plus className="size-3.5 mr-1" />
                Issue first loan
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {loans.map((loan) => {
                const open = expandedId === loan.id
                const pct = loan.principalAmount > 0 ? Math.min(100, Math.round((loan.totalRepaid / loan.principalAmount) * 100)) : 0
                return (
                  <article key={loan.id} className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">{loan.employeeName}</p>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            loan.status === 'PAID_OFF'
                              ? 'bg-teal-50 text-teal-800'
                              : loan.status === 'PAUSED'
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}>
                            {loan.status === 'PAID_OFF' ? 'Paid off' : loan.status === 'PAUSED' ? 'Paused' : 'Active'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {money(loan.monthlyDeduction)}/mo · from {loan.startPeriodLabel}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-700">
                          <span>Loan <strong>{money(loan.principalAmount)}</strong></span>
                          <span className="text-teal-700">Repaid <strong>{money(loan.totalRepaid)}</strong></span>
                          <span className="text-amber-800">Left <strong>{money(loan.balanceRemaining)}</strong></span>
                          <span className="hidden text-slate-500 sm:inline">{pct}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {loan.status !== 'PAID_OFF' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            onClick={() => toggleStatus.mutate({ loanId: loan.id, status: loan.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' })}
                          >
                            {loan.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                          </Button>
                        ) : null}
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setExpandedId(open ? null : loan.id)}>
                          {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                          <span className="ml-1">Months ({loan.monthsPaid})</span>
                        </Button>
                      </div>
                    </div>

                    {open ? (
                      <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-2.5">
                        {loan.balanceRemaining > 0 ? (
                          <div className="flex flex-wrap items-end gap-2">
                            <div className="space-y-1">
                              <Label className="text-[11px]">Month (YYMM)</Label>
                              <Input className="h-8 w-24 text-xs" value={payPeriod} onChange={(e) => setPayPeriod(e.target.value)} />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px]">Amount (₦)</Label>
                              <Input
                                className="h-8 w-32 text-xs"
                                type="number"
                                min="1"
                                step="any"
                                placeholder={String(Math.min(loan.monthlyDeduction, loan.balanceRemaining))}
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                              />
                            </div>
                            <Button
                              size="sm"
                              className="h-8 text-xs"
                              disabled={recordPayment.isPending}
                              onClick={() =>
                                recordPayment.mutate({
                                  loanId: loan.id,
                                  periodKey: payPeriod,
                                  amount: Number(payAmount) || Math.min(loan.monthlyDeduction, loan.balanceRemaining),
                                })
                              }
                            >
                              Record payment
                            </Button>
                          </div>
                        ) : null}

                        {loan.payments.length === 0 ? (
                          <p className="text-xs text-slate-500">No monthly repayments recorded yet.</p>
                        ) : (
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full text-xs">
                              <thead className="bg-slate-50 text-left text-slate-600">
                                <tr>
                                  <th className="px-2.5 py-1.5 font-medium">Month</th>
                                  <th className="px-2.5 py-1.5 font-medium">Amount paid</th>
                                  <th className="px-2.5 py-1.5 font-medium">Balance after</th>
                                  <th className="px-2.5 py-1.5 font-medium">Source</th>
                                  <th className="px-2.5 py-1.5 font-medium">Recorded</th>
                                </tr>
                              </thead>
                              <tbody>
                                {loan.payments.map((p) => (
                                  <tr key={p.id} className="border-t border-slate-100">
                                    <td className="px-2.5 py-1.5 font-medium">{p.periodLabel} ({p.periodKey})</td>
                                    <td className="px-2.5 py-1.5 tabular-nums text-teal-700">{money(p.amount)}</td>
                                    <td className="px-2.5 py-1.5 tabular-nums">{money(p.balanceAfter)}</td>
                                    <td className="px-2.5 py-1.5">{p.source}</td>
                                    <td className="px-2.5 py-1.5 text-slate-500">{new Date(p.paidAt).toLocaleDateString()}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </article>
                )
              })}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Banknote className="size-4 text-slate-700" />
            Wage advances ({advances.length})
          </h2>
          {advances.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center">
              <p className="text-xs text-slate-600">No wage advances recorded yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Worker</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Amount</th>
                    <th className="px-3 py-2 font-medium">Balance after</th>
                    <th className="px-3 py-2 font-medium">Ref / Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {advances.slice(0, 20).map((adv) => {
                    const name =
                      adv.employeeName ||
                      [adv.employee?.firstname, adv.employee?.lastname].filter(Boolean).join(' ') ||
                      'Worker'
                    return (
                      <tr key={adv.id} className="border-t border-slate-100">
                        <td className="px-3 py-2">{adv.businessDate || '—'}</td>
                        <td className="px-3 py-2 font-medium">{name}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            adv.entryType === 'RECOVER' ? 'bg-teal-50 text-teal-800' : 'bg-amber-50 text-amber-800'
                          }`}>
                            {adv.entryType}
                          </span>
                        </td>
                        <td className="px-3 py-2 tabular-nums">{money(Number(adv.amount || 0))}</td>
                        <td className="px-3 py-2 tabular-nums">{money(Number(adv.balanceAfter || 0))}</td>
                        <td className="px-3 py-2 text-slate-500">{adv.reference || adv.notes || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Issue Loan Modal */}
      <Dialog open={loanOpen} onOpenChange={setLoanOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Issue staff loan</DialogTitle>
            <DialogDescription>Set the loan amount and monthly repayment plan. Payroll deducts automatically each month.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              createLoan.mutate()
            }}
          >
            <div className="space-y-1">
              <Label className="text-xs">Worker</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose worker" /></SelectTrigger>
                <SelectContent>
                  {(workersQuery.data || []).map((w) => (
                    <SelectItem key={w.id} value={String(w.id)}>{w.name} ({w.employeeCode})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Loan amount (₦)</Label>
                <Input className="h-9 text-xs" type="number" min="1" step="any" value={principalAmount} onChange={(e) => setPrincipalAmount(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Months to repay</Label>
                <Input className="h-9 text-xs" type="number" min="1" max="60" value={totalMonths} onChange={(e) => setTotalMonths(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Monthly cut (₦, optional)</Label>
                <Input className="h-9 text-xs" type="number" min="0" step="any" placeholder={previewMonthly > 0 ? String(previewMonthly) : 'Auto'} value={monthlyDeduction} onChange={(e) => setMonthlyDeduction(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Start month (YYMM)</Label>
                <Input className="h-9 text-xs" value={startPeriodKey} onChange={(e) => setStartPeriodKey(e.target.value)} placeholder="2612" />
              </div>
            </div>
            {previewMonthly > 0 ? (
              <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                Repayment plan: <strong>{money(previewMonthly)}/month</strong>
              </p>
            ) : null}
            <Input className="h-9 text-xs" placeholder="Optional note / reason…" value={notes} onChange={(e) => setNotes(e.target.value)} />
            {error ? <p className="text-xs text-red-600">{error}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLoanOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createLoan.isPending || !employeeId || principalNum <= 0}>
                {createLoan.isPending ? 'Saving…' : 'Issue loan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Issue Wage Advance Modal */}
      <Dialog open={advOpen} onOpenChange={setAdvOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Issue wage advance</DialogTitle>
            <DialogDescription>Short-term cash collected against upcoming wages. Recovered automatically on the next payroll run.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              createAdvance.mutate()
            }}
          >
            <div className="space-y-1">
              <Label className="text-xs">Worker</Label>
              <Select value={advEmployeeId} onValueChange={setAdvEmployeeId}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose worker" /></SelectTrigger>
                <SelectContent>
                  {(workersQuery.data || []).map((w) => (
                    <SelectItem key={w.id} value={String(w.id)}>{w.name} ({w.employeeCode})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Advance amount (₦)</Label>
              <Input className="h-9 text-xs" type="number" min="1" step="any" value={advAmount} onChange={(e) => setAdvAmount(e.target.value)} required />
            </div>
            <Input className="h-9 text-xs" placeholder="Optional note / reason…" value={advNotes} onChange={(e) => setAdvNotes(e.target.value)} />
            {error ? <p className="text-xs text-red-600">{error}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdvOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createAdvance.isPending || !advEmployeeId || Number(advAmount) <= 0}>
                {createAdvance.isPending ? 'Saving…' : 'Record advance'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageLayout>
  )
}

function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: string
  note: string
  tone: 'navy' | 'teal' | 'amber' | 'sky'
}) {
  const tones = {
    navy: 'border-slate-200 bg-slate-50 text-slate-900',
    teal: 'border-teal-100 bg-teal-50 text-teal-950',
    amber: 'border-amber-100 bg-amber-50 text-amber-950',
    sky: 'border-sky-100 bg-sky-50 text-sky-950',
  }
  return (
    <div className={`rounded-lg border px-2.5 py-2 ${tones[tone]}`}>
      <p className="text-[11px] font-medium opacity-85">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums leading-tight">{value}</p>
      <p className="mt-0.5 truncate text-[10px] opacity-75">{note}</p>
    </div>
  )
}
