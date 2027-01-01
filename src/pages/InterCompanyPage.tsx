import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, CheckCircle2, Clock, Eye, Recycle } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuthStore } from '@/stores/auth-store'
import { sortColorHex } from '@/lib/sortColors'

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
  TOLLING_RETURN: 'Recycling return',
}

type RecycleStoreColor = {
  color: string
  qtyAvailable?: number | string | null
  qtyDried?: number | string | null
  qtyWashed?: number | string | null
  qtyCrushed?: number | string | null
}

type RecycleStoreBatch = {
  id: number
  batchNumber: string
  batchType: string
  qtyRemaining?: number | string
  availableKg?: number | string | null
  sortColor?: string | null
  colorItems?: RecycleStoreColor[]
  material?: { name?: string | null } | null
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
  const mergeByColor = Boolean(user?.organization?.mergeRecycleStoreByColor)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [viewing, setViewing] = useState<InterCompanyOrder | null>(null)
  const [acceptingId, setAcceptingId] = useState<number | null>(null)
  const [sendOpen, setSendOpen] = useState(false)
  const [sendMode, setSendMode] = useState<'order' | 'recycling'>('order')
  const [sendProcessorId, setSendProcessorId] = useState('')
  const [sendMaterialLabel, setSendMaterialLabel] = useState('Washed / sieved scrap')
  const [sendPriceMap, setSendPriceMap] = useState<Record<string, string>>({})
  const [sendPaidNow, setSendPaidNow] = useState('')
  const [sendNotes, setSendNotes] = useState('')
  const [sendQtyMap, setSendQtyMap] = useState<Record<string, string>>({})
  const [sendError, setSendError] = useState('')

  const sistersQuery = useQuery({
    queryKey: ['ic-sisters'],
    queryFn: async () => {
      const { data } = await api.get('/inter-company/sisters')
      return (data.data || []) as OrgRef[]
    },
    enabled: Boolean(activeOrgId),
  })

  const storeQuery = useQuery({
    queryKey: ['recycle-store'],
    queryFn: async () => {
      const { data } = await api.get('/recycle-store')
      return (data.data || []) as RecycleStoreBatch[]
    },
    enabled: sendOpen,
  })

  const sisterOptions = (sistersQuery.data || []).filter((s) => s.id !== activeOrgId)
  const rawStoreLots = (storeQuery.data || []).flatMap((b) => {
    const availBatch = Number(b.availableKg ?? b.qtyRemaining ?? 0)
    if (Array.isArray(b.colorItems) && b.colorItems.length > 0) {
      return b.colorItems
        .map((c) => {
          const avail =
            c.qtyAvailable !== undefined && c.qtyAvailable !== null
              ? Number(c.qtyAvailable) || 0
              : Number(c.qtyDried ?? c.qtyWashed ?? c.qtyCrushed ?? 0)
          return {
            key: `${b.id}:${c.color}`,
            batchId: b.id,
            batchNumber: b.batchNumber,
            color: String(c.color || 'MIXED').toUpperCase(),
            material: b.material?.name || b.batchType,
            availableKg: Math.max(0, avail),
            constituents: [] as Array<{ batchId: number; batchNumber: string; availableKg: number }>,
          }
        })
        .filter((l) => l.availableKg > 0.001)
    }
    if (availBatch <= 0.001) return []
    return [
      {
        key: `${b.id}:${b.sortColor || 'MIXED'}`,
        batchId: b.id,
        batchNumber: b.batchNumber,
        color: String(b.sortColor || 'MIXED').toUpperCase(),
        material: b.material?.name || b.batchType,
        availableKg: Math.max(0, availBatch),
        constituents: [] as Array<{ batchId: number; batchNumber: string; availableKg: number }>,
      },
    ]
  })

  const storeLots = (() => {
    if (!mergeByColor) return rawStoreLots
    const ordered = [...rawStoreLots].sort((a, b) => a.batchId - b.batchId)
    const byColor = new Map<string, (typeof rawStoreLots)[number]>()
    for (const lot of ordered) {
      const cKey = lot.color
      const existing = byColor.get(cKey)
      if (!existing) {
        byColor.set(cKey, {
          ...lot,
          key: `merged:${cKey}`,
          constituents: [{ batchId: lot.batchId, batchNumber: lot.batchNumber, availableKg: lot.availableKg }],
        })
      } else {
        existing.availableKg = +(existing.availableKg + lot.availableKg).toFixed(3)
        existing.constituents.push({ batchId: lot.batchId, batchNumber: lot.batchNumber, availableKg: lot.availableKg })
        existing.batchNumber = `${existing.constituents.length} lots (FIFO)`
      }
    }
    return Array.from(byColor.values())
  })()

  const sendTotalKg = storeLots.reduce((sum, lot) => {
    const n = Number(sendQtyMap[lot.key] || 0)
    return sum + (Number.isFinite(n) && n > 0 ? n : 0)
  }, 0)

  const sendOrderTotal = storeLots.reduce((sum, lot) => {
    const q = Number(sendQtyMap[lot.key] || 0)
    const p = Number(sendPriceMap[lot.key] || 0)
    return sum + (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p > 0 ? q * p : 0)
  }, 0)

  const sendForRecycling = useMutation({
    mutationFn: async () => {
      const items: Array<{ batchId: number; batchNumber: string; color: string; qtyKg: number; unitPrice: number }> = []
      for (const lot of storeLots) {
        const entered = Number(sendQtyMap[lot.key] || 0)
        const price = Number(sendPriceMap[lot.key] || 0)
        if (!(entered > 0)) continue
        if (lot.constituents && lot.constituents.length > 0) {
          let rem = entered
          for (const c of lot.constituents) {
            if (!(rem > 0.0005)) break
            const take = +Math.min(c.availableKg, rem).toFixed(3)
            if (!(take > 0.0005)) continue
            items.push({ batchId: c.batchId, batchNumber: c.batchNumber, color: lot.color, qtyKg: take, unitPrice: price })
            rem = +Math.max(0, rem - take).toFixed(3)
          }
        } else {
          items.push({ batchId: lot.batchId, batchNumber: lot.batchNumber, color: lot.color, qtyKg: entered, unitPrice: price })
        }
      }
      if (!sendProcessorId) throw new Error('Choose a sister factory.')
      if (!items.length) throw new Error('Enter weight (kg) for at least one lot.')

      if (sendMode === 'order') {
        const orderType = user?.organization?.factoryType === 'RECYCLING' ? 'PELLET_SALE' : 'RAW_SALE'
        const { data } = await api.post('/inter-company/orders', {
          buyerOrgId: Number(sendProcessorId),
          orderType,
          paidAmount: Math.max(0, Number(sendPaidNow || 0)),
          items: items.map((i) => ({
            sourceBatchId: i.batchId,
            sourceBatchNumber: i.batchNumber,
            colorCode: i.color,
            dispatchedKg: i.qtyKg,
            unitPrice: Math.max(0, i.unitPrice),
          })),
          notes: sendNotes.trim() || undefined,
        })
        return data
      }

      const { data } = await api.post('/tolling/jobs/send', {
        processorOrgId: Number(sendProcessorId),
        materialLabel: sendMaterialLabel.trim() || 'Washed / sieved scrap',
        notes: sendNotes.trim() || undefined,
        items,
      })
      return data
    },
    onSuccess: async () => {
      setSendOpen(false)
      setSendQtyMap({})
      setSendPriceMap({})
      setSendPaidNow('')
      setSendNotes('')
      setSendError('')
      setNotice(
        sendMode === 'order'
          ? 'Factory order sent directly into the sister factory’s Material Store.'
          : 'Material deducted from your store and sent to the recycling queue.',
      )
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['recycle-store'] }),
        qc.invalidateQueries({ queryKey: ['tolling-jobs'] }),
        qc.invalidateQueries({ queryKey: ['ic-orders'] }),
        qc.invalidateQueries({ queryKey: ['batches'] }),
      ])
    },
    onError: (err: unknown) => {
      setSendError(
        (err as { response?: { data?: { err?: string } }; message?: string })?.response?.data
          ?.err ||
          (err as Error)?.message ||
          'Could not send material for recycling.',
      )
    },
  })

  const orders = useQuery({
    queryKey: ['ic-orders'],
    queryFn: async () => {
      const { data } = await api.get('/inter-company/orders')
      return (data.data || []) as InterCompanyOrder[]
    },
  })

  const sentJobsQuery = useQuery({
    queryKey: ['tolling-jobs', 'sent'],
    queryFn: async () => {
      const { data } = await api.get('/tolling/jobs')
      return (data.data || []) as Array<{
        id: number
        jobNumber: string
        status: string
        clientType?: string
        ownerOrgId?: number | null
        processorOrgId?: number | null
        ownerOrg?: OrgRef
        processorOrg?: OrgRef
        materialLabel?: string | null
        inputSentKg: number | string
        outputPelletKg?: number | string | null
        totalFee?: number | string | null
        paidAmount?: number | string | null
        paymentStatus?: string | null
        sentAt?: string | null
        createdAt?: string | null
      }>
    },
    enabled: Boolean(activeOrgId),
  })

  const sentJobs = (sentJobsQuery.data || []).filter(
    (j) =>
      j.clientType === 'SISTER_FACTORY' &&
      (j.ownerOrgId === activeOrgId || j.processorOrgId === activeOrgId),
  )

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
      if (order.orderType === 'DAMAGED_RETURN' || order.orderType === 'TOLLING_RETURN') {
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
      description="Orders sent from Pellet / raw sales and inter-factory transfers delivered into Material Store."
      actions={
        sisterOptions.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setSendMode('order')
                setSendError('')
                setSendQtyMap({})
                setSendPriceMap({})
                setSendPaidNow('')
                if (!sendProcessorId && sisterOptions[0]) {
                  setSendProcessorId(String(sisterOptions[0].id))
                }
                setSendOpen(true)
              }}
            >
              <ArrowLeftRight className="size-3.5" />
              Send order
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setSendMode('recycling')
                setSendError('')
                setSendQtyMap({})
                if (!sendProcessorId && sisterOptions[0]) {
                  setSendProcessorId(String(sisterOptions[0].id))
                }
                setSendOpen(true)
              }}
            >
              <Recycle className="size-3.5" />
              Send for recycling
            </Button>
          </div>
        ) : null
      }
    >
      <div className="space-y-3">
        {notice ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {notice}
          </p>
        ) : null}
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
                <th className="px-3.5 py-2.5">Colours</th>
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
                  <td colSpan={10} className="px-4 py-8 text-center text-zinc-500">
                    Loading orders…
                  </td>
                </tr>
              ) : list.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-zinc-500">
                    <ArrowLeftRight className="mx-auto mb-1.5 size-6 text-zinc-300" />
                    No factory orders yet.
                  </td>
                </tr>
              ) : (
                list.map((o) => {
                  const pay = paymentBadge(o.paymentStatus)
                  const canAccept = canAcceptOrder(o)
                  const busy = acceptOrder.isPending && acceptingId === o.id
                  const lines = orderLinesOf(o)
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
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-wrap gap-1 max-w-[230px]">
                          {lines.map((ln, idx) => {
                            const cLabel = ln.colorCode || 'Mixed'
                            return (
                              <span
                                key={`${o.id}-col-${idx}`}
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-800 whitespace-nowrap"
                              >
                                <span
                                  className="size-2 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: sortColorHex(ln.colorCode) }}
                                />
                                <span>{cLabel}</span>
                                <span className="font-mono text-zinc-500">
                                  {Number(ln.dispatchedKg || 0).toLocaleString()}kg
                                </span>
                              </span>
                            )
                          })}
                        </div>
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
                          {o.status === 'CONFIRMED' ? 'In Material Store' : 'Pending'}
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

        {sentJobs.length > 0 ? (
          <div className="space-y-1.5 pt-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Recycling jobs sent ({sentJobs.length})
            </h3>
            <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                  <tr>
                    <th className="px-3.5 py-2">Job #</th>
                    <th className="px-3.5 py-2">From → Recycler</th>
                    <th className="px-3.5 py-2">Material</th>
                    <th className="px-3.5 py-2">Sent</th>
                    <th className="px-3.5 py-2 text-right">Sent kg</th>
                    <th className="px-3.5 py-2 text-right">Output kg</th>
                    <th className="px-3.5 py-2 text-right">Fee</th>
                    <th className="px-3.5 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {sentJobs.map((j) => (
                    <tr key={j.id} className="hover:bg-zinc-50/70">
                      <td className="px-3.5 py-2 font-mono font-bold text-zinc-900">{j.jobNumber}</td>
                      <td className="px-3.5 py-2 text-zinc-600">
                        {j.ownerOrg?.name || `#${j.ownerOrgId}`} →{' '}
                        <strong className="text-zinc-900">
                          {j.processorOrg?.name || `#${j.processorOrgId}`}
                        </strong>
                      </td>
                      <td className="px-3.5 py-2 text-zinc-700">{j.materialLabel || 'Washed / sieved'}</td>
                      <td className="px-3.5 py-2 text-zinc-500 whitespace-nowrap">
                        {formatDateTime(j.sentAt || j.createdAt)}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums text-zinc-800">
                        {Number(j.inputSentKg || 0).toLocaleString()} kg
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums text-emerald-700">
                        {j.outputPelletKg != null ? `${Number(j.outputPelletKg).toLocaleString()} kg` : '—'}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums text-zinc-900">
                        {Number(j.totalFee || 0) > 0 ? money(j.totalFee || 0) : '—'}
                      </td>
                      <td className="px-3.5 py-2">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            j.status === 'COMPLETED' || j.status === 'RETURNED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : j.status === 'RECEIVED'
                                ? 'bg-sky-50 text-sky-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {j.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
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
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="size-2.5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: sortColorHex(line.colorCode) }}
                                />
                                {line.colorCode || 'Mixed'}
                              </span>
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

      {/* Send order / recycling modal */}
      <Dialog open={sendOpen} onOpenChange={(open) => !open && setSendOpen(false)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              {sendMode === 'order' ? (
                <ArrowLeftRight className="size-4 text-zinc-700" />
              ) : (
                <Recycle className="size-4 text-emerald-600" />
              )}
              {sendMode === 'order' ? 'Send factory order' : 'Send material for recycling'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {sendMode === 'order'
                ? 'Send washed, sieved, or recycled lots directly to a sister factory as a factory order.'
                : 'Stock is deducted from your Recycle store immediately and appears in the sister factory\u2019s Recycling jobs queue to receive and process.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-xs">
            {sendError ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {sendError}
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Sister recycling factory *</Label>
                <Select value={sendProcessorId} onValueChange={setSendProcessorId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Choose factory…" />
                  </SelectTrigger>
                  <SelectContent>
                    {sisterOptions.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)} className="text-xs">
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Material label</Label>
                <Input
                  value={sendMaterialLabel}
                  onChange={(e) => setSendMaterialLabel(e.target.value)}
                  className="h-9 text-xs"
                  placeholder="Washed / sieved scrap"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] font-semibold">Pick lots from Recycle store</Label>
                <span className="font-mono text-[11px] font-semibold text-emerald-700">
                  Total: {sendTotalKg.toLocaleString(undefined, { maximumFractionDigits: 3 })} kg
                </span>
              </div>

              {storeQuery.isLoading ? (
                <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-6 text-center text-zinc-500">
                  Loading store lots…
                </p>
              ) : storeLots.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-3 py-6 text-center text-zinc-500">
                  No stock available in your Recycle store.
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto rounded-lg border border-zinc-200 divide-y divide-zinc-100">
                  {storeLots.map((lot) => (
                    <div
                      key={lot.key}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900">
                          {lot.color}{' '}
                          <span className="font-normal text-zinc-500">· {lot.material}</span>
                        </p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {lot.batchNumber} · Avail:{' '}
                          <strong className="text-zinc-800">
                            {lot.availableKg.toLocaleString()} kg
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min="0"
                          max={lot.availableKg}
                          step="any"
                          value={sendQtyMap[lot.key] || ''}
                          onChange={(e) =>
                            setSendQtyMap((prev) => ({ ...prev, [lot.key]: e.target.value }))
                          }
                          placeholder="kg"
                          className="h-8 w-20 text-right font-mono text-xs"
                        />
                        {sendMode === 'order' ? (
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            value={sendPriceMap[lot.key] || ''}
                            onChange={(e) =>
                              setSendPriceMap((prev) => ({ ...prev, [lot.key]: e.target.value }))
                            }
                            placeholder="₦/kg"
                            className="h-8 w-24 text-right font-mono text-xs"
                          />
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 text-[10px]"
                          onClick={() =>
                            setSendQtyMap((prev) => ({
                              ...prev,
                              [lot.key]: String(lot.availableKg),
                            }))
                          }
                        >
                          Max
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {sendMode === 'order' ? (
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
                <div className="space-y-0.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Order total</p>
                  <p className="font-mono text-sm font-bold text-zinc-900">{money(sendOrderTotal)}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase tracking-wide text-zinc-500">Paid now (₦)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={sendPaidNow}
                    onChange={(e) => setSendPaidNow(e.target.value)}
                    placeholder="0 (credit)"
                    className="h-7 bg-white text-right font-mono text-xs"
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-1">
              <Label className="text-[11px]">Notes (optional)</Label>
              <Input
                value={sendNotes}
                onChange={(e) => setSendNotes(e.target.value)}
                className="h-9 text-xs"
                placeholder="Driver, truck plate, or instructions…"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSendOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                disabled={sendForRecycling.isPending || !sendProcessorId || sendTotalKg <= 0}
                onClick={() => sendForRecycling.mutate()}
              >
                <Recycle className="size-3.5" />
                {sendForRecycling.isPending ? 'Sending…' : 'Deduct & send'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </PageLayout>
  )
}
