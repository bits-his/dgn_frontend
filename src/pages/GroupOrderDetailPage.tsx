import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/lib/format'
import { formatDateTime } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { sortColorHex } from '@/lib/sortColors'
import { cn } from '@/lib/utils'

type OrderDetailResponse =
  | {
      kind: 'order'
      order: {
        id: number
        orderNumber: string
        orderType: string
        status: string
        fromName: string
        toName: string
        colorCode?: string | null
        description?: string | null
        items: Array<{
          colorCode?: string
          colorName?: string
          description?: string
          dispatchedKg?: number
          qtyKg?: number
          kg?: number
          qty?: number
          unitPrice?: number
          lineTotal?: number
          amount?: number
        }>
        dispatchedKg: number
        receivedKg?: number | null
        varianceKg?: number | null
        unitPrice: number
        totalAmount: number
        paidAmount: number
        balanceDue: number
        paymentStatus: string
        dispatchedAt?: string | null
        confirmedAt?: string | null
        createdAt: string
        notes?: string | null
      }
      payments: Array<{
        id: number
        amount: number
        paymentMethod?: string | null
        reference?: string | null
        paidAt?: string | null
        notes?: string | null
      }>
    }
  | {
      kind: 'tolling'
      job: {
        id: number
        jobNumber: string
        status: string
        clientType: string
        clientName: string
        clientPhone?: string | null
        processorName: string
        materialLabel?: string | null
        colorCode?: string | null
        colorLines: Array<{ colorCode?: string; colorName?: string; kg?: number; sentKg?: number; outputKg?: number }>
        inputSentKg: number
        inputReceivedKg?: number | null
        outputPelletKg?: number | null
        wasteKg?: number | null
        wasteDisposition?: string | null
        machineName?: string | null
        operatorName?: string | null
        teamName?: string | null
        handoverTo?: string | null
        feeBasis: string
        feeRatePerKg: number
        extraFlatFee: number
        totalFee: number
        paidAmount: number
        paymentStatus: string
        sentAt?: string | null
        receivedAt?: string | null
        completedAt?: string | null
        returnConfirmedAt?: string | null
        createdAt: string
        notes?: string | null
      }
      payments: Array<{
        id: number
        amount: number
        paymentMethod?: string | null
        reference?: string | null
        paidAt?: string | null
        notes?: string | null
      }>
    }

function statusPill(status: string) {
  const s = String(status || '').toUpperCase()
  if (s === 'COMPLETED' || s === 'CONFIRMED' || s === 'RECEIVED' || s === 'HANDED_OVER' || s === 'PAID') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
  }
  if (s === 'CANCELLED' || s === 'REJECTED' || s === 'UNPAID') {
    return 'bg-red-50 text-red-700 border-red-200/80'
  }
  return 'bg-amber-50 text-amber-800 border-amber-200/80'
}

export function GroupOrderDetailPage() {
  const { kind, id } = useParams()

  const q = useQuery({
    queryKey: ['group-order-detail', kind, id],
    enabled: Boolean(kind && id),
    queryFn: async () => {
      const { data } = await api.get(`/group/orders/${kind}/${id}`)
      return data.data as OrderDetailResponse
    },
  })

  const d = q.data
  const title =
    d?.kind === 'tolling'
      ? d.job.jobNumber
      : d?.kind === 'order'
        ? d.order.orderNumber
        : 'Order detail'

  return (
    <PageLayout
      back
      backTo="/group/orders"
      backLabel="Factory orders"
      title={title}
      description={
        d?.kind === 'tolling'
          ? `${d.job.clientName} → ${d.job.processorName}`
          : d?.kind === 'order'
            ? `${d.order.fromName} → ${d.order.toName}`
            : undefined
      }
      actions={
        d ? (
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-3 text-xs font-semibold gap-1.5"
            asChild
          >
            <Link to={`/group/orders/${kind}/${id}/invoice`}>
              <Printer className="size-3.5" />
              Invoice / Print
            </Link>
          </Button>
        ) : null
      }
    >
      {q.isLoading ? (
        <p className="py-8 text-center text-xs text-slate-500">Loading…</p>
      ) : q.isError || !d ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          Could not load order details.
        </p>
      ) : d.kind === 'order' ? (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {d.order.orderType.replace(/_/g, ' ')}
                </span>
                <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', statusPill(d.order.status))}>
                  {d.order.status}
                </span>
                <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', statusPill(d.order.paymentStatus))}>
                  {d.order.paymentStatus}
                </span>
              </div>
              <span className="text-xs text-slate-500">{formatDateTime(d.order.createdAt)}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <p className="text-[11px] text-slate-500">Dispatched</p>
                <p className="text-sm font-bold tabular-nums">{d.order.dispatchedKg.toLocaleString()} kg</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Received</p>
                <p className="text-sm font-bold tabular-nums">
                  {d.order.receivedKg != null ? `${d.order.receivedKg.toLocaleString()} kg` : 'Pending'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Unit price</p>
                <p className="text-sm font-bold tabular-nums">{formatMoney(d.order.unitPrice, 'NGN')}/kg</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Total amount</p>
                <p className="text-sm font-bold tabular-nums">{formatMoney(d.order.totalAmount, 'NGN')}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Paid</p>
                <p className="text-sm font-bold tabular-nums text-emerald-700">{formatMoney(d.order.paidAmount, 'NGN')}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Balance due</p>
                <p className="text-sm font-bold tabular-nums text-amber-700">{formatMoney(d.order.balanceDue, 'NGN')}</p>
              </div>
            </div>

            {(d.order.description || d.order.notes || d.order.dispatchedAt || d.order.confirmedAt) ? (
              <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-600 space-y-1">
                {d.order.description ? <p>{d.order.description}</p> : null}
                {d.order.dispatchedAt ? <p>Dispatched: {formatDateTime(d.order.dispatchedAt)}</p> : null}
                {d.order.confirmedAt ? <p>Confirmed: {formatDateTime(d.order.confirmedAt)}</p> : null}
                {d.order.notes ? <p className="text-slate-500">{d.order.notes}</p> : null}
              </div>
            ) : null}
          </section>

          {d.order.items.length > 0 ? (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-4 py-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Items ({d.order.items.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Color / Material</th>
                      <th className="px-3 py-2 text-right">Kg</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="px-4 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.order.items.map((item, idx) => {
                      const kg = Number(item.kg ?? item.dispatchedKg ?? item.qtyKg ?? item.qty ?? 0)
                      const amt = item.amount ?? item.lineTotal
                      return (
                        <tr key={idx}>
                          <td className="px-4 py-2 font-medium text-slate-900">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="size-2.5 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: sortColorHex(item.colorCode || item.colorName) }}
                              />
                              {item.colorCode || item.colorName || item.description || 'Material'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {kg.toLocaleString()} kg
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {item.unitPrice != null ? formatMoney(item.unitPrice, 'NGN') : '—'}
                          </td>
                          <td className="px-4 py-2 text-right font-semibold tabular-nums">
                            {amt != null ? formatMoney(amt, 'NGN') : '—'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {d.payments.length > 0 ? (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-4 py-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Payments ({d.payments.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {d.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-slate-900">
                        {p.paymentMethod || 'Transfer'} {p.reference ? `· ${p.reference}` : ''}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {p.paidAt || '—'} {p.notes ? `· ${p.notes}` : ''}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-emerald-700">
                      {formatMoney(p.amount, 'NGN')}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {d.job.clientType}
                </span>
                <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', statusPill(d.job.status))}>
                  {d.job.status}
                </span>
                <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', statusPill(d.job.paymentStatus))}>
                  {d.job.paymentStatus}
                </span>
              </div>
              <span className="text-xs text-slate-500">{formatDateTime(d.job.createdAt)}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <p className="text-[11px] text-slate-500">Input sent</p>
                <p className="text-sm font-bold tabular-nums">{d.job.inputSentKg.toLocaleString()} kg</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Input received</p>
                <p className="text-sm font-bold tabular-nums">
                  {d.job.inputReceivedKg != null ? `${d.job.inputReceivedKg.toLocaleString()} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Output pellets</p>
                <p className="text-sm font-bold tabular-nums text-emerald-700">
                  {d.job.outputPelletKg != null ? `${d.job.outputPelletKg.toLocaleString()} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Waste</p>
                <p className="text-sm font-bold tabular-nums">
                  {d.job.wasteKg != null ? `${d.job.wasteKg.toLocaleString()} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Total fee</p>
                <p className="text-sm font-bold tabular-nums">{formatMoney(d.job.totalFee, 'NGN')}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Paid</p>
                <p className="text-sm font-bold tabular-nums text-emerald-700">{formatMoney(d.job.paidAmount, 'NGN')}</p>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-600 space-y-1">
              {d.job.materialLabel ? <p>Material: {d.job.materialLabel}</p> : null}
              {(d.job.machineName || d.job.operatorName || d.job.teamName) ? (
                <p>
                  {d.job.machineName ? `Machine: ${d.job.machineName}` : ''}
                  {d.job.operatorName ? ` · Operator: ${d.job.operatorName}` : ''}
                  {d.job.teamName ? ` · Team: ${d.job.teamName}` : ''}
                </p>
              ) : null}
              {d.job.handoverTo ? <p>Handed over to: {d.job.handoverTo}</p> : null}
              {d.job.notes ? <p className="text-slate-500">{d.job.notes}</p> : null}
            </div>
          </section>

          {d.job.colorLines.length > 0 ? (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-4 py-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Color Breakdown ({d.job.colorLines.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Color</th>
                      <th className="px-3 py-2 text-right">Sent</th>
                      <th className="px-4 py-2 text-right">Output</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.job.colorLines.map((cl, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2 font-medium text-slate-900">{cl.colorName || cl.colorCode || 'Color'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(cl.sentKg ?? cl.kg ?? 0).toLocaleString()} kg</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">{cl.outputKg != null ? `${Number(cl.outputKg).toLocaleString()} kg` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      )}
    </PageLayout>
  )
}
