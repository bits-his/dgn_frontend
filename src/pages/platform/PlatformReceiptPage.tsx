import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { money, type InvoiceRow, type PaymentReceipt } from './types'

const BRAND = {
  name: 'Factory Manager',
  tagline: 'Factory Intelligence & Control System',
  address: 'Kano, Nigeria',
  logoSrc: '/factory-manager-icon.png',
} as const

function ReceiptDoc({ children }: { children: React.ReactNode }) {
  return (
    <article className="dgn-doc mx-auto w-full overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none max-w-[210mm] print:max-w-none">
      {children}
    </article>
  )
}

function ReceiptHeader({ receiptNumber, label, detail }: { receiptNumber: string; label: string; detail?: string }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-6 border-b-4 border-zinc-900 px-8 py-6">
      <div className="flex items-center gap-4 min-w-0">
        <img src={BRAND.logoSrc} alt={BRAND.name} className="size-12 shrink-0 rounded-xl object-contain" />
        <div>
          <p className="text-xl font-black tracking-tight text-zinc-950">{BRAND.name}</p>
          <p className="text-xs text-zinc-500">{BRAND.tagline}</p>
          <p className="mt-1 text-[11px] text-zinc-400">{BRAND.address}</p>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">{label}</p>
        <p className="mt-1.5 font-mono text-2xl font-black tracking-tight text-zinc-950">{receiptNumber}</p>
        {detail && <p className="mt-1 text-xs text-zinc-500">{detail}</p>}
        <span className="mt-2 inline-flex items-center rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-bold text-emerald-800">
          ✓ Paid
        </span>
      </div>
    </header>
  )
}

function ReceiptFooter() {
  return (
    <footer className="flex items-center justify-between border-t-4 border-zinc-900 px-8 py-4 text-[11px] text-zinc-500">
      <div className="flex items-center gap-2">
        <img src={BRAND.logoSrc} alt="" className="size-5 object-contain opacity-60" />
        <span className="font-semibold text-zinc-700">{BRAND.name}</span>
      </div>
      <span>Thank you for your business.</span>
    </footer>
  )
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
  const details = invoice?.paymentDetails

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
          This invoice is unpaid. Record the payment first, then print the receipt.{' '}
          <Link to={`/platform/billing/invoices/${invoice.id}`} className="font-semibold hover:underline">
            Open invoice
          </Link>
        </p>
      ) : (
        <ReceiptDoc>
          <ReceiptHeader
            receiptNumber={`RCP-${invoice.invoiceNumber}`}
            label={invoice.coversSubscription ? 'Subscription Receipt' : 'Service Receipt'}
            detail={`For invoice ${invoice.invoiceNumber}`}
          />

          {/* Bill to */}
          <section className="border-b border-zinc-100 px-8 py-5">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Received from</p>
            <p className="mt-2 text-base font-bold text-zinc-950">{factory?.legalName || factory?.name || 'Factory'}</p>
            {factory?.name && factory.legalName && factory.legalName !== factory.name ? (
              <p className="text-sm text-zinc-500">{factory.name}</p>
            ) : null}
            {place ? <p className="text-sm text-zinc-500">{place}</p> : null}
          </section>

          {/* Items */}
          <div className="px-8 pt-5">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-y border-zinc-200 bg-zinc-50">
                  <th className="py-3 pl-4 pr-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Item</th>
                  <th className="px-3 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-zinc-500 w-16">Qty</th>
                  <th className="py-3 pl-3 pr-4 text-right text-[10px] font-bold uppercase tracking-wider text-zinc-500 w-36">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {invoice.items.map((item, index) => (
                  <tr key={`${item.description}-${index}`}>
                    <td className="py-3.5 pl-4 pr-3 text-zinc-900 leading-relaxed">{item.description}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-zinc-500">{item.quantity}</td>
                    <td className="py-3.5 pl-3 pr-4 text-right font-semibold tabular-nums text-zinc-950 whitespace-nowrap">
                      {money(item.lineTotal, invoice.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="flex justify-end px-8 py-5">
            <div className="w-full max-w-xs">
              <div
                className="flex items-center justify-between rounded-lg px-4 py-3 text-white print:rounded-none print:border-t-2 print:border-zinc-900 print:bg-transparent print:px-0 print:pt-3 print:text-zinc-900"
                style={{ background: 'linear-gradient(90deg, #1e3a8a, #1a56db)' }}
              >
                <span className="text-xs font-bold uppercase tracking-wider">Amount received</span>
                <span className="text-xl font-black tabular-nums">{money(invoice.amount, invoice.currency)}</span>
              </div>
            </div>
          </div>

          {/* Payment confirmation */}
          <section className="mx-8 mb-5 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white text-sm font-black">✓</div>
            <div>
              <p className="text-sm font-bold text-emerald-900">Payment received</p>
              <p className="mt-0.5 text-xs text-emerald-700">
                Paid {invoice.paidAt || '—'}
                {invoice.method ? ` · ${invoice.method}` : ''}
                {invoice.reference ? ` · Ref: ${invoice.reference}` : ''}
              </p>
              {invoice.coversSubscription && invoice.periodStart && invoice.periodEnd ? (
                <p className="mt-0.5 text-xs text-emerald-700">
                  Covers service period {invoice.periodStart} → {invoice.periodEnd}
                </p>
              ) : null}
            </div>
          </section>

          {/* Company sign-off */}
          <div className="mx-8 mb-6 border-t border-zinc-100 pt-4 text-xs text-zinc-500">
            <p>
              Issued by{' '}
              <span className="font-semibold text-zinc-700">
                {details?.companyName || BRAND.name}
              </span>
              {details?.address ? ` · ${details.address}` : ''}
              {details?.email ? ` · ${details.email}` : ''}
            </p>
          </div>

          <ReceiptFooter />
        </ReceiptDoc>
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
  const receiptNumber = payment ? `RCP-${String(payment.id).padStart(4, '0')}` : '—'

  return (
    <PageLayout
      back
      backTo="/platform/billing"
      backLabel="Billing"
      title={payment ? `Receipt ${receiptNumber}` : 'Receipt'}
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
        <ReceiptDoc>
          <ReceiptHeader
            receiptNumber={receiptNumber}
            label="Subscription Receipt"
            detail={payment.invoiceNumber ? `For invoice ${payment.invoiceNumber}` : undefined}
          />

          {/* Bill to */}
          <section className="border-b border-zinc-100 px-8 py-5">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Received from</p>
            <p className="mt-2 text-base font-bold text-zinc-950">
              {factory?.legalName || factory?.name || payment.factoryName}
            </p>
            {factory?.name && factory.legalName && factory.legalName !== factory.name ? (
              <p className="text-sm text-zinc-500">{factory.name}</p>
            ) : null}
            {place ? <p className="text-sm text-zinc-500">{place}</p> : null}
          </section>

          {/* Payment details */}
          <div className="px-8 pt-5 pb-2">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-y border-zinc-200 bg-zinc-50">
                  <th className="py-3 pl-4 pr-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Description</th>
                  <th className="py-3 pl-3 pr-4 text-right text-[10px] font-bold uppercase tracking-wider text-zinc-500 w-36">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-zinc-100">
                  <td className="py-4 pl-4 pr-3 text-zinc-900">
                    <p>Factory Manager subscription payment</p>
                    {payment.periodStart && payment.periodEnd ? (
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Covers {payment.periodStart} → {payment.periodEnd}
                      </p>
                    ) : null}
                  </td>
                  <td className="py-4 pl-3 pr-4 text-right font-semibold tabular-nums text-zinc-950 whitespace-nowrap">
                    {money(payment.amount, payment.currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="flex justify-end px-8 py-5">
            <div className="w-full max-w-xs">
              <div
                className="flex items-center justify-between rounded-lg px-4 py-3 text-white print:rounded-none print:border-t-2 print:border-zinc-900 print:bg-transparent print:px-0 print:pt-3 print:text-zinc-900"
                style={{ background: 'linear-gradient(90deg, #1e3a8a, #1a56db)' }}
              >
                <span className="text-xs font-bold uppercase tracking-wider">Amount received</span>
                <span className="text-xl font-black tabular-nums">{money(payment.amount, payment.currency)}</span>
              </div>
            </div>
          </div>

          {/* Payment confirmation */}
          <section className="mx-8 mb-5 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white text-sm font-black">✓</div>
            <div>
              <p className="text-sm font-bold text-emerald-900">Payment received</p>
              <p className="mt-0.5 text-xs text-emerald-700">
                Paid {payment.paidAt || '—'}
                {payment.method ? ` · ${payment.method}` : ''}
                {payment.reference ? ` · Ref: ${payment.reference}` : ''}
              </p>
            </div>
          </section>

          <ReceiptFooter />
        </ReceiptDoc>
      )}
    </PageLayout>
  )
}
