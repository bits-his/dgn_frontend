import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, CheckCircle2, Plus, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuthStore } from '@/stores/auth-store'

type OrgRef = { id: number; name: string; slug: string; factoryType: string }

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
  items?: Array<{
    colorCode?: string | null
    dispatchedKg: number | string
    unitPrice: number | string
    lineTotal: number | string
    sourceBatchNumber?: string | null
  }>
  dispatchedKg: number | string
  receivedKg?: number | string | null
  varianceKg?: number | string | null
  unitPrice: number | string
  totalAmount: number | string
  paidAmount: number | string
  paymentStatus: string
  dispatchedAt?: string | null
  confirmedAt?: string | null
}

type LedgerPair = {
  debtorOrg: OrgRef
  creditorOrg: OrgRef
  balanceOwed: number
}

function money(val: number | string) {
  return `₦${Number(val || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

const ORDER_TYPE_LABEL: Record<string, string> = {
  PELLET_SALE: 'Pellets sale',
  DAMAGED_RETURN: 'Damaged return',
  RAW_SALE: 'Raw / washed sale',
}

export function InterCompanyPage() {
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const activeOrgId = user?.organization?.id

  const [showNew, setShowNew] = useState(false)
  const [confirming, setConfirming] = useState<InterCompanyOrder | null>(null)
  const [receivedKg, setReceivedKg] = useState('')
  const [paying, setPaying] = useState<InterCompanyOrder | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payRef, setPayRef] = useState('')
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    buyerOrgId: '',
    orderType: 'PELLET_SALE',
    colorCode: '',
    dispatchedKg: '',
    unitPrice: '',
    description: '',
    notes: '',
  })

  const sisters = useQuery({
    queryKey: ['ic-sisters'],
    queryFn: async () => {
      const { data } = await api.get('/inter-company/sisters')
      return (data.data || []) as OrgRef[]
    },
  })

  const orders = useQuery({
    queryKey: ['ic-orders'],
    queryFn: async () => {
      const { data } = await api.get('/inter-company/orders')
      return (data.data || []) as InterCompanyOrder[]
    },
  })

  const ledger = useQuery({
    queryKey: ['ic-ledger'],
    queryFn: async () => {
      const { data } = await api.get('/inter-company/ledger')
      return data.data as { pairs: LedgerPair[] }
    },
  })

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['ic-orders'] }),
      qc.invalidateQueries({ queryKey: ['ic-ledger'] }),
    ])
  }

  const createOrder = useMutation({
    mutationFn: async () => {
      await api.post('/inter-company/orders', {
        ...form,
        buyerOrgId: Number(form.buyerOrgId),
        dispatchedKg: Number(form.dispatchedKg),
        unitPrice: Number(form.unitPrice || 0),
      })
    },
    onSuccess: async () => {
      setShowNew(false)
      setForm({ buyerOrgId: '', orderType: 'PELLET_SALE', colorCode: '', dispatchedKg: '', unitPrice: '', description: '', notes: '' })
      setError('')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not create transfer.')
    },
  })

  const confirmOrder = useMutation({
    mutationFn: async () => {
      if (!confirming) return
      await api.post(`/inter-company/orders/${confirming.id}/confirm`, {
        receivedKg: Number(receivedKg),
      })
    },
    onSuccess: async () => {
      setConfirming(null)
      setReceivedKg('')
      setError('')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not confirm receipt.')
    },
  })

  const cancelOrder = useMutation({
    mutationFn: async (id: number) => {
      await api.post(`/inter-company/orders/${id}/cancel`)
    },
    onSuccess: refresh,
  })

  const recordPayment = useMutation({
    mutationFn: async () => {
      if (!paying) return
      await api.post('/inter-company/payments', {
        orderId: paying.id,
        amount: Number(payAmount),
        reference: payRef || undefined,
      })
    },
    onSuccess: async () => {
      setPaying(null)
      setPayAmount('')
      setPayRef('')
      setError('')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not record payment.')
    },
  })

  const buyerOptions = (sisters.data || []).filter((s) => s.id !== activeOrgId)
  const pendingIncoming = (orders.data || []).filter(
    (o) => o.status === 'PENDING_RECEIPT' && o.buyerOrgId === activeOrgId,
  )

  return (
    <PageLayout
      title="Factory orders"
      description="Receive incoming deliveries into your store and track balances between factories."
      actions={
        user?.organization?.factoryType !== 'GROUP' ? (
          <Button size="sm" onClick={() => { setError(''); setShowNew((v) => !v) }}>
            <Plus className="mr-1.5 size-3.5" />
            New transfer
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        {pendingIncoming.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
            <strong>{pendingIncoming.length} incoming transfer(s)</strong> waiting for your confirmation before stock enters your store.
          </div>
        )}

        {(ledger.data?.pairs || []).length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Wallet className="size-4 text-slate-500" />
              Outstanding balances (who owes whom)
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {ledger.data!.pairs.map((p, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs">
                  <p className="font-medium text-slate-800">
                    {p.debtorOrg.name} → {p.creditorOrg.name}
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">{money(p.balanceOwed)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {showNew && (
          <form
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
            onSubmit={(e) => {
              e.preventDefault()
              createOrder.mutate()
            }}
          >
            <h2 className="text-sm font-semibold">Dispatch inter-company sale / return</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Receiving factory</Label>
                <Select value={form.buyerOrgId} onValueChange={(v) => setForm((s) => ({ ...s, buyerOrgId: v }))}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose sister factory" /></SelectTrigger>
                  <SelectContent>
                    {buyerOptions.map((b) => (
                      <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Type</Label>
                <Select value={form.orderType} onValueChange={(v) => setForm((s) => ({ ...s, orderType: v }))}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PELLET_SALE">Pellets sale (Recycling → Production)</SelectItem>
                    <SelectItem value="DAMAGED_RETURN">Damaged return (Production → Recycling)</SelectItem>
                    <SelectItem value="RAW_SALE">Raw / washed sale</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Dispatched kg</Label>
                <Input type="number" step="any" required value={form.dispatchedKg} onChange={(e) => setForm((s) => ({ ...s, dispatchedKg: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Price / kg (₦)</Label>
                <Input type="number" step="any" required value={form.unitPrice} onChange={(e) => setForm((s) => ({ ...s, unitPrice: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Color (optional)</Label>
                <Input value={form.colorCode} placeholder="e.g. BLACK" onChange={(e) => setForm((s) => ({ ...s, colorCode: e.target.value }))} />
              </div>
              <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                <Label className="text-xs">Description / note</Label>
                <Input value={form.description} placeholder="Optional note or batch reference" onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))} />
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={createOrder.isPending}>
                {createOrder.isPending ? 'Sending…' : 'Dispatch transfer'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowNew(false)}>Cancel</Button>
            </div>
          </form>
        )}

        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Ref</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">From → To</th>
                <th className="px-3 py-2.5">Sent / Recv kg</th>
                <th className="px-3 py-2.5">Total</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(orders.data || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                    <ArrowLeftRight className="mx-auto mb-1 size-6 text-slate-300" />
                    No factory orders yet.
                  </td>
                </tr>
              ) : (
                (orders.data || []).map((o) => {
                  const canConfirm = o.status === 'PENDING_RECEIPT' && (o.buyerOrgId === activeOrgId || user?.isPlatformAdmin)
                  const canCancel = o.status === 'PENDING_RECEIPT' && (o.sellerOrgId === activeOrgId || user?.isPlatformAdmin)
                  const owed = Math.max(0, Number(o.totalAmount || 0) - Number(o.paidAmount || 0))
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{o.orderNumber}</td>
                      <td className="px-3 py-2.5">
                        <div>{ORDER_TYPE_LABEL[o.orderType] || o.orderType}</div>
                        {Array.isArray(o.items) && o.items.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {o.items.map((it, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700"
                              >
                                {it.colorCode || 'Mixed'} · {Number(it.dispatchedKg).toLocaleString()} kg @ ₦{Number(it.unitPrice).toLocaleString()}
                              </span>
                            ))}
                          </div>
                        ) : o.description ? (
                          <div className="mt-0.5 text-[10px] text-slate-500">{o.description}</div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5">
                        {o.sellerOrg?.name || `#${o.sellerOrgId}`} → {o.buyerOrg?.name || `#${o.buyerOrgId}`}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {Number(o.dispatchedKg).toLocaleString()} kg
                        {o.receivedKg != null && (
                          <span className="ml-1 text-emerald-700">/ {Number(o.receivedKg).toLocaleString()} kg</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        <div className="font-semibold">{money(o.totalAmount)}</div>
                        <div className="text-[10px] text-slate-500">{o.paymentStatus}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          o.status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-700'
                            : o.status === 'PENDING_RECEIPT' ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}>
                          {o.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          {canConfirm && (
                            <Button size="sm" className="h-7 px-2 text-xs" onClick={() => { setConfirming(o); setReceivedKg(String(o.dispatchedKg)) }}>
                              <CheckCircle2 className="mr-1 size-3" /> Confirm
                            </Button>
                          )}
                          {o.status === 'CONFIRMED' && owed > 0 && (
                            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => { setPaying(o); setPayAmount(String(owed)) }}>
                              Pay
                            </Button>
                          )}
                          {canCancel && (
                            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => cancelOrder.mutate(o.id)}>
                              Cancel
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </section>

        {confirming && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-sm space-y-3 rounded-xl bg-white p-5 shadow-xl">
              <h3 className="text-sm font-semibold">Confirm receipt · {confirming.orderNumber}</h3>
              <p className="text-xs text-slate-500">
                Dispatched: <strong>{Number(confirming.dispatchedKg)} kg</strong>. Enter the actual weight received to add stock into your store.
              </p>
              <div className="space-y-1">
                <Label className="text-xs">Received weight (kg)</Label>
                <Input type="number" step="any" value={receivedKg} onChange={(e) => setReceivedKg(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setConfirming(null)}>Cancel</Button>
                <Button size="sm" disabled={confirmOrder.isPending} onClick={() => confirmOrder.mutate()}>
                  {confirmOrder.isPending ? 'Confirming…' : 'Confirm & add to store'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {paying && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-sm space-y-3 rounded-xl bg-white p-5 shadow-xl">
              <h3 className="text-sm font-semibold">Record payment · {paying.orderNumber}</h3>
              <div className="space-y-1">
                <Label className="text-xs">Amount (₦)</Label>
                <Input type="number" step="any" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Reference (optional)</Label>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setPaying(null)}>Cancel</Button>
                <Button size="sm" disabled={recordPayment.isPending} onClick={() => recordPayment.mutate()}>
                  {recordPayment.isPending ? 'Saving…' : 'Save payment'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageLayout>
  )
}
