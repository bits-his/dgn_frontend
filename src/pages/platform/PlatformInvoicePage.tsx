import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { InvoiceKindPill, InvoicePill } from './status'
import { money, type InvoiceRow } from './types'

function todayInput() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function PlatformInvoicePage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const [method, setMethod] = useState('Transfer')
  const [reference, setReference] = useState('')
  const [paidAt, setPaidAt] = useState(todayInput)
  const [error, setError] = useState('')

  const invoiceQuery = useQuery({
    queryKey: ['platform-invoice', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/invoices/${id}`)
      return data.data as InvoiceRow
    },
  })
  const invoice = invoiceQuery.data

  const markPaid = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/platform/invoices/${id}/paid`, { method, reference, paidAt })
      return data.data as InvoiceRow
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platform-invoice', id] })
      await qc.invalidateQueries({ queryKey: ['platform-invoices'] })
      await qc.invalidateQueries({ queryKey: ['platform-payments'] })
      await qc.invalidateQueries({ queryKey: ['platform-factories'] })
      await qc.invalidateQueries({ queryKey: ['platform-overview'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not mark this invoice paid.')
    },
  })

  return (
    <PageLayout
      back
      backTo="/platform/billing?tab=invoices"
      backLabel="Billing"
      title={invoice ? invoice.invoiceNumber : 'Invoice'}
      actions={
        invoice ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/billing/invoices/${invoice.id}/print`}>Print invoice</Link>
            </Button>
            {invoice.status === 'PAID' ? (
              <Button size="sm" asChild>
                <Link to={`/platform/billing/invoices/${invoice.id}/receipt`}>Receipt</Link>
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {invoiceQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !invoice ? (
        <p className="py-6 text-sm text-red-600">Could not load this invoice.</p>
      ) : (
        <div className="space-y-4">
          <div className={`rounded-lg border px-3 py-3 ${invoice.status === 'PAID' ? 'border-teal-100 bg-teal-50/60' : 'border-amber-100 bg-amber-50/60'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-zinc-900">{invoice.factory?.name || 'Factory'}</span>
              <InvoiceKindPill coversSubscription={invoice.coversSubscription} />
              <InvoicePill status={invoice.status} />
            </div>
            <p className={`mt-2 text-sm ${invoice.status === 'PAID' ? 'text-teal-900' : 'text-amber-900'}`}>
              {money(invoice.amount, invoice.currency)}
              <span className="mx-2 opacity-40">·</span>
              Issued {invoice.issuedAt}
              {invoice.dueAt ? ` · Due ${invoice.dueAt}` : ''}
            </p>
            {invoice.coversSubscription && invoice.periodStart && invoice.periodEnd ? (
              <p className={`mt-1 text-xs ${invoice.status === 'PAID' ? 'text-teal-800' : 'text-amber-800'}`}>
                Covers {invoice.periodStart} to {invoice.periodEnd}
                {invoice.billingMonths ? ` · ${invoice.billingMonths} ${invoice.billingMonths === 1 ? 'month' : 'months'}` : ''}
              </p>
            ) : null}
          </div>

          <div className="overflow-hidden rounded-lg border border-[var(--line)] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--line)] text-xs text-zinc-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 text-right font-medium">Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, index) => (
                  <tr key={`${item.description}-${index}`} className="border-b border-[var(--line)] last:border-0">
                    <td className="px-3 py-2">{item.description}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(item.unitAmount, invoice.currency)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(item.lineTotal, invoice.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {invoice.notes ? <p className="text-sm text-zinc-600">{invoice.notes}</p> : null}
          {invoice.coversSubscription ? (
            <p className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-sm text-sky-900">
              This is a subscription invoice. Recording payment here also records a subscription payment and activates the plan period.
            </p>
          ) : (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
              This is a service invoice. Recording payment settles this charge only. The subscription stays as it is.
            </p>
          )}

          {invoice.status === 'PAID' ? (
            <p className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-sm text-teal-900">
              Paid {invoice.paidAt || ''}
              {invoice.method ? ` · ${invoice.method}` : ''}
              {invoice.reference ? ` · ${invoice.reference}` : ''}
            </p>
          ) : (
            <section className="max-w-xl space-y-2 rounded-lg border border-amber-100 bg-amber-50/50 p-3">
              <h2 className="text-sm font-semibold">Record payment</h2>
              <p className="text-xs text-amber-900">
                {invoice.coversSubscription
                  ? 'Enter how the factory paid this subscription invoice.'
                  : 'Enter how the factory paid this service invoice.'}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="space-y-1">
                  <Label className="text-xs font-medium">Method</Label>
                  <Input value={method} onChange={(e) => setMethod(e.target.value)} />
                </label>
                <label className="space-y-1">
                  <Label className="text-xs font-medium">Reference</Label>
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} />
                </label>
                <label className="space-y-1">
                  <Label className="text-xs font-medium">Paid on</Label>
                  <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
                </label>
              </div>
              {error && <p className="text-xs text-red-600">{error}</p>}
              <Button disabled={markPaid.isPending} onClick={() => { setError(''); markPaid.mutate() }}>
                {markPaid.isPending ? 'Saving…' : 'Record payment'}
              </Button>
            </section>
          )}
        </div>
      )}
    </PageLayout>
  )
}
