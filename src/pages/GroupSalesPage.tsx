import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Eye, Search } from 'lucide-react'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { formatBusinessDate } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

type SalesData = {
  factories: Array<{ id: number; name: string; factoryType: string }>
  totals: { revenue: number; collected: number; owesUsTotal: number; weOweTotal: number }
  sales: Array<{
    id: string
    saleId: number
    organizationId: number
    factoryName: string
    saleNumber: string
    saleType: string
    customerId?: number | null
    customerName: string
    totalAmount: number
    amountPaid: number
    balanceDue: number
    paymentStatus: string
    businessDate: string | null
  }>
  factorySales: Array<{
    id: string
    orderId: number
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
  customers: Array<{
    id: string
    customerId: number
    organizationId: number
    factoryName: string
    code: string
    name: string
    customerType: string
    distributorKind?: string | null
    phone?: string | null
    address?: string | null
    creditLimit: number
    advanceBalance: number
    receivableBalance: number
    invoiceCount: number
    totalBought: number
    totalPaid: number
    isActive: boolean
  }>
  owesUs: Array<{
    id: string
    customerId?: number
    orderId?: number
    organizationId: number
    factoryName: string
    customerName: string
    customerCode: string | null
    invoices: number
    amount: number
  }>
  weOwe: Array<{
    id: string
    customerId?: number
    orderId?: number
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
  viewTo: string
}

function payBadge(status: string) {
  const s = String(status || '').toUpperCase()
  if (s === 'PAID' || s === 'SETTLED') return 'bg-emerald-50 text-emerald-700'
  if (s === 'PARTIAL') return 'bg-amber-50 text-amber-800'
  return 'bg-red-50 text-red-700'
}

export function GroupSalesPage() {
  const [orgId, setOrgId] = useState('all')
  const [search, setSearch] = useState('')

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
  const term = search.trim().toLowerCase()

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
      viewTo: `/group/sales/${s.organizationId}/${s.saleId}`,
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
      viewTo: `/group/orders/order/${o.orderId}`,
    }))
    const all = [...sisterRows, ...customerRows]
    if (!term) return all
    return all.filter(
      (r) =>
        r.number.toLowerCase().includes(term) ||
        r.buyer.toLowerCase().includes(term) ||
        r.factoryLabel.toLowerCase().includes(term),
    )
  }, [d, term])

  const filteredCustomers = useMemo(() => {
    const list = d?.customers || []
    if (!term) return list
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        (c.code || '').toLowerCase().includes(term) ||
        (c.phone || '').toLowerCase().includes(term) ||
        c.factoryName.toLowerCase().includes(term),
    )
  }, [d?.customers, term])

  return (
    <PageLayout
      title="Sales & balances"
      description="All customer and sister-factory sales, customers, receivables, and payables."
      actions={
        <Select value={orgId} onValueChange={setOrgId}>
          <SelectTrigger className="h-8 w-[180px] sm:w-[210px] bg-white text-xs font-medium">
            <SelectValue placeholder="All factories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All factories</SelectItem>
            {factories.map((f) => (
              <SelectItem key={f.id} value={String(f.id)} className="text-xs">
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <div className="space-y-3">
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
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <TabsList className="grid h-9 w-full max-w-xl grid-cols-4">
              <TabsTrigger value="sales" className="text-xs">Sales ({unifiedSales.length})</TabsTrigger>
              <TabsTrigger value="customers" className="text-xs">Customers ({filteredCustomers.length})</TabsTrigger>
              <TabsTrigger value="owesUs" className="text-xs">Who owes us ({d?.owesUs.length || 0})</TabsTrigger>
              <TabsTrigger value="weOwe" className="text-xs">Who we owe ({d?.weOwe.length || 0})</TabsTrigger>
            </TabsList>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice, customer, factory…"
                className="h-8 bg-white pl-8 text-xs"
              />
            </div>
          </div>

          <TabsContent value="sales" className="mt-0">
            {q.isLoading ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading…</p>
            ) : unifiedSales.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No sales match this filter.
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
                      <th className="px-3 py-2 text-right">Status</th>
                      <th className="px-4 py-2 text-right">Action</th>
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
                        <td className="px-3 py-2 text-right">
                          <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', payBadge(s.paymentStatus))}>
                            {s.paymentStatus}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                            <Link to={s.viewTo}>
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
          </TabsContent>

          <TabsContent value="customers" className="mt-0">
            {q.isLoading ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading…</p>
            ) : filteredCustomers.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No customers found.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Customer</th>
                      <th className="px-3 py-2">Factory</th>
                      <th className="hidden px-3 py-2 sm:table-cell">Type</th>
                      <th className="px-3 py-2 text-right">Invoices</th>
                      <th className="hidden px-3 py-2 text-right md:table-cell">Bought</th>
                      <th className="px-3 py-2 text-right">Owes us</th>
                      <th className="hidden px-3 py-2 text-right sm:table-cell">Advance</th>
                      <th className="px-4 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-slate-900">{c.name}</p>
                          <p className="text-[10px] text-slate-500">
                            {c.code}
                            {c.phone ? ` · ${c.phone}` : ''}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">{c.factoryName}</td>
                        <td className="hidden px-3 py-2.5 sm:table-cell">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                            {c.customerType || 'Customer'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                          {c.invoiceCount}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums text-slate-900 md:table-cell">
                          {formatMoney(c.totalBought, 'NGN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-amber-700">
                          {c.receivableBalance > 0.01
                            ? formatMoney(c.receivableBalance, 'NGN', { maximumFractionDigits: 0 })
                            : '—'}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right font-medium tabular-nums text-sky-700 sm:table-cell">
                          {c.advanceBalance > 0.01
                            ? formatMoney(c.advanceBalance, 'NGN', { maximumFractionDigits: 0 })
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                            <Link to={`/group/customers/${c.organizationId}/${c.customerId}`}>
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
                  <div key={row.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{row.customerName}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.factoryName} · {row.invoices} unpaid invoice{row.invoices === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-bold tabular-nums text-amber-700">
                        {formatMoney(row.amount, 'NGN', { maximumFractionDigits: 0 })}
                      </span>
                      {row.customerId ? (
                        <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                          <Link to={`/group/customers/${row.organizationId}/${row.customerId}`}>
                            <Eye className="size-3" />
                            View
                          </Link>
                        </Button>
                      ) : row.orderId ? (
                        <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                          <Link to={`/group/orders/order/${row.orderId}`}>
                            <Eye className="size-3" />
                            View
                          </Link>
                        </Button>
                      ) : null}
                    </div>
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
                  <div key={row.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{row.party}</p>
                      <p className="text-[11px] text-slate-500">{row.factoryName} · {row.reason}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-bold tabular-nums text-red-700">
                        {formatMoney(row.amount, 'NGN', { maximumFractionDigits: 0 })}
                      </span>
                      {row.customerId ? (
                        <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                          <Link to={`/group/customers/${row.organizationId}/${row.customerId}`}>
                            <Eye className="size-3" />
                            View
                          </Link>
                        </Button>
                      ) : row.orderId ? (
                        <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" asChild>
                          <Link to={`/group/orders/order/${row.orderId}`}>
                            <Eye className="size-3" />
                            View
                          </Link>
                        </Button>
                      ) : null}
                    </div>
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
