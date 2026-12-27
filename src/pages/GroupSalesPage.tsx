import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { formatBusinessDate } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type SalesData = {
  factories: Array<{ id: number; name: string; factoryType: string }>
  totals: { revenue: number; collected: number; owesUsTotal: number; weOweTotal: number }
  sales: Array<{
    id: string
    organizationId: number
    factoryName: string
    saleNumber: string
    saleType: string
    customerName: string
    totalAmount: number
    amountPaid: number
    balanceDue: number
    paymentStatus: string
    businessDate: string | null
  }>
  factorySales: Array<{
    id: string
    orderNumber: string
    orderType: string
    fromName: string
    toName: string
    status: string
    totalAmount: number
    amountPaid: number
    balanceDue: number
    paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID'
    createdAt: string
  }>
  owesUs: Array<{
    id: string
    organizationId: number
    factoryName: string
    customerName: string
    customerCode: string | null
    invoices: number
    amount: number
  }>
  weOwe: Array<{
    id: string
    organizationId: number
    factoryName: string
    party: string
    reason: string
    amount: number
  }>
}

type UnifiedSale = {
  id: string
  number: string
  dateLabel: string
  factoryLabel: string
  buyer: string
  isSister: boolean
  total: number
  paid: number
  due: number
  paymentStatus: string
}

function payBadge(status: string) {
  if (status === 'PAID') return 'bg-emerald-50 text-emerald-700'
  if (status === 'PARTIAL') return 'bg-amber-50 text-amber-800'
  return 'bg-red-50 text-red-700'
}

export function GroupSalesPage() {
  const [orgId, setOrgId] = useState('all')

  const q = useQuery({
    queryKey: ['group-sales', orgId],
    queryFn: async () => {
      const { data } = await api.get('/group/sales', {
        params: orgId === 'all' ? undefined : { organizationId: orgId },
      })
      return data.data as SalesData
    },
  })

  const d = q.data
  const factories = d?.factories || []

  const unifiedSales = useMemo<UnifiedSale[]>(() => {
    if (!d) return []
    const customerRows: UnifiedSale[] = (d.sales || []).map((s) => ({
      id: s.id,
      number: s.saleNumber,
      dateLabel: formatBusinessDate(s.businessDate),
      factoryLabel: s.factoryName,
      buyer: s.customerName,
      isSister: false,
      total: s.totalAmount,
      paid: s.amountPaid,
      due: s.balanceDue,
      paymentStatus: s.paymentStatus,
    }))
    const sisterRows: UnifiedSale[] = (d.factorySales || []).map((o) => ({
      id: o.id,
      number: o.orderNumber,
      dateLabel: o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—',
      factoryLabel: o.fromName,
      buyer: o.toName,
      isSister: true,
      total: o.totalAmount,
      paid: o.amountPaid,
      due: o.balanceDue,
      paymentStatus: o.paymentStatus,
    }))
    return [...sisterRows, ...customerRows]
  }, [d])

  return (
    <PageLayout
      title="Sales & balances"
      description="All customer and sister-factory sales, receivables, and payables."
    >
      <div className="space-y-4">
        {/* Factory selector buttons on top */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setOrgId('all')}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-xs font-semibold transition',
              orgId === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            )}
          >
            All factories
          </button>
          {factories.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setOrgId(String(f.id))}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-semibold transition',
                orgId === String(f.id)
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
              )}
            >
              {f.name}
            </button>
          ))}
        </div>

        {/* Summary KPIs */}
        {d && (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total sales</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900">
                {formatMoney(d.totals.revenue, 'NGN', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Collected</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-700">
                {formatMoney(d.totals.collected, 'NGN', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Who owes us</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-amber-700">
                {formatMoney(d.totals.owesUsTotal, 'NGN', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Who we owe</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-red-700">
                {formatMoney(d.totals.weOweTotal, 'NGN', { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>
        )}

        <Tabs defaultValue="sales" className="w-full space-y-3">
          <TabsList className="grid h-9 w-full max-w-lg grid-cols-3">
            <TabsTrigger value="sales" className="text-xs">Sales ({unifiedSales.length})</TabsTrigger>
            <TabsTrigger value="owesUs" className="text-xs">Who owes us ({d?.owesUs.length || 0})</TabsTrigger>
            <TabsTrigger value="weOwe" className="text-xs">Who we owe ({d?.weOwe.length || 0})</TabsTrigger>
          </TabsList>

          <TabsContent value="sales" className="mt-0">
            {q.isLoading ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading…</p>
            ) : unifiedSales.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No sales recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Invoice</th>
                      <th className="px-3 py-2">From</th>
                      <th className="px-3 py-2">Buyer</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="hidden px-3 py-2 text-right sm:table-cell">Paid</th>
                      <th className="px-3 py-2 text-right">Due</th>
                      <th className="px-4 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {unifiedSales.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2">
                          <p className="font-mono font-semibold text-slate-900">{s.number}</p>
                          <p className="text-[10px] text-slate-500">{s.dateLabel}</p>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">{s.factoryLabel}</td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{s.buyer}</p>
                          {s.isSister && (
                            <span className="mt-0.5 inline-flex rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-indigo-700">
                              Sister factory
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {formatMoney(s.total, 'NGN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="hidden px-3 py-2 text-right tabular-nums text-emerald-700 sm:table-cell">
                          {formatMoney(s.paid, 'NGN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-amber-700">
                          {s.due > 0.01 ? formatMoney(s.due, 'NGN', { maximumFractionDigits: 0 }) : '—'}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', payBadge(s.paymentStatus))}>
                            {s.paymentStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="owesUs" className="mt-0">
            {q.isLoading ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading…</p>
            ) : !d?.owesUs.length ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No unpaid customer balances.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {d.owesUs.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{row.customerName}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.factoryName} · {row.invoices} unpaid invoice{row.invoices === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-amber-700">
                      {formatMoney(row.amount, 'NGN', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="weOwe" className="mt-0">
            {q.isLoading ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading…</p>
            ) : !d?.weOwe.length ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No advance balances or unpaid factory orders owed.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {d.weOwe.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{row.party}</p>
                      <p className="text-[11px] text-slate-500">{row.factoryName} · {row.reason}</p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-red-700">
                      {formatMoney(row.amount, 'NGN', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </PageLayout>
  )
}
