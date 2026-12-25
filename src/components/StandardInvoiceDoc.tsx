import { money, type InvoiceRow } from '@/pages/platform/types'

type Props = {
  invoice: InvoiceRow
  mode?: 'print' | 'preview'
}

export function StandardInvoiceDoc({ invoice, mode = 'print' }: Props) {
  const factory = invoice.factory
  const place = [factory?.address, factory?.city, factory?.country].filter(Boolean).join(', ')
  const details = invoice.paymentDetails
  const isPaid = invoice.status === 'PAID'
  const isService = !invoice.coversSubscription
  const hasBank = Boolean(details?.bankName || details?.accountNumber || details?.accountName)

  const companyName = details?.companyName?.trim() || 'Factory Manager'
  const tagline = details?.tagline?.trim() || 'Factory Operations & Management Platform'
  const senderContact = [details?.address, details?.phone, details?.email].filter(Boolean)

  return (
    <article
      className={`dgn-doc mx-auto w-full bg-white text-zinc-900 ${
        mode === 'print'
          ? 'max-w-[210mm] rounded-xl border border-zinc-200 p-6 sm:p-10 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none'
          : 'rounded-xl border border-zinc-200 p-5 sm:p-7'
      }`}
    >
      {/* Top brand + invoice meta header */}
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-zinc-900 pb-6">
        <div className="flex items-start gap-3.5 min-w-0">
          <img
            src="/factory-manager-icon.png"
            alt={companyName}
            className="size-12 shrink-0 rounded-xl border border-zinc-200 object-contain bg-white p-1"
          />
          <div className="min-w-0">
            <p className="text-xl font-bold tracking-tight text-zinc-950">{companyName}</p>
            <p className="text-xs font-medium text-zinc-500">{tagline}</p>
            {senderContact.length > 0 && (
              <div className="mt-1.5 space-y-0.5 text-xs text-zinc-600">
                {senderContact.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
            {isService ? 'Service Invoice' : 'Subscription Invoice'}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-zinc-950">
            {invoice.invoiceNumber}
          </p>
          <div className="mt-2 flex sm:justify-end">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                isPaid
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {isPaid ? 'Paid' : 'Unpaid'}
            </span>
          </div>
        </div>
      </header>

      {/* Bill to + Dates */}
      <section className="mt-6 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">Bill to</p>
          <p className="mt-1.5 text-base font-bold text-zinc-950">
            {factory?.legalName || factory?.name || 'Factory'}
          </p>
          {factory?.name && factory.legalName && factory.legalName !== factory.name ? (
            <p className="text-sm text-zinc-700">{factory.name}</p>
          ) : null}
          {place ? <p className="mt-0.5 text-sm text-zinc-600">{place}</p> : null}
          {factory?.phone ? <p className="text-sm text-zinc-600">{factory.phone}</p> : null}
          {factory?.email ? <p className="text-sm text-zinc-600">{factory.email}</p> : null}
        </div>

        <div className="sm:text-right space-y-1.5 text-sm">
          <div className="flex justify-between sm:justify-end sm:gap-6">
            <span className="text-zinc-500">Issued date</span>
            <span className="font-semibold tabular-nums text-zinc-900">{invoice.issuedAt}</span>
          </div>
          {invoice.dueAt ? (
            <div className="flex justify-between sm:justify-end sm:gap-6">
              <span className="text-zinc-500">Due date</span>
              <span className="font-semibold tabular-nums text-zinc-900">{invoice.dueAt}</span>
            </div>
          ) : null}
          {invoice.coversSubscription && invoice.periodStart && invoice.periodEnd ? (
            <div className="flex justify-between sm:justify-end sm:gap-6">
              <span className="text-zinc-500">Billing period</span>
              <span className="font-semibold tabular-nums text-zinc-900">
                {invoice.periodStart} to {invoice.periodEnd}
              </span>
            </div>
          ) : null}
          {isPaid && invoice.paidAt ? (
            <div className="flex justify-between sm:justify-end sm:gap-6">
              <span className="text-emerald-700">Paid on</span>
              <span className="font-semibold tabular-nums text-emerald-800">{invoice.paidAt}</span>
            </div>
          ) : null}
        </div>
      </section>

      {/* Items table: Service invoices hide Qty column */}
      <div className="mt-7 overflow-hidden rounded-lg border border-zinc-200">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3">Description</th>
              {!isService && (
                <>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-right">Rate</th>
                </>
              )}
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {invoice.items.map((item, index) => (
              <tr key={`${item.description}-${index}`}>
                <td className="px-4 py-3.5 text-zinc-900 leading-relaxed whitespace-pre-line">
                  {item.description}
                </td>
                {!isService && (
                  <>
                    <td className="px-3 py-3.5 text-right tabular-nums text-zinc-700">
                      {item.quantity}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right tabular-nums text-zinc-700">
                      {money(item.unitAmount, invoice.currency)}
                    </td>
                  </>
                )}
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-zinc-950">
                  {money(item.lineTotal, invoice.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Total summary */}
      <div className="mt-5 flex justify-end">
        <div className="w-full max-w-xs space-y-2">
          <div className="flex items-center justify-between text-sm text-zinc-600">
            <span>Subtotal</span>
            <span className="font-medium tabular-nums">
              {money(invoice.amount, invoice.currency)}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-zinc-950 px-4 py-2.5 text-white">
            <span className="text-xs font-bold uppercase tracking-wider">
              {isPaid ? 'Total paid' : 'Total due'}
            </span>
            <span className="text-lg font-bold tabular-nums">
              {money(invoice.amount, invoice.currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Bank transfer / Payment details */}
      {!isPaid && (
        <section className="mt-7 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
            Payment details — Bank transfer
          </p>
          {hasBank ? (
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-[11px] text-zinc-500">Bank name</p>
                <p className="font-semibold text-zinc-950">{details?.bankName || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Account name</p>
                <p className="font-semibold text-zinc-950">{details?.accountName || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Account number</p>
                <p className="font-mono text-base font-bold tracking-wide text-zinc-950">
                  {details?.accountNumber || '—'}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-zinc-500">
              Bank account details have not been added yet. Set them in Platform → Billing → Payment details.
            </p>
          )}
          {details?.paymentNote ? (
            <p className="mt-2.5 text-xs text-zinc-600">{details.paymentNote}</p>
          ) : null}
        </section>
      )}

      {isPaid && (
        <section className="mt-7 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
          <p className="font-semibold">Payment received</p>
          <p className="mt-0.5 text-xs text-emerald-800">
            Paid on {invoice.paidAt || '—'}
            {invoice.method ? ` · ${invoice.method}` : ''}
            {invoice.reference ? ` · Ref: ${invoice.reference}` : ''}
          </p>
        </section>
      )}

      {/* Notes */}
      {invoice.notes ? (
        <section className="mt-6 border-t border-zinc-200 pt-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">Notes</p>
          <p className="mt-1 text-sm leading-relaxed text-zinc-600 whitespace-pre-line">
            {invoice.notes}
          </p>
        </section>
      ) : null}

      <footer className="mt-8 border-t border-zinc-200 pt-4 text-center text-[11px] text-zinc-400">
        Thank you for choosing {companyName}.
      </footer>
    </article>
  )
}
