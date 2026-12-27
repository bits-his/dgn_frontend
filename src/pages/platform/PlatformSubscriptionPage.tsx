import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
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

const DURATION_OPTIONS = [
  ['1', '1 month'],
  ['2', '2 months'],
  ['3', '3 months'],
  ['6', '6 months'],
  ['12', '12 months (1 year)'],
] as const

export function PlatformSubscriptionPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [months, setMonths] = useState('1')
  const [monthlyAmount, setMonthlyAmount] = useState('25000')
  const [notes, setNotes] = useState('')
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
      return (data.data as PlanRow[]).filter((p) => p.isActive !== false)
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
  const defaultPlan = (plans.data || []).find((p) => p.id === factory?.plan?.id) || plans.data?.[0]

  useEffect(() => {
    if (!factory) return
    const currentAmount = Number(factory.billing?.amount || 0)
    const fallback = Number(defaultPlan?.price || 25000)
    setMonthlyAmount(String(currentAmount > 0 ? currentAmount : fallback))
  }, [factory, defaultPlan])

  const monthCount = Number(months || 1)
  const totalAmount = monthCount * Number(monthlyAmount || 0)

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['platform-factory', id] })
    await qc.invalidateQueries({ queryKey: ['platform-factories'] })
    await qc.invalidateQueries({ queryKey: ['platform-payments'] })
    await qc.invalidateQueries({ queryKey: ['platform-payments', id] })
    await qc.invalidateQueries({ queryKey: ['platform-invoices'] })
    await qc.invalidateQueries({ queryKey: ['platform-invoices', id] })
    await qc.invalidateQueries({ queryKey: ['platform-overview'] })
  }

  const generateInvoice = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/platform/invoices', {
        organizationId: Number(id),
        coversSubscription: true,
        planId: defaultPlan?.id,
        billingMonths: monthCount,
        billingAmount: Number(monthlyAmount || 0),
        notes: notes.trim() || undefined,
      })
      return data.data as { id: number }
    },
    onSuccess: async (inv) => {
      await refresh()
      navigate(`/platform/billing/invoices/${inv.id}`)
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not generate invoice.')
    },
  })

  const paymentColumns = useMemo<ColumnDef<PaymentRow>[]>(
    () => [
      {
        accessorKey: 'amount',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">{money(row.original.amount, row.original.currency)}</span>
        ),
      },
      { accessorKey: 'paidAt', header: 'Paid on', cell: ({ row }) => row.original.paidAt || '—' },
      {
        id: 'period',
        header: 'Covers period',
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
              <Link to={`/platform/billing/invoices/new?kind=service&factory=${factory.id}`}>Onboarding invoice</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/factories/${factory.id}`}>Factory settings</Link>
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
          {/* Current status */}
          <div
            className={`rounded-xl border px-4 py-3 ${
              factory.billing?.label === 'Complimentary'
                ? 'border-sky-200 bg-sky-50/60'
                : factory.billing?.paid
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : 'border-amber-200 bg-amber-50/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <BillingPill factory={factory} />
                <StatusPill active={factory.isActive} />
              </div>
              <p className="text-xs font-semibold tabular-nums text-slate-800">
                {money(factory.billing?.amount || 0, factory.currency || 'NGN')} / {(factory.billing?.interval || 'MONTHLY').toLowerCase() === 'yearly' ? 'year' : 'month'}
              </p>
            </div>
            <p className="mt-1.5 text-xs text-slate-700">
              {periodLine(factory)} · {factory.admin?.email || 'No admin'}
            </p>
          </div>

          {/* Simple Generate Subscription Invoice */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Generate subscription invoice</h2>
              <p className="text-xs text-zinc-500">
                When the invoice is marked paid, the factory’s subscription automatically activates or extends for that duration.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-4 items-end">
              <label className="space-y-1">
                <Label className="text-xs font-medium">Duration</Label>
                <Select value={months} onValueChange={setMonths}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DURATION_OPTIONS.map(([val, label]) => (
                      <SelectItem key={val} value={val}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1">
                <Label className="text-xs font-medium">Monthly rate (₦)</Label>
                <Input
                  type="number"
                  min="0"
                  value={monthlyAmount}
                  onChange={(e) => setMonthlyAmount(e.target.value)}
                  className="h-9 text-xs tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <Label className="text-xs font-medium">Note (optional)</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Q1 renewal"
                  className="h-9 text-xs"
                />
              </label>
              <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-stretch">
                <p className="text-xs font-semibold tabular-nums text-zinc-700 sm:text-right">
                  Total: {money(totalAmount, factory.currency || 'NGN')}
                </p>
                <Button
                  size="sm"
                  disabled={generateInvoice.isPending || totalAmount <= 0}
                  onClick={() => {
                    setError('')
                    setMessage('')
                    generateInvoice.mutate()
                  }}
                >
                  {generateInvoice.isPending ? 'Generating…' : 'Generate invoice'}
                </Button>
              </div>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            {message && <p className="text-xs text-emerald-700">{message}</p>}
          </section>

          {/* Invoices (onboarding + subscription) */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Invoices</h2>
              <Link to="/platform/billing?tab=invoices" className="text-xs font-medium text-zinc-500 hover:text-zinc-900">
                View all
              </Link>
            </div>
            {(invoices.data || []).length === 0 && !invoices.isLoading ? (
              <p className="rounded-xl border border-slate-200 bg-white px-3 py-4 text-xs text-zinc-500">
                No invoices yet for this factory.
              </p>
            ) : (
              <div className="grid gap-2">
                {(invoices.data || []).map((invoice) => (
                  <article
                    key={invoice.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                      invoice.status === 'PAID'
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-amber-200 bg-amber-50/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link to={`/platform/billing/invoices/${invoice.id}`} className="text-xs font-semibold hover:underline">
                          {invoice.invoiceNumber}
                        </Link>
                        <InvoiceKindPill coversSubscription={invoice.coversSubscription} />
                        <InvoicePill status={invoice.status} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                        {money(invoice.amount, invoice.currency)} · Issued {invoice.issuedAt}
                        {invoice.periodStart && invoice.periodEnd ? ` · ${invoice.periodStart} → ${invoice.periodEnd}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {invoice.status === 'PAID' ? (
                        <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" asChild>
                          <Link to={`/platform/billing/invoices/${invoice.id}/receipt`}>Receipt</Link>
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant={invoice.status === 'PAID' ? 'outline' : 'default'}
                        className="h-7 px-2.5 text-xs"
                        asChild
                      >
                        <Link to={`/platform/billing/invoices/${invoice.id}`}>
                          {invoice.status === 'PAID' ? 'View' : 'Mark paid'}
                        </Link>
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Payment history */}
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Payment history</h2>
            {(payments.data || []).length === 0 && !payments.isLoading ? (
              <p className="rounded-xl border border-slate-200 bg-white px-3 py-4 text-xs text-zinc-500">
                No subscription payments recorded yet.
              </p>
            ) : (
              <>
                <div className="grid gap-1.5 md:hidden">
                  {(payments.data || []).map((item) => (
                    <article key={item.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold tabular-nums text-zinc-900">{money(item.amount, item.currency)}</p>
                        <p className="text-[11px] text-slate-600">
                          {item.paidAt || '—'}
                          {item.periodStart && item.periodEnd ? ` · ${item.periodStart} → ${item.periodEnd}` : ''}
                        </p>
                      </div>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs shrink-0" asChild>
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
