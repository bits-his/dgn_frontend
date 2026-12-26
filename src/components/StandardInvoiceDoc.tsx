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

  const companyName = details?.companyName?.trim() || 'Factory Manager'
  const tagline = details?.tagline?.trim() || 'Factory Intelligence & Control System'
  const address = details?.address?.trim() || ''
  const email = details?.email?.trim() || ''
  const phone = details?.phone?.trim() || ''
  const bankName = details?.bankName || 'GT Bank'
  const accountName = details?.accountName || 'Brainstorm IT Solutions Ltd'
  const accountNumber = details?.accountNumber || '0020898936'
  const paymentNote = details?.paymentNote || 'Please use the invoice number as your transfer reference.'

  return (
    <article
      className={`dgn-doc mx-auto w-full bg-white font-sans text-zinc-900 ${
        mode === 'print'
          ? 'max-w-[210mm] print:max-w-none print:border-0 print:shadow-none'
          : 'overflow-hidden rounded-lg border border-zinc-200 shadow-sm print:rounded-none print:border-0 print:shadow-none'
      }`}
    >
      {/* ── Header ──────────────────────────────────────────────────── */}
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-4 border-zinc-900 px-8 py-7 print:px-8 print:py-7">
        {/* Logo + company */}
        <div className="flex items-center gap-4 min-w-0">
          <img
            src="/factory-manager-icon.png"
            alt={companyName}
            className="size-14 shrink-0 rounded-xl object-contain"
          />
          <div>
            <p className="text-2xl font-black tracking-tight text-zinc-950 leading-tight">{companyName}</p>
            <p className="mt-0.5 text-xs font-medium text-zinc-500">{tagline}</p>
            <div className="mt-1.5 space-y-0.5 text-[11px] text-zinc-500">
              {address && <p>{address}</p>}
              {phone && <p>{phone}</p>}
              {email && <p>{email}</p>}
            </div>
          </div>
        </div>

        {/* Invoice meta */}
        <div className="shrink-0 text-right">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">
            {isService ? 'Service Invoice' : 'Subscription Invoice'}
          </p>
          <p className="mt-1.5 font-mono text-3xl font-black tracking-tight text-zinc-950">
            {invoice.invoiceNumber}
          </p>
          <span
            className={`mt-2 inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
              isPaid
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {isPaid ? '✓ Paid' : 'Unpaid'}
          </span>
        </div>
      </header>

      {/* ── Bill to + Dates ──────────────────────────────────────────── */}
      <section className="grid gap-6 border-b border-zinc-100 px-8 py-6 sm:grid-cols-2">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Bill to</p>
          <p className="mt-2 text-base font-bold text-zinc-950">
            {factory?.legalName || factory?.name || 'Factory'}
          </p>
          {factory?.name && factory.legalName && factory.legalName !== factory.name ? (
            <p className="text-sm text-zinc-500">{factory.name}</p>
          ) : null}
          {place ? <p className="mt-0.5 text-sm text-zinc-500">{place}</p> : null}
          {factory?.phone ? <p className="text-sm text-zinc-500">{factory.phone}</p> : null}
          {factory?.email ? <p className="text-sm text-zinc-500">{factory.email}</p> : null}
        </div>

        <div className="space-y-2 text-sm sm:text-right">
          <div className="flex justify-between gap-4 sm:justify-end">
            <span className="text-zinc-400">Issue date</span>
            <span className="font-semibold tabular-nums text-zinc-900">{invoice.issuedAt}</span>
          </div>
          {invoice.dueAt ? (
            <div className="flex justify-between gap-4 sm:justify-end">
              <span className="text-zinc-400">Due date</span>
              <span className="font-semibold tabular-nums text-zinc-900">{invoice.dueAt}</span>
            </div>
          ) : null}
          {invoice.coversSubscription && invoice.periodStart && invoice.periodEnd ? (
            <div className="flex justify-between gap-4 sm:justify-end">
              <span className="text-zinc-400">Service period</span>
              <span className="font-semibold tabular-nums text-zinc-900">
                {invoice.periodStart} → {invoice.periodEnd}
              </span>
            </div>
          ) : null}
          {isPaid && invoice.paidAt ? (
            <div className="flex justify-between gap-4 sm:justify-end">
              <span className="text-emerald-600">Date paid</span>
              <span className="font-semibold tabular-nums text-emerald-700">{invoice.paidAt}</span>
            </div>
          ) : null}
        </div>
      </section>

      {/* ── Line items table ─────────────────────────────────────────── */}
      <div className="px-8 pt-6">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-y border-zinc-200 bg-zinc-50">
              <th className="py-2.5 pl-4 pr-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Description
              </th>
              <th className="px-3 py-2.5 text-right text-[10px] font-bold uppercase tracking-wider text-zinc-500 w-16">
                Qty
              </th>
              <th className="px-3 py-2.5 text-right text-[10px] font-bold uppercase tracking-wider text-zinc-500 w-36">
                Unit price
              </th>
              <th className="py-2.5 pl-3 pr-4 text-right text-[10px] font-bold uppercase tracking-wider text-zinc-500 w-36">
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {invoice.items.map((item, index) => (
              <tr key={`${item.description}-${index}`}>
                <td className="py-4 pl-4 pr-3 leading-relaxed text-zinc-900 whitespace-pre-line">
                  {item.description}
                </td>
                <td className="px-3 py-4 text-right tabular-nums text-zinc-500">
                  {item.quantity}
                </td>
                <td className="px-3 py-4 text-right tabular-nums text-zinc-500 whitespace-nowrap">
                  {money(item.unitAmount, invoice.currency)}
                </td>
                <td className="py-4 pl-3 pr-4 text-right font-semibold tabular-nums text-zinc-950 whitespace-nowrap">
                  {money(item.lineTotal, invoice.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Total ────────────────────────────────────────────────────── */}
      <div className="mt-4 flex justify-end px-8 pb-7">
        <div className="w-full max-w-xs space-y-2">
          <div className="flex items-center justify-between text-sm text-zinc-500">
            <span>Subtotal</span>
            <span className="tabular-nums">{money(invoice.amount, invoice.currency)}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-zinc-950 px-4 py-3 text-white print:rounded-none print:border-t-2 print:border-zinc-900 print:bg-transparent print:px-0 print:pt-3 print:text-zinc-900">
            <span className="text-xs font-bold uppercase tracking-wider">
              {isPaid ? 'Total paid' : 'Total due'}
            </span>
            <span className="text-xl font-black tabular-nums">
              {money(invoice.amount, invoice.currency)}
            </span>
          </div>
        </div>
      </div>

      {/* ── Payment instructions (unpaid only) ───────────────────────── */}
      {!isPaid && (
        <section className="mx-8 mb-6 rounded-lg border border-zinc-200 bg-zinc-50 p-5">
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 mb-3">
            Payment instructions — Bank transfer
          </p>
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Bank</p>
              <p className="mt-0.5 font-semibold text-zinc-950">{bankName}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Account name</p>
              <p className="mt-0.5 font-semibold text-zinc-950">{accountName}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Account number</p>
              <p className="mt-0.5 font-mono text-lg font-black tracking-widest text-zinc-950">
                {accountNumber}
              </p>
            </div>
          </div>
          <p className="mt-3 border-t border-zinc-200 pt-3 text-xs text-zinc-500">{paymentNote}</p>
        </section>
      )}

      {/* ── Paid stamp ───────────────────────────────────────────────── */}
      {isPaid && (
        <section className="mx-8 mb-6 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white font-black text-sm">
            ✓
          </div>
          <div>
            <p className="text-sm font-bold text-emerald-900">Payment received</p>
            <p className="mt-0.5 text-xs text-emerald-700">
              Paid {invoice.paidAt || '—'}
              {invoice.method ? ` · ${invoice.method}` : ''}
              {invoice.reference ? ` · Ref: ${invoice.reference}` : ''}
            </p>
          </div>
        </section>
      )}

      {/* ── Notes ────────────────────────────────────────────────────── */}
      {invoice.notes ? (
        <section className="mx-8 mb-6 border-t border-zinc-100 pt-5">
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">Notes</p>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 whitespace-pre-line">
            {invoice.notes}
          </p>
        </section>
      ) : null}

      {/* ── Footer ───────────────────────────────────────────────────── */}
      <footer className="flex items-center justify-between border-t-4 border-zinc-900 px-8 py-4 text-[11px] text-zinc-500">
        <div className="flex items-center gap-2">
          <img src="/factory-manager-icon.png" alt="" className="size-5 object-contain opacity-60" />
          <span className="font-semibold text-zinc-700">{companyName}</span>
        </div>
        <span>Thank you for your business.</span>
      </footer>
    </article>
  )
}
