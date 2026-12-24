import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import CustomTable1 from '@/components/CustomTable1'
import { BillingPill, InvoiceKindPill, InvoicePill, StatusPill } from './status'
import { money, periodLine, type FactoryRow, type InvoiceRow, type PaymentRow, type PlanRow } from './types'

function todayInput() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function PlatformSubscriptionPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const [planId, setPlanId] = useState('')
  const [amount, setAmount] = useState('')
  const [interval, setInterval] = useState('MONTHLY')
  const [payment, setPayment] = useState({ amount: '', method: 'Transfer', reference: '', paidAt: todayInput() })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const factoryQuery = useQuery({
    queryKey: ['platform-factory', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/organizations/${id}`)
      return data.data as FactoryRow
    },
  })
  const plans = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => {
      const { data } = await api.get('/platform/plans')
      return data.data as PlanRow[]
    },
  })
  const payments = useQuery({
    queryKey: ['platform-payments', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get('/platform/payments', { params: { organizationId: id } })
      return data.data as PaymentRow[]
    },
  })
  const invoices = useQuery({
    queryKey: ['platform-invoices', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get('/platform/invoices', { params: { organizationId: id } })
      return data.data as InvoiceRow[]
    },
  })

  const factory = factoryQuery.data

  useEffect(() => {
    if (!factory) return
    const nextAmount = String(factory.billing?.amount ?? factory.plan?.price ?? '')
    setPlanId(factory.plan ? String(factory.plan.id) : '')
    setAmount(nextAmount)
    setInterval(factory.billing?.interval || factory.plan?.interval || 'MONTHLY')
    setPayment((current) => ({
      ...current,
      amount: nextAmount,
      paidAt: current.paidAt || todayInput(),
    }))
  }, [factory])

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['platform-factory', id] })
    await qc.invalidateQueries({ queryKey: ['platform-factories'] })
    await qc.invalidateQueries({ queryKey: ['platform-payments'] })
    await qc.invalidateQueries({ queryKey: ['platform-payments', id] })
    await qc.invalidateQueries({ queryKey: ['platform-invoices'] })
    await qc.invalidateQueries({ queryKey: ['platform-invoices', id] })
    await qc.invalidateQueries({ queryKey: ['platform-overview'] })
  }

  const savePlan = useMutation({
    mutationFn: async () => {
      await api.patch(`/platform/organizations/${id}`, {
        planId: Number(planId),
        billingAmount: Number(amount || 0),
        billingInterval: interval,
      })
    },
    onSuccess: async () => {
      setMessage('Plan saved.')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not save the plan.')
    },
  })

  const activate = useMutation({
    mutationFn: async () => {
      await api.patch(`/platform/organizations/${id}`, {
        planId: Number(planId),
        billingAmount: Number(amount || 0),
        billingInterval: interval,
      })
      await api.post(`/platform/organizations/${id}/payments`, {
        amount: Number(payment.amount || amount || 0),
        method: payment.method,
        reference: payment.reference,
        paidAt: payment.paidAt || undefined,
      })
    },
    onSuccess: async () => {
      setMessage('Payment recorded. The subscription is active for the next period.')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not record the payment.')
    },
  })

  const paymentColumns = useMemo<ColumnDef<PaymentRow>[]>(
    () => [
      {
        accessorKey: 'amount',
        header: 'Amount',
        cell: ({ row }) => money(row.original.amount, row.original.currency),
      },
      { accessorKey: 'paidAt', header: 'Paid', cell: ({ row }) => row.original.paidAt || '—' },
      {
        id: 'period',
        header: 'Covers',
        cell: ({ row }) =>
          row.original.periodStart && row.original.periodEnd
            ? `${row.original.periodStart} to ${row.original.periodEnd}`
            : '—',
      },
      {
        accessorKey: 'reference',
        header: 'Reference',
        cell: ({ row }) => row.original.reference || row.original.method || '—',
      },
      {
        id: 'receipt',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/billing/payments/${row.original.id}/receipt`}>Receipt</Link>
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <PageLayout
      back
      backTo="/platform/billing"
      backLabel="Billing"
      title={factory ? factory.name : 'Subscription'}
      actions={
        factory ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/billing/invoices/new?kind=subscription&factory=${factory.id}`}>Subscription invoice</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/factories/${factory.id}`}>Factory</Link>
            </Button>
          </div>
        ) : null
      }
    >
      {factoryQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !factory ? (
        <p className="py-6 text-sm text-red-600">Could not load this factory.</p>
      ) : (
        <div className="space-y-4">
          <div className={`rounded-lg border px-3 py-3 ${
            factory.billing?.label === 'Complimentary'
              ? 'border-sky-100 bg-sky-50/60'
              : factory.billing?.paid
                ? 'border-teal-100 bg-teal-50/50'
                : 'border-amber-100 bg-amber-50/60'
          }`}>
            <div className="flex flex-wrap items-center gap-2">
              <BillingPill factory={factory} />
              <StatusPill active={factory.isActive} />
              <span className="text-sm font-semibold text-zinc-900">{factory.plan?.name || 'No plan'}</span>
            </div>
            <p className="mt-2 text-sm text-slate-800">
              {money(factory.billing?.amount || 0, factory.currency || 'NGN')}
              <span className="mx-2 text-slate-400">·</span>
              {(factory.billing?.interval || 'MONTHLY').toLowerCase()}
              <span className="mx-2 text-slate-400">·</span>
              {periodLine(factory)}
            </p>
            <p className="mt-1 text-xs text-slate-700">{factory.admin?.email || 'No admin'}</p>
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Plan</h2>
            <div className="grid grid-cols-3 gap-1.5">
              {(plans.data || []).map((plan) => {
                const selected = String(plan.id) === planId
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      setPlanId(String(plan.id))
                      setAmount(String(plan.price))
                      setInterval(plan.interval)
                      setPayment((current) => ({ ...current, amount: String(plan.price) }))
                    }}
                    className={`flex min-h-9 flex-col items-start justify-center rounded-md border px-2 py-1.5 text-left sm:h-9 sm:flex-row sm:items-center sm:justify-between sm:py-0 ${selected ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-[var(--line)] bg-white'}`}
                  >
                    <span className="text-xs font-semibold">{plan.name}</span>
                    <span className="text-[11px] tabular-nums">{money(plan.price, plan.currency)}</span>
                  </button>
                )
              })}
            </div>
          </section>

          <div className="grid gap-3 lg:grid-cols-2">
            <section className="space-y-2 rounded-lg border border-sky-100 bg-sky-50/40 p-3">
              <h2 className="text-sm font-semibold">Amount</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Amount" value={amount} onChange={setAmount} />
                <label className="space-y-1">
                  <Label className="text-xs font-medium">Interval</Label>
                  <Select value={interval} onValueChange={setInterval}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MONTHLY">Monthly</SelectItem>
                      <SelectItem value="YEARLY">Yearly</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={savePlan.isPending}
                onClick={() => {
                  setError('')
                  setMessage('')
                  savePlan.mutate()
                }}
              >
                {savePlan.isPending ? 'Saving…' : 'Save plan'}
              </Button>
            </section>

            <section className="space-y-2 rounded-lg border border-teal-100 bg-teal-50/40 p-3">
              <h2 className="text-sm font-semibold">Record subscription payment</h2>
              <p className="text-xs text-teal-900">
                {factory.billing?.paid
                  ? 'Use this when the factory has paid for the next plan period. It extends the paid period. It does not create an invoice.'
                  : 'Use this when the factory has paid for the plan. It activates the subscription. It does not create an invoice.'}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Amount paid" value={payment.amount} onChange={(value) => setPayment((s) => ({ ...s, amount: value }))} />
                <Field label="Method" value={payment.method} onChange={(value) => setPayment((s) => ({ ...s, method: value }))} />
                <Field label="Reference" value={payment.reference} onChange={(value) => setPayment((s) => ({ ...s, reference: value }))} />
                <Field label="Paid on" type="date" value={payment.paidAt} onChange={(value) => setPayment((s) => ({ ...s, paidAt: value }))} />
              </div>
              <Button
                disabled={activate.isPending}
                onClick={() => {
                  setError('')
                  setMessage('')
                  activate.mutate()
                }}
              >
                {activate.isPending ? 'Saving…' : factory.billing?.paid ? 'Record subscription payment' : 'Activate subscription'}
              </Button>
            </section>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
          {message && <p className="text-xs text-emerald-800">{message}</p>}

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Subscription invoices</h2>
              <Link to="/platform/billing" className="text-xs font-medium text-zinc-600 hover:underline">
                All invoices
              </Link>
            </div>
            {(invoices.data || []).filter((invoice) => invoice.coversSubscription).length === 0 && !invoices.isLoading ? (
              <p className="rounded-lg border border-[var(--line)] bg-white px-3 py-4 text-sm text-zinc-500">
                No subscription invoices for this factory.
              </p>
            ) : (
              <div className="grid gap-2">
                {(invoices.data || []).filter((invoice) => invoice.coversSubscription).map((invoice) => (
                  <article
                    key={invoice.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-3 ${invoice.status === 'PAID' ? 'border-teal-100 bg-teal-50/50' : 'border-amber-100 bg-amber-50/60'}`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/platform/billing/invoices/${invoice.id}`} className="text-sm font-semibold hover:underline">
                          {invoice.invoiceNumber}
                        </Link>
                        <InvoiceKindPill coversSubscription={invoice.coversSubscription} />
                        <InvoicePill status={invoice.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-700">
                        {money(invoice.amount, invoice.currency)} · Issued {invoice.issuedAt}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {invoice.status === 'PAID' ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/platform/billing/invoices/${invoice.id}/receipt`}>Receipt</Link>
                        </Button>
                      ) : null}
                      <Button size="sm" variant={invoice.status === 'PAID' ? 'outline' : 'default'} asChild>
                        <Link to={`/platform/billing/invoices/${invoice.id}`}>{invoice.status === 'PAID' ? 'Open' : 'Record payment'}</Link>
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold">Subscription payments</h2>
            {(payments.data || []).length === 0 && !payments.isLoading ? (
              <p className="rounded-lg border border-[var(--line)] bg-white px-3 py-4 text-sm text-zinc-500">
                No payments recorded for this factory.
              </p>
            ) : (
              <>
                <div className="grid gap-2 md:hidden">
                  {(payments.data || []).map((item) => (
                    <article key={item.id} className="rounded-lg border border-sky-100 bg-sky-50/50 px-3 py-3">
                      <p className="text-sm font-semibold">{money(item.amount, item.currency)}</p>
                      <p className="mt-1 text-xs text-sky-950">{item.paidAt || '—'}</p>
                      <p className="text-xs text-sky-900">
                        {item.periodStart && item.periodEnd ? `${item.periodStart} to ${item.periodEnd}` : 'Period not set'}
                        {item.reference || item.method ? ` · ${item.reference || item.method}` : ''}
                      </p>
                      <Button size="sm" variant="outline" className="mt-3" asChild>
                        <Link to={`/platform/billing/payments/${item.id}/receipt`}>Receipt</Link>
                      </Button>
                    </article>
                  ))}
                </div>
                <div className="hidden md:block">
                  <CustomTable1 data={payments.data || []} columns={paymentColumns} loading={payments.isLoading} pagination={false} />
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </PageLayout>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
}) {
  return (
    <label className="space-y-1">
      <Label className="text-xs font-medium">{label}</Label>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
