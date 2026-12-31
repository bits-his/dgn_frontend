import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Eye, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { Card } from '@/components/ui'
import { BrandMark } from '@/components/BrandMark'
import { formatMoney } from '@/lib/format'
import { formatBusinessDate, formatDateTime } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type GroupCustomerDetailData = {
  factory: { id: number; name: string; logoUrl?: string | null; currency?: string | null; timezone?: string | null }
  customer: {
    id: number
    code: string
    name: string
    customerType: string
    distributorKind?: string | null
    phone?: string | null
    address?: string | null
    contactPerson?: string | null
    region?: string | null
    paymentTermsDays?: number | null
    creditLimit: number
    advanceBalance: number
    receivableBalance: number
    isActive: boolean
    notes?: string | null
  }
  summary: {
    invoiceCount: number
    totalSales: number
    totalPaid: number
    balanceDue: number
    advanceBalance: number
  }
  byProduct: Array<{
    productId: number
    productName: string
    qty: number
    revenue: number
  }>
  returns: Array<{
    id: number
    returnNumber: string
    saleNumber?: string | null
    batchNumber?: string | null
    qty: number
    uom: string
    reason: string
    condition: string
    refundAmount: number
    businessDate: string | null
  }>
  sales: Array<{
    id: number
    saleNumber: string
    saleType: string
    saleKind: string
    businessDate: string | null
    totalAmount: number
    amountPaid: number
    balanceDue: number
    paymentStatus: string
    destination?: string | null
    vehicleNumber?: string | null
  }>
  ledger: Array<{
    id: number
    account: string
    entryType: string
    debit: number
    credit: number
    balanceAfter: number
    paymentMethod?: string | null
    reference?: string | null
    notes?: string | null
    businessDate: string | null
    createdAt: string
  }>
}

function payTone(status: string) {
  const s = String(status || '').toUpperCase()
  if (s === 'PAID' || s === 'SETTLED') return 'bg-emerald-50 text-emerald-700'
  if (s === 'PARTIAL') return 'bg-amber-50 text-amber-800'
  return 'bg-red-50 text-red-700'
}

export function GroupCustomerDetailPage() {
  const { orgId, customerId } = useParams()

  const q = useQuery({
    queryKey: ['group-customer-detail', orgId, customerId],
    enabled: Boolean(orgId && customerId),
    queryFn: async () => {
      const { data } = await api.get(`/group/customers/${orgId}/${customerId}`)
      return data.data as GroupCustomerDetailData
    },
  })

  const d = q.data
  const c = d?.customer
  const currency = d?.factory?.currency || 'NGN'
  const utilization =
    c && c.creditLimit > 0 ? Math.min(100, Math.round((d.summary.balanceDue / c.creditLimit) * 100)) : 0

  return (
    <PageLayout
      back
      backTo="/group/sales"
      backLabel="Sales & balances"
      title={c?.name || 'Customer'}
      description={
        d?.factory?.name && c
          ? `${d.factory.name} · ${c.code} · ${c.customerType || 'Customer'}`
          : undefined
      }
      actions={
        c ? (
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 px-3 text-xs font-semibold print:hidden"
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" />
            Print statement
          </Button>
        ) : null
      }
    >
      {q.isLoading ? (
        <p className="py-8 text-center text-xs text-slate-500">Loading…</p>
      ) : q.isError || !c || !d ? (
        <Card>
          <p className="text-sm text-red-700">Could not load customer details.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {/* Print-only factory letterhead */}
          <div className="hidden print:flex items-center justify-between border-b border-zinc-300 pb-4 mb-4">
            <div className="flex items-center gap-3">
              <BrandMark size={48} src={d.factory.logoUrl} alt={d.factory.name} />
              <div>
                <p className="text-lg font-bold">{d.factory.name}</p>
                <p className="text-xs text-zinc-600">Customer statement · {c.name} ({c.code})</p>
              </div>
            </div>
            <p className="text-xs text-zinc-600">{new Date().toLocaleDateString()}</p>
          </div>

          <Card className="!p-3.5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5 text-xs text-zinc-600">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-zinc-500">{c.code}</span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-700">
                    {c.customerType || 'Customer'}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                    {d.factory.name}
                  </span>
                </div>
                {(c.phone || c.contactPerson || c.address || c.region) && (
                  <p className="pt-1">
                    {[c.phone, c.contactPerson, c.address, c.region].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>

              {c.creditLimit > 0 && (
                <div className="w-full sm:w-56 space-y-1 text-right">
                  <div className="flex justify-between text-[11px] text-zinc-500">
                    <span>Credit limit</span>
                    <span className="font-semibold tabular-nums text-zinc-800">
                      {formatMoney(c.creditLimit, currency, { maximumFractionDigits: 0 })} ({utilization}%)
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        utilization >= 90 ? 'bg-red-500' : utilization >= 70 ? 'bg-amber-500' : 'bg-emerald-500',
                      )}
                      style={{ width: `${utilization}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[var(--line)] pt-3 lg:grid-cols-5">
              <div>
                <p className="text-[11px] font-medium text-zinc-500">Sales</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900">{d.summary.invoiceCount}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-zinc-500">Revenue</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900">
                  {formatMoney(d.summary.totalSales, currency, { maximumFractionDigits: 0 })}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-zinc-500">Collected</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-700">
                  {formatMoney(d.summary.totalPaid, currency, { maximumFractionDigits: 0 })}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-zinc-500">Outstanding</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-amber-700">
                  {formatMoney(d.summary.balanceDue, currency, { maximumFractionDigits: 0 })}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-zinc-500">Advance credit</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-sky-700">
                  {formatMoney(d.summary.advanceBalance, currency, { maximumFractionDigits: 0 })}
                </p>
              </div>
            </div>
          </Card>

          <Tabs defaultValue="invoices" className="w-full space-y-3">
            <TabsList className="grid h-9 w-full max-w-lg grid-cols-3 print:hidden">
              <TabsTrigger value="invoices" className="text-xs">Sales ({d.sales.length})</TabsTrigger>
              <TabsTrigger value="ledger" className="text-xs">Money ledger ({d.ledger.length})</TabsTrigger>
              <TabsTrigger value="products" className="text-xs">Products & returns</TabsTrigger>
            </TabsList>

            <TabsContent value="invoices" className="mt-0">
              {!d.sales.length ? (
                <Card><p className="py-4 text-center text-xs text-zinc-500">No invoices yet.</p></Card>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2">Invoice</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2 text-right">Total</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2 text-right">Due</th>
                        <th className="px-3 py-2 text-center">Status</th>
                        <th className="px-4 py-2 text-right print:hidden">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {d.sales.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5">
                            <p className="font-mono font-semibold text-slate-900">{s.saleNumber}</p>
                            <p className="text-[10px] text-slate-500">{formatBusinessDate(s.businessDate)}</p>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{s.saleType}</td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                            {formatMoney(s.totalAmount, currency, { maximumFractionDigits: 0 })}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">
                            {formatMoney(s.amountPaid, currency, { maximumFractionDigits: 0 })}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-amber-700">
                            {s.balanceDue > 0.01 ? formatMoney(s.balanceDue, currency, { maximumFractionDigits: 0 }) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', payTone(s.paymentStatus))}>
                              {s.paymentStatus}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right print:hidden">
                            <div className="flex justify-end gap-1.5">
                              <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" asChild>
                                <Link to={`/group/sales/${orgId}/${s.id}`}>
                                  <Eye className="size-3" />
                                  View
                                </Link>
                              </Button>
                              <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" asChild>
                                <Link to={`/group/sales/${orgId}/${s.id}/invoice`}>
                                  <Printer className="size-3" />
                                  Invoice
                                </Link>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="ledger" className="mt-0">
              {!d.ledger.length ? (
                <Card><p className="py-4 text-center text-xs text-zinc-500">No money ledger entries yet.</p></Card>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2">Date</th>
                        <th className="px-3 py-2">Account</th>
                        <th className="px-3 py-2">Entry</th>
                        <th className="px-3 py-2 text-right">Debit</th>
                        <th className="px-3 py-2 text-right">Credit</th>
                        <th className="px-4 py-2 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {d.ledger.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2 text-slate-600">
                            {row.businessDate ? formatBusinessDate(row.businessDate) : formatDateTime(row.createdAt)}
                          </td>
                          <td className="px-3 py-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {row.account}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <p className="font-medium text-slate-900">{row.entryType.replace(/_/g, ' ')}</p>
                            {(row.reference || row.notes) ? (
                              <p className="text-[10px] text-slate-500">{row.reference || row.notes}</p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-rose-700">
                            {row.debit > 0 ? formatMoney(row.debit, currency, { maximumFractionDigits: 0 }) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                            {row.credit > 0 ? formatMoney(row.credit, currency, { maximumFractionDigits: 0 }) : '—'}
                          </td>
                          <td className="px-4 py-2 text-right font-semibold tabular-nums">
                            {formatMoney(row.balanceAfter, currency, { maximumFractionDigits: 0 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="products" className="mt-0 space-y-3">
              <Card className="!p-3.5">
                <h2 className="text-sm font-semibold">Products bought</h2>
                {!d.byProduct.length ? (
                  <p className="mt-2 text-xs text-zinc-500">No product lines recorded yet.</p>
                ) : (
                  <div className="mt-2 divide-y divide-zinc-100">
                    {d.byProduct.map((p) => (
                      <div key={`${p.productId}-${p.productName}`} className="flex items-center justify-between py-2 text-xs">
                        <span className="font-medium text-zinc-900">{p.productName}</span>
                        <span className="tabular-nums text-zinc-700">
                          {p.qty.toLocaleString()} · <strong>{formatMoney(p.revenue, currency, { maximumFractionDigits: 0 })}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {d.returns.length > 0 ? (
                <Card className="!p-3.5">
                  <h2 className="text-sm font-semibold">Returns ({d.returns.length})</h2>
                  <div className="mt-2 divide-y divide-zinc-100">
                    {d.returns.map((r) => (
                      <div key={r.id} className="flex items-center justify-between py-2 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-zinc-900">
                            {r.returnNumber} · {r.qty} {r.uom}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {formatBusinessDate(r.businessDate)} {r.saleNumber ? `· ${r.saleNumber}` : ''} · {r.reason}
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums text-rose-700">
                          {formatMoney(r.refundAmount, currency, { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}
            </TabsContent>
          </Tabs>
        </div>
      )}
    </PageLayout>
  )
}
