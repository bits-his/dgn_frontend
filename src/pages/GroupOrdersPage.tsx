import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { PageLayout } from '@/components/PageLayout'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type OrdersData = {
  orders: Array<{
    id: number
    orderNumber: string
    orderType: string
    fromName: string
    toName: string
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
          <TabsTrigger value="orders" className="text-xs">Factory orders ({orders.length})</TabsTrigger>
          <TabsTrigger value="tolling" className="text-xs">Recycling jobs ({tolling.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="mt-0">
          {q.isLoading ? (
            <p className="py-8 text-center text-xs text-zinc-500">Loading…</p>
          ) : orders.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-zinc-500">No inter-company orders yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {orders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-zinc-900">{o.orderNumber}</p>
                    <p className="text-[11px] text-zinc-500">{o.fromName} → {o.toName}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold tabular-nums text-zinc-900">{formatMoney(o.totalAmount, 'NGN', { maximumFractionDigits: 0 })}</p>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">{o.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="tolling" className="mt-0">
          {q.isLoading ? (
            <p className="py-8 text-center text-xs text-zinc-500">Loading…</p>
          ) : tolling.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-zinc-500">No recycling jobs yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {tolling.map((j) => (
                <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-zinc-900">{j.jobNumber}</p>
                    <p className="text-[11px] text-zinc-500">{j.clientName} → {j.processorName}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold tabular-nums text-zinc-900">{j.inputKg.toLocaleString()} kg → {j.outputKg.toLocaleString()} kg</p>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">{j.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </PageLayout>
  )
}
