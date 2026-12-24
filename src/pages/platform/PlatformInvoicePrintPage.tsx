import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { money, type InvoiceRow } from './types'

export function PlatformInvoicePrintPage() {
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
      backTo={invoice ? `/platform/billing/invoices/${invoice.id}` : '/platform/billing'}
      backLabel="Invoice"
      title={invoice ? invoice.invoiceNumber : 'Invoice'}
      printHideHeader
      actions={
        invoice ? (
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        ) : null
      }
    >
      {invoiceQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !invoice ? (
        <p className="py-6 text-sm text-red-600">Could not load this invoice.</p>
      ) : (
        <article className="dgn-doc mx-auto w-full max-w-[210mm] bg-white print:max-w-none">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-zinc-300 pb-5">
            <div>
              <p className="text-lg font-semibold">Factory billing</p>
              <p className="mt-1 text-sm text-zinc-600">{invoice?.coversSubscription ? 'Subscription invoice' : 'Service invoice'}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Invoice</p>
              <p className="mt-1 font-mono text-lg font-semibold">{invoice.invoiceNumber}</p>
              <p className="mt-1 text-sm text-zinc-700">Issued {invoice.issuedAt}</p>
              {invoice.dueAt ? <p className="text-sm text-zinc-700">Due {invoice.dueAt}</p> : null}
              <p className="mt-1 text-sm font-semibold">{invoice.status === 'PAID' ? 'Paid' : 'Unpaid'}</p>
              {invoice.coversSubscription && invoice.periodStart && invoice.periodEnd ? (
                <p className="text-sm text-zinc-700">Covers {invoice.periodStart} to {invoice.periodEnd}</p>
              ) : null}
            </div>
          </header>

          <section className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Bill to</p>
            <p className="mt-1 text-base font-semibold">{factory?.legalName || factory?.name || 'Factory'}</p>
            {factory?.name && factory.legalName && factory.legalName !== factory.name ? (
              <p className="text-sm text-zinc-600">{factory.name}</p>
            ) : null}
            {place ? <p className="text-sm text-zinc-600">{place}</p> : null}
            {factory?.phone ? <p className="text-sm text-zinc-600">{factory.phone}</p> : null}
            {factory?.email ? <p className="text-sm text-zinc-600">{factory.email}</p> : null}
          </section>

          <table className="mt-6 w-full text-left text-sm">
            <thead className="border-b border-zinc-300 text-xs text-zinc-500">
              <tr>
                <th className="py-2 pr-2 font-medium">Item</th>
                <th className="px-2 py-2 text-right font-medium">Qty</th>
                <th className="px-2 py-2 text-right font-medium">Amount</th>
                <th className="py-2 pl-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, index) => (
                <tr key={`${item.description}-${index}`} className="border-b border-zinc-200">
                  <td className="py-2 pr-2">{item.description}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{item.quantity}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{money(item.unitAmount, invoice.currency)}</td>
                  <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums">{money(item.lineTotal, invoice.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex justify-end">
            <p className="text-base font-semibold tabular-nums">Total {money(invoice.amount, invoice.currency)}</p>
          </div>

          {invoice.notes ? <p className="mt-4 text-sm text-zinc-600">{invoice.notes}</p> : null}
          {invoice.status === 'PAID' ? (
            <p className="mt-4 text-sm text-zinc-700">
              Paid {invoice.paidAt || ''}
              {invoice.method ? ` · ${invoice.method}` : ''}
              {invoice.reference ? ` · ${invoice.reference}` : ''}
            </p>
          ) : null}
        </article>
      )}
    </PageLayout>
  )
}
