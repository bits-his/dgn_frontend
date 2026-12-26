import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, CheckCircle2, Clock, Eye } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAuthStore } from '@/stores/auth-store'

type OrgRef = { id: number; name: string; slug: string; factoryType: string }

type OrderLineItem = {
  colorCode?: string | null
  dispatchedKg: number | string
  unitPrice: number | string
  lineTotal: number | string
  sourceBatchNumber?: string | null
}

type InterCompanyOrder = {
  id: number
  orderNumber: string
  orderType: string
  status: string
  sellerOrgId: number
  buyerOrgId: number
  sellerOrg?: OrgRef
  buyerOrg?: OrgRef
  colorCode?: string | null
  description?: string | null
  items?: OrderLineItem[]
  dispatchedKg: number | string
  receivedKg?: number | string | null
  unitPrice: number | string
  totalAmount: number | string
  paidAmount: number | string
  paymentStatus: string
  dispatchedAt?: string | null
  confirmedAt?: string | null
  notes?: string | null
}

function money(val: number | string) {
  return `₦${Number(val || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function formatDateTime(raw?: string | null) {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const ORDER_TYPE_LABEL: Record<string, string> = {
  PELLET_SALE: 'Pellets sale',
  DAMAGED_RETURN: 'Damaged return',
  RAW_SALE: 'Raw / washed sale',
}

function paymentBadge(status: string) {
  if (status === 'PAID') return { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
  if (status === 'PARTIAL') return { label: 'Partial', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
  return { label: 'Credit', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
}

function orderLinesOf(o: InterCompanyOrder): OrderLineItem[] {
  if (Array.isArray(o.items) && o.items.length > 0) return o.items
  return [
    {
      colorCode: o.colorCode || 'Mixed',
      dispatchedKg: o.dispatchedKg,
      unitPrice: o.unitPrice,
      lineTotal: o.totalAmount,
    },
  ]
}

export function InterCompanyPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const activeOrgId = user?.organization?.id
  const [error, setError] = useState('')
  const [viewing, setViewing] = useState<InterCompanyOrder | null>(null)
  const [acceptingId, setAcceptingId] = useState<number | null>(null)

  const orders = useQuery({
    queryKey: ['ic-orders'],
    queryFn: async () => {
      const { data } = await api.get('/inter-company/orders')
      return (data.data || []) as InterCompanyOrder[]
    },
  })

  const acceptOrder = useMutation({
    mutationFn: async (order: InterCompanyOrder) => {
      setAcceptingId(order.id)
      const { data } = await api.post(`/inter-company/orders/${order.id}/confirm`, {
        receivedKg: Number(order.dispatchedKg),
      })
      return { order, data }
    },
    onSuccess: async ({ order }) => {
      setError('')
      setAcceptingId(null)
      setViewing(null)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['ic-orders'] }),
        qc.invalidateQueries({ queryKey: ['ic-ledger'] }),
        qc.invalidateQueries({ queryKey: ['production-store'] }),
        qc.invalidateQueries({ queryKey: ['recycle-store'] }),
        qc.invalidateQueries({ queryKey: ['batches'] }),
      ])
      if (order.orderType === 'DAMAGED_RETURN') {
        navigate('/recycle-store')
      } else {
        navigate('/production/store')
      }
    },
    onError: (err: unknown) => {
      setAcceptingId(null)
      setError(
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
          'Could not accept order.',
      )
    },
  })

  const list = orders.data || []
  const canAcceptOrder = (o: InterCompanyOrder) =>
    o.status === 'PENDING_RECEIPT' &&
    (o.buyerOrgId === activeOrgId || Boolean(user?.isPlatformAdmin))

  return (
    <PageLayout
      title="Factory orders"
      description="Orders sent from Pellet / raw sales or Damaged. View items and accept incoming deliveries into your store."
    >
      <div className="space-y-3">
        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}

        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-3.5 py-2.5">Order</th>
                <th className="px-3.5 py-2.5">Type</th>
                <th className="px-3.5 py-2.5">From → To</th>
                <th className="px-3.5 py-2.5">Sent</th>
                <th className="px-3.5 py-2.5 text-right">Qty</th>
                <th className="px-3.5 py-2.5 text-right">Total</th>
                <th className="px-3.5 py-2.5">Payment</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {orders.isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-zinc-500">
                    Loading orders…
                  </td>
                </tr>
              ) : list.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-zinc-500">
                    <ArrowLeftRight className="mx-auto mb-1.5 size-6 text-zinc-300" />
                    No factory orders yet.
                  </td>
                </tr>
              ) : (
                list.map((o) => {
                  const pay = paymentBadge(o.paymentStatus)
                  const canAccept = canAcceptOrder(o)
                  const busy = acceptOrder.isPending && acceptingId === o.id
                  return (
                    <tr key={o.id} className="hover:bg-zinc-50/70">
                      <td className="px-3.5 py-2.5 font-mono font-bold text-zinc-900">
                        {o.orderNumber}
                      </td>
                      <td className="px-3.5 py-2.5 text-zinc-700">
                        {ORDER_TYPE_LABEL[o.orderType] || o.orderType}
                      </td>
                      <td className="px-3.5 py-2.5 text-zinc-600">
                        {o.sellerOrg?.name || `#${o.sellerOrgId}`} →{' '}
                        <strong className="text-zinc-900">
                          {o.buyerOrg?.name || `#${o.buyerOrgId}`}
                        </strong>
                      </td>
                      <td className="px-3.5 py-2.5 text-zinc-500 whitespace-nowrap">
                        {formatDateTime(o.dispatchedAt)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-800 whitespace-nowrap">
                        {Number(o.dispatchedKg).toLocaleString()} kg
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-zinc-900 whitespace-nowrap">
                        {money(o.totalAmount)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${pay.cls}`}>
                          {pay.label}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            o.status === 'CONFIRMED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {o.status === 'CONFIRMED' ? 'Accepted' : 'Pending'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1 px-2.5 text-[11px]"
                            onClick={() => setViewing(o)}
                          >
                            <Eye className="size-3" />
                            View
                          </Button>
                          {canAccept ? (
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 gap-1 bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              disabled={busy}
                              onClick={() => acceptOrder.mutate(o)}
                            >
                              <CheckCircle2 className="size-3" />
                              {busy ? 'Accepting…' : 'Accept'}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View order modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-lg">
          {viewing ? (() => {
            const lines = orderLinesOf(viewing)
            const total = Number(viewing.totalAmount || 0)
            const paid = Number(viewing.paidAmount || 0)
            const balance = Math.max(0, +(total - paid).toFixed(2))
            const pay = paymentBadge(viewing.paymentStatus)
            const canAccept = canAcceptOrder(viewing)
            const busy = acceptOrder.isPending && acceptingId === viewing.id
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 font-mono text-base">
                    {viewing.orderNumber}
                    <span className={`rounded-full border px-2 py-0.5 font-sans text-[10px] font-semibold ${pay.cls}`}>
                      {pay.label}
                    </span>
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {ORDER_TYPE_LABEL[viewing.orderType] || viewing.orderType} ·{' '}
                    {viewing.sellerOrg?.name || `#${viewing.sellerOrgId}`} →{' '}
                    {viewing.buyerOrg?.name || `#${viewing.buyerOrgId}`}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      Sent: <strong className="text-zinc-800">{formatDateTime(viewing.dispatchedAt)}</strong>
                    </span>
                    {viewing.confirmedAt ? (
                      <span className="text-emerald-700 font-medium">
                        Accepted: {formatDateTime(viewing.confirmedAt)}
                      </span>
                    ) : null}
                  </div>

                  <div className="overflow-hidden rounded-lg border border-zinc-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-100 bg-zinc-50 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                        <tr>
                          <th className="px-3 py-2">Colour</th>
                          <th className="px-3 py-2 text-right">Qty</th>
                          <th className="px-3 py-2 text-right">Price / kg</th>
                          <th className="px-3 py-2 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {lines.map((line, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-semibold text-zinc-900">
                              {line.colorCode || 'Mixed'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-700">
                              {Number(line.dispatchedKg).toLocaleString()} kg
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-600">
                              {money(line.unitPrice)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-zinc-900">
                              {money(line.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2.5 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Total ({Number(viewing.dispatchedKg).toLocaleString()} kg)</span>
                      <strong className="font-mono text-zinc-900">{money(total)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Paid</span>
                      <strong className="font-mono text-emerald-700">{money(paid)}</strong>
                    </div>
                    {balance > 0.01 ? (
                      <div className="flex justify-between border-t border-zinc-200 pt-1">
                        <span className="text-zinc-600 font-medium">Credit due</span>
                        <strong className="font-mono text-rose-700">{money(balance)}</strong>
                      </div>
                    ) : null}
                  </div>

                  {viewing.notes ? (
                    <p className="rounded-md bg-zinc-50 px-3 py-2 text-[11px] text-zinc-600">
                      {viewing.notes}
                    </p>
                  ) : null}

                  <div className="flex justify-end gap-2 pt-1">
                    <Button type="button" variant="outline" size="sm" onClick={() => setViewing(null)}>
                      Close
                    </Button>
                    {canAccept ? (
                      <Button
                        type="button"
                        size="sm"
                        className="gap-1.5 bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
                        disabled={busy}
                        onClick={() => acceptOrder.mutate(viewing)}
                      >
                        <CheckCircle2 className="size-3.5" />
                        {busy ? 'Accepting…' : 'Accept & receive'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </>
            )
          })() : null}
        </DialogContent>
      </Dialog>
    </PageLayout>
  )
}
