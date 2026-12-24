import type { FactoryRow } from './types'

export function StatusPill({
  active,
  inactiveLabel = 'Suspended',
}: {
  active: boolean
  inactiveLabel?: string
}) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${active ? 'bg-teal-100 text-teal-900' : 'bg-rose-100 text-rose-800'}`}>
      {active ? 'Active' : inactiveLabel}
    </span>
  )
}

export function BillingPill({ factory }: { factory: Pick<FactoryRow, 'billing'> }) {
  const label = factory.billing?.label || 'Unpaid'
  const tone =
    label === 'Complimentary'
      ? 'bg-sky-100 text-sky-900'
      : factory.billing?.paid
        ? 'bg-teal-100 text-teal-900'
        : label === 'Overdue'
          ? 'bg-rose-100 text-rose-800'
          : 'bg-amber-100 text-amber-900'
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{label}</span>
}

export function InvoiceKindPill({ coversSubscription }: { coversSubscription: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${coversSubscription ? 'bg-sky-100 text-sky-900' : 'bg-slate-100 text-slate-800'}`}>
      {coversSubscription ? 'Subscription' : 'Service'}
    </span>
  )
}

export function InvoicePill({ status }: { status: string }) {
  const paid = status === 'PAID'
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${paid ? 'bg-teal-100 text-teal-900' : 'bg-amber-100 text-amber-900'}`}>
      {paid ? 'Paid' : 'Unpaid'}
    </span>
  )
}
