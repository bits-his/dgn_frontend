import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { money, type InvoiceRow, type PaymentReceipt } from './types'

function paymentReceiptNumber(id: number) {
  return `RCP-${String(id).padStart(4, '0')}`
}

export function PlatformInvoiceReceiptPage() {
  const { id } = useParams()
  const invoiceQuery = useQuery({
    queryKey: ['platform-invoice', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/invoices/${id}`)
      return data.data as InvoiceRow
    },
  })
  const invoice = invoiceQuery.data
  const factory = invoice?.factory
  const place = [factory?.address, factory?.city, factory?.country].filter(Boolean).join(', ')

  return (
    <PageLayout
      back
      backTo={invoice ? `/platform/billing/invoices/${invoice.id}` : '/platform/billing?tab=invoices'}
      backLabel="Invoice"
      title={invoice ? `Receipt ${invoice.invoiceNumber}` : 'Receipt'}
      printHideHeader
      actions={
        invoice?.status === 'PAID' ? (
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        ) : null
      }
    >
      {invoiceQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !invoice ? (
        <p className="py-6 text-sm text-red-600">Could not load this receipt.</p>
      ) : invoice.status !== 'PAID' ? (
        <p className="py-6 text-sm text-zinc-600">
          This invoice is unpaid. Record the payment first, then print the receipt.
          {' '}
          <Link to={`/platform/billing/invoices/${invoice.id}`} className="font-semibold hover:underline">Open invoice</Link>
        </p>
      ) : (
        <article className="dgn-doc mx-auto w-full max-w-[210mm] bg-white print:max-w-none">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-zinc-300 pb-5">
            <div>
              <p className="text-lg font-semibold">Factory billing</p>
              <p className="mt-1 text-sm text-zinc-600">{invoice.coversSubscription ? 'Subscription receipt' : 'Service receipt'}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Receipt</p>
              <p className="mt-1 font-mono text-lg font-semibold">RCP-{invoice.invoiceNumber}</p>
              <p className="mt-1 text-sm text-zinc-700">For {invoice.invoiceNumber}</p>
              <p className="text-sm text-zinc-700">Paid {invoice.paidAt || '—'}</p>
              {invoice.coversSubscription && invoice.periodStart && invoice.periodEnd ? (
                <p className="text-sm text-zinc-700">Covers {invoice.periodStart} to {invoice.periodEnd}</p>
              ) : null}
            </div>
          </header>

          <section className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Received from</p>
            <p className="mt-1 text-base font-semibold">{factory?.legalName || factory?.name || 'Factory'}</p>
            {factory?.name && factory.legalName && factory.legalName !== factory.name ? (
              <p className="text-sm text-zinc-600">{factory.name}</p>
            ) : null}
            {place ? <p className="text-sm text-zinc-600">{place}</p> : null}
          </section>

          <table className="mt-6 w-full text-left text-sm">
            <thead className="border-b border-zinc-300 text-xs text-zinc-500">
              <tr>
                <th className="py-2 pr-2 font-medium">Item</th>
                <th className="px-2 py-2 text-right font-medium">Qty</th>
                <th className="py-2 pl-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, index) => (
                <tr key={`${item.description}-${index}`} className="border-b border-zinc-200">
                  <td className="py-2 pr-2">{item.description}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{item.quantity}</td>
                  <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums">{money(item.lineTotal, invoice.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex justify-end">
            <p className="text-base font-semibold tabular-nums">Amount received {money(invoice.amount, invoice.currency)}</p>
          </div>
          <p className="mt-4 text-sm text-zinc-700">
            {invoice.method || 'Payment'}
            {invoice.reference ? ` · ${invoice.reference}` : ''}
          </p>
        </article>
      )}
    </PageLayout>
  )
}

export function PlatformPaymentReceiptPage() {
  const { id } = useParams()
  const paymentQuery = useQuery({
    queryKey: ['platform-payment', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/payments/${id}`)
      return data.data as PaymentReceipt
    },
  })
  const payment = paymentQuery.data
  const factory = payment?.factory
  const place = [factory?.address, factory?.city, factory?.country].filter(Boolean).join(', ')

  return (
    <PageLayout
      back
      backTo="/platform/billing"
      backLabel="Billing"
      title={payment ? `Receipt ${paymentReceiptNumber(payment.id)}` : 'Receipt'}
      printHideHeader
      actions={
        payment ? (
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        ) : null
      }
    >
      {paymentQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !payment ? (
        <p className="py-6 text-sm text-red-600">Could not load this receipt.</p>
      ) : (
        <article className="dgn-doc mx-auto w-full max-w-[210mm] bg-white print:max-w-none">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-zinc-300 pb-5">
            <div>
              <p className="text-lg font-semibold">Factory billing</p>
              <p className="mt-1 text-sm text-zinc-600">Plan payment receipt</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Receipt</p>
              <p className="mt-1 font-mono text-lg font-semibold">{paymentReceiptNumber(payment.id)}</p>
              {payment.invoiceNumber ? <p className="mt-1 text-sm text-zinc-700">For {payment.invoiceNumber}</p> : null}
              <p className="text-sm text-zinc-700">Paid {payment.paidAt || '—'}</p>
            </div>
          </header>

          <section className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Received from</p>
            <p className="mt-1 text-base font-semibold">{factory?.legalName || factory?.name || payment.factoryName}</p>
            {place ? <p className="text-sm text-zinc-600">{place}</p> : null}
          </section>

          <div className="mt-6 border-t border-zinc-300 pt-4 text-sm">
            <p>Plan payment</p>
            {payment.periodStart && payment.periodEnd ? (
              <p className="mt-1 text-zinc-600">Covers {payment.periodStart} to {payment.periodEnd}</p>
            ) : null}
            <p className="mt-3 text-base font-semibold tabular-nums">Amount received {money(payment.amount, payment.currency)}</p>
            <p className="mt-3 text-zinc-700">
              {payment.method || 'Payment'}
              {payment.reference ? ` · ${payment.reference}` : ''}
            </p>
          </div>
        </article>
      )}
    </PageLayout>
  )
}
