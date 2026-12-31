import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { Card } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { formatBusinessDate, formatDateTime } from '@/lib/dates'
import { dozenPriceFromUnit, isPieceUom, perDozenOf, qtyDozenLabel } from '@/lib/units'

type GroupSaleDetailData = {
  factory: { id: number; name: string; currency?: string | null; logoUrl?: string | null; timezone?: string | null }
  sale: {
    id: number
    saleNumber: string
    saleType: string
    saleKind: string
    status: string
    businessDate: string | null
    subtotal: number
    discount: number
    transportCharge: number
    totalAmount: number
    amountPaid: number
    balanceDue: number
    paymentStatus: string
    totalCost: number
    grossMargin: number
    grossMarginPercent: number
    vehicleNumber?: string | null
    driverName?: string | null
    driverPhone?: string | null
    destination?: string | null
    dispatchedAt?: string | null
    notes?: string | null
    recordedBy?: string | null
    customer?: {
      id: number
      code: string
      name: string
      phone?: string | null
      customerType?: string | null
      address?: string | null
      contactPerson?: string | null
      region?: string | null
      paymentTermsDays?: number | null
    } | null
  }
  lines: Array<{
    id: number
    productName?: string | null
    productCode?: string | null
    unitsPerDozen: number
    batchNumber?: string | null
    sortColor?: string | null
    qty: number
    qtyReturned: number
    uom: string
    unitPrice: number
    lineTotal: number
    lineCost: number
    lineMargin: number
  }>
  returns: Array<{
    id: number
    returnNumber: string
    qty: number
    uom: string
    reason: string
    condition: string
    refundAmount: number
    businessDate: string | null
    batchNumber?: string | null
  }>
  payments: Array<{
    id: number
    entryType: string
    account: string
    amount: number
    paymentMethod?: string | null
    reference?: string | null
    notes?: string | null
    businessDate: string | null
    createdAt: string
    recordedBy?: string | null
  }>
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function methodLabel(method?: string | null) {
  if (method === 'CASH') return 'Cash'
  if (method === 'TRANSFER') return 'Bank transfer'
  if (method === 'POS') return 'POS'
  return method || '—'
}

function Fact({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'good' | 'bad'
}) {
  return (
    <div>
      <p className="text-[11px] font-medium text-zinc-500">{label}</p>
      <p
        className={`mt-0.5 text-sm font-semibold tabular-nums ${
          tone === 'bad'
            ? 'text-red-700'
            : tone === 'good'
              ? 'text-emerald-700'
              : 'text-zinc-900'
        }`}
      >
        {value}
      </p>
    </div>
  )
}

export function GroupSaleDetailPage() {
  const { orgId, saleId } = useParams()

  const q = useQuery({
    queryKey: ['group-sale-detail', orgId, saleId],
    enabled: Boolean(orgId && saleId),
    queryFn: async () => {
      const { data } = await api.get(`/group/sales/${orgId}/${encodeURIComponent(saleId!)}`)
      return data.data as GroupSaleDetailData
    },
  })

  const d = q.data
  const s = d?.sale
  const typeKey = String(s?.saleType || '').toUpperCase()
  const isTransfer = typeKey === 'SHOP_TRANSFER' || typeKey === 'TRANSFER'
  const unpaid = !isTransfer && Number(s?.balanceDue || 0) > 0.001
  const typeLabel = isTransfer
    ? 'Shop transfer'
    : typeKey === 'CASH'
      ? 'Cash sale'
      : typeKey === 'CREDIT'
        ? 'Credit sale'
        : typeKey === 'OPENING_BALANCE'
          ? 'Opening balance'
          : s?.saleType || 'Sale'

  return (
    <PageLayout
      title={s?.saleNumber || 'Sale'}
      description={
        s && d?.factory?.name
          ? `${d.factory.name} · ${s.customer?.name || 'Customer'} · ${typeLabel}`
          : undefined
      }
      back
      backTo="/group/sales"
      backLabel="Sales & balances"
      actions={
        s && !isTransfer ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5 whitespace-nowrap inline-flex items-center"
              asChild
            >
              <Link to={`/group/sales/${orgId}/${saleId}/invoice`}>
                <Printer className="size-3.5 shrink-0" />
                <span>Invoice</span>
              </Link>
            </Button>
            {s.amountPaid > 0.001 ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-3 text-xs font-semibold gap-1.5 whitespace-nowrap inline-flex items-center"
                asChild
              >
                <Link to={`/group/sales/${orgId}/${saleId}/receipt`}>
                  <Printer className="size-3.5 shrink-0" />
                  <span>Receipt</span>
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {q.isLoading ? (
        <p className="py-8 text-center text-xs text-zinc-500">Loading sale…</p>
      ) : q.isError || !s || !d ? (
        <Card>
          <p className="text-sm text-red-700">That sale could not be found.</p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          <Card className="!p-3 sm:!p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-zinc-500">
                  {d.factory.name} · {typeLabel}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900">
                  {s.customer?.name || 'Walk-in'}
                </p>
                {s.customer?.id ? (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="mt-1.5 h-7 px-2.5 text-[11px] font-semibold gap-1 border-zinc-200 text-zinc-700 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors"
                  >
                    <Link to={`/group/customers/${orgId}/${s.customer.id}`}>
                      <BookOpen className="size-3" />
                      {s.customer.customerType === 'DISTRIBUTOR' ? 'Open ledger' : 'View customer'}
                    </Link>
                  </Button>
                ) : null}
              </div>
              <div className="text-right text-xs text-zinc-600">
                <p>{formatBusinessDate(s.businessDate)}</p>
                <p className="mt-0.5">{s.recordedBy || '—'}</p>
              </div>
            </div>

            {isTransfer ? (
              <p className="mt-2.5 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] text-violet-800">
                Factory → shop stock issue — not a sale, no invoice or payment.
              </p>
            ) : (
              <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-2.5 sm:grid-cols-4">
                <Fact label="Total" value={money(s.totalAmount)} />
                <Fact label="Paid" value={money(s.amountPaid)} tone="good" />
                <Fact label="Balance" value={money(s.balanceDue)} tone={unpaid ? 'bad' : 'good'} />
                <Fact label="Margin" value={`${s.grossMarginPercent}%`} />
              </div>
            )}
          </Card>

          <div className={isTransfer ? 'space-y-3' : 'grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start'}>
            <div className={isTransfer ? '' : 'space-y-3 lg:col-span-7'}>
              <Card className="!p-3 sm:!p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold">
                    {isTransfer
                      ? 'Stock issued'
                      : typeKey === 'OPENING_BALANCE'
                        ? 'Opening balance'
                        : 'Goods'}
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    {d.lines.length > 0
                      ? `${d.lines.length} line${d.lines.length === 1 ? '' : 's'}`
                      : typeKey === 'OPENING_BALANCE'
                        ? 'Money balance only'
                        : 'No lines'}
                  </p>
                </div>
                <div className="mt-2 divide-y divide-zinc-100">
                  {d.lines.length === 0 && Number(s.totalAmount) > 0.001 ? (
                    <div className="flex items-start justify-between gap-2 py-1.5 text-xs">
                      <p className="min-w-0 font-medium text-zinc-900">
                        {typeKey === 'OPENING_BALANCE' ? 'Opening receivable' : 'Invoice balance'}
                      </p>
                      <p className="shrink-0 font-semibold tabular-nums">{money(s.totalAmount)}</p>
                    </div>
                  ) : null}
                  {d.lines.map((line) => (
                    <div key={line.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900">
                          {line.productName || line.sortColor || '—'}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {line.batchNumber ? `${line.batchNumber} · ` : ''}
                          {qtyDozenLabel(line.qty, line.uom, line.unitsPerDozen)}
                          {!isTransfer
                            ? ` · ${
                                isPieceUom(line.uom)
                                  ? `${money(dozenPriceFromUnit(line.unitPrice, perDozenOf(line.unitsPerDozen)))}/dz`
                                  : money(line.unitPrice)
                              }`
                            : ''}
                          {line.qtyReturned > 0
                            ? ` · ${qtyDozenLabel(line.qtyReturned, line.uom, line.unitsPerDozen)} returned`
                            : ''}
                        </p>
                      </div>
                      {!isTransfer ? (
                        <p className="shrink-0 font-semibold tabular-nums text-zinc-900">
                          {money(line.lineTotal)}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </Card>

              {!isTransfer && d.returns.length > 0 ? (
                <Card className="!p-3 sm:!p-3.5">
                  <h2 className="text-sm font-semibold">Returns ({d.returns.length})</h2>
                  <div className="mt-2 divide-y divide-zinc-100">
                    {d.returns.map((ret) => (
                      <div key={ret.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-zinc-900">
                            {ret.returnNumber} · {qtyDozenLabel(ret.qty, ret.uom)}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {formatBusinessDate(ret.businessDate)} · {ret.reason} ({ret.condition})
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums text-rose-700">
                          {money(ret.refundAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}
            </div>

            {!isTransfer ? (
              <div className="space-y-3 lg:col-span-5">
                <Card className="!p-3 sm:!p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold">Payments</h2>
                    <span className="text-[11px] text-zinc-500">{d.payments.length} recorded</span>
                  </div>
                  {d.payments.length === 0 ? (
                    <p className="mt-2 text-xs text-zinc-500">No payments recorded yet.</p>
                  ) : (
                    <div className="mt-2 divide-y divide-zinc-100">
                      {d.payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                          <div>
                            <p className="font-medium text-zinc-900">
                              {methodLabel(p.paymentMethod)}
                              {p.reference ? ` · ${p.reference}` : ''}
                            </p>
                            <p className="text-[11px] text-zinc-500">
                              {p.businessDate ? formatBusinessDate(p.businessDate) : formatDateTime(p.createdAt)}
                              {p.recordedBy ? ` · ${p.recordedBy}` : ''}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums text-emerald-700">
                            {money(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {(s.destination || s.vehicleNumber || s.driverName || s.notes) ? (
                  <Card className="!p-3 sm:!p-3.5">
                    <h2 className="text-sm font-semibold">Dispatch & notes</h2>
                    <div className="mt-2 space-y-1 text-xs text-zinc-600">
                      {s.destination ? <p>Destination: <span className="font-medium text-zinc-900">{s.destination}</span></p> : null}
                      {s.vehicleNumber ? <p>Vehicle: <span className="font-medium text-zinc-900">{s.vehicleNumber}</span></p> : null}
                      {s.driverName ? (
                        <p>
                          Driver: <span className="font-medium text-zinc-900">{s.driverName}</span>
                          {s.driverPhone ? ` (${s.driverPhone})` : ''}
                        </p>
                      ) : null}
                      {s.notes ? <p className="pt-1 text-zinc-500">{s.notes}</p> : null}
                    </div>
                  </Card>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </PageLayout>
  )
}
