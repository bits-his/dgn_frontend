import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Eye } from 'lucide-react'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { formatDateTime } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { sortColorHex } from '@/lib/sortColors'
import { cn } from '@/lib/utils'

type OrdersData = {
  orders: Array<{
    id: number
    orderNumber: string
    orderType: string
    fromName: string
    toName: string
    colorCode?: string | null
    items?: Array<{ colorCode: string | null; kg: number }>
    status: string
    totalAmount: number
    amountPaid: number
    qtyKg: number
    createdAt: string
  }>
  tolling: Array<{
    id: number
    jobNumber: string
    clientName: string
    processorName: string
    status: string
    inputKg: number
    outputKg: number
    feeAmount: number
    createdAt: string
  }>
}

function statusPill(status: string) {
  const s = String(status || '').toUpperCase()
  if (s === 'COMPLETED' || s === 'CONFIRMED' || s === 'RECEIVED' || s === 'HANDED_OVER') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
  }
  if (s === 'CANCELLED' || s === 'REJECTED') {
    return 'bg-red-50 text-red-700 border-red-200/80'
  }
  if (s === 'PENDING' || s === 'DISPATCHED' || s === 'SENT') {
    return 'bg-amber-50 text-amber-800 border-amber-200/80'
  }
  return 'bg-slate-100 text-slate-700 border-slate-200/80'
}

export function GroupOrdersPage() {
  const q = useQuery({
    queryKey: ['group-orders'],
    queryFn: async () => {
      const { data } = await api.get('/group/orders')
      return data.data as OrdersData
    },
  })

  const orders = q.data?.orders || []
  const tolling = q.data?.tolling || []

  return (
    <PageLayout
      title="Factory orders"
      description="Inter-company transfers and recycling jobs across all sub-factories."
    >
      <Tabs defaultValue="orders" className="w-full space-y-3">
        <TabsList className="grid h-9 w-full max-w-sm grid-cols-2">
          <TabsTrigger value="orders" className="text-xs">
            Factory orders ({orders.length})
          </TabsTrigger>
          <TabsTrigger value="tolling" className="text-xs">
            Recycling jobs ({tolling.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="mt-0">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {q.isLoading ? (
              <p className="py-8 text-center text-xs text-zinc-500">Loading…</p>
            ) : orders.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">No inter-company orders yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5">From</th>
                      <th className="px-3 py-2.5">To</th>
                      <th className="px-3 py-2.5">Colours</th>
                      <th className="px-3 py-2.5 text-right">Qty</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="px-3 py-2.5 text-right">Paid</th>
                      <th className="px-3 py-2.5 text-center">Status</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <p className="font-mono font-semibold text-slate-900">{o.orderNumber}</p>
                          <p className="text-[10px] text-slate-400">{formatDateTime(o.createdAt)}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                            {String(o.orderType || 'ORDER').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{o.fromName}</td>
                        <td className="px-3 py-2.5 text-slate-700">{o.toName}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1 max-w-[210px]">
                            {(o.items && o.items.length > 0
                              ? o.items
                              : [{ colorCode: o.colorCode || 'Mixed', kg: o.qtyKg }]
                            ).map((ln, idx) => (
                              <span
                                key={`${o.id}-gc-${idx}`}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 whitespace-nowrap"
                              >
                                <span
                                  className="size-2 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: sortColorHex(ln.colorCode) }}
                                />
                                <span>{ln.colorCode || 'Mixed'}</span>
                                <span className="font-mono text-slate-500">
                                  {Number(ln.kg || 0).toLocaleString()}kg
                                </span>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                          {Number(o.qtyKg || 0).toLocaleString()} kg
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                          {formatMoney(o.totalAmount, 'NGN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">
                          {Number(o.amountPaid || 0) > 0
                            ? formatMoney(o.amountPaid, 'NGN', { maximumFractionDigits: 0 })
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold', statusPill(o.status))}>
                            {o.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                            <Link to={`/group/orders/order/${o.id}`}>
                              <Eye className="size-3" />
                              View
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </TabsContent>

        <TabsContent value="tolling" className="mt-0">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {q.isLoading ? (
              <p className="py-8 text-center text-xs text-zinc-500">Loading…</p>
            ) : tolling.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">No recycling jobs yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Job</th>
                      <th className="px-3 py-2.5">Client</th>
                      <th className="px-3 py-2.5">Processor</th>
                      <th className="px-3 py-2.5 text-right">Input</th>
                      <th className="px-3 py-2.5 text-right">Output</th>
                      <th className="px-3 py-2.5 text-right">Fee</th>
                      <th className="px-3 py-2.5 text-center">Status</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tolling.map((j) => (
                      <tr key={j.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <p className="font-mono font-semibold text-slate-900">{j.jobNumber}</p>
                          <p className="text-[10px] text-slate-400">{formatDateTime(j.createdAt)}</p>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{j.clientName}</td>
                        <td className="px-3 py-2.5 text-slate-700">{j.processorName}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                          {Number(j.inputKg || 0).toLocaleString()} kg
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                          {Number(j.outputKg || 0).toLocaleString()} kg
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                          {Number(j.feeAmount || 0) > 0
                            ? formatMoney(j.feeAmount, 'NGN', { maximumFractionDigits: 0 })
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold', statusPill(j.status))}>
                            {j.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                            <Link to={`/group/orders/tolling/${j.id}`}>
                              <Eye className="size-3" />
                              View
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </TabsContent>
      </Tabs>
    </PageLayout>
  )
}
