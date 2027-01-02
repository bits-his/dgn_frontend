import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Download, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'
import { formatBusinessDate, formatDateTime } from '@/lib/dates'
import { downloadSaleDocumentImage } from '@/lib/invoiceImage'
import { dozenPriceFromUnit, isPieceUom, perDozenOf, qtyDozenLabel } from '@/lib/units'

type DocPayload = {
  factory: {
    id: number
    name: string
    logoUrl?: string | null
    currency?: string | null
    timezone?: string | null
  }
  sale: {
    id: number
    saleNumber: string
    saleType: string
    businessDate: string | null
    subtotal: number
    discount: number
    totalAmount: number
    amountPaid: number
    balanceDue: number
    dispatchedAt?: string | null
    recordedBy?: string | null
    customer?: {
      code?: string | null
      name: string
      phone?: string | null
      address?: string | null
      contactPerson?: string | null
      region?: string | null
      paymentTermsDays?: number | null
    } | null
  }
  lines: Array<{
    id: number
    batchNumber?: string | null
    productName?: string | null
    sortColor?: string | null
    materialName?: string | null
    qty: number
    qtyReturned: number
    uom: string
    unitPrice: number
    unitsPerDozen: number
    lineTotal: number
  }>
  returns: Array<{
    id: number
    returnNumber: string
    qty: number
    uom: string
    refundAmount: number
  }>
  payments: Array<{
    id: number | string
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
  return method || 'On dispatch'
}

function statusLabel(sale: DocPayload['sale']) {
  if (sale.balanceDue <= 0.001) return 'Paid'
  if (sale.amountPaid > 0.001) return 'Part paid'
  return 'Unpaid'
}

function DocRow({
  label,
  value,
  strong,
  tone,
}: {
  label: string
  value: string
  strong?: boolean
  tone?: 'due' | 'paid'
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-zinc-600">{label}</span>
      <span
        className={
          (strong ? 'font-semibold ' : '') +
          (tone === 'due' ? 'text-red-700' : tone === 'paid' ? 'text-teal-800' : '')
        }
      >
        {value}
      </span>
    </div>
  )
}

function groupLineGoodsLabel(line: DocPayload['lines'][number]) {
  if (line.productName && line.sortColor) {
    return `${line.productName} · ${line.sortColor}`
  }
  return line.productName || line.sortColor || line.materialName || '—'
}

function groupPriceColLabel(lines: DocPayload['lines']) {
  if (!lines.length) return 'Unit price'
  const uoms = lines.filter((l) => l.uom !== 'lot').map((l) => String(l.uom || '').toLowerCase())
  if (!uoms.length) return 'Unit price'
  if (uoms.every((u) => isPieceUom(u))) return 'Price / dz'
  if (uoms.every((u) => u === 'kg')) return 'Price / kg'
  return 'Unit price'
}

function formatGroupLinePrice(line: DocPayload['lines'][number]) {
  if (line.uom === 'lot') return money(line.unitPrice)
  if (isPieceUom(line.uom)) {
    return `${money(dozenPriceFromUnit(line.unitPrice, perDozenOf(line.unitsPerDozen)))}/dz`
  }
  if (String(line.uom || '').toLowerCase() === 'kg') {
    return `${money(line.unitPrice)}/kg`
  }
  return money(line.unitPrice)
}

function GroupSaleDocument({ kind }: { kind: 'invoice' | 'receipt' }) {
  const { orgId, saleId } = useParams()
  const [savingImage, setSavingImage] = useState(false)

  const q = useQuery({
    queryKey: ['group-sale-detail', orgId, saleId],
    enabled: Boolean(orgId && saleId),
    queryFn: async () => {
      const { data } = await api.get(`/group/sales/${orgId}/${encodeURIComponent(saleId!)}`)
      return data.data as DocPayload
    },
  })

  const d = q.data
  const s = d?.sale
  const title = s
    ? kind === 'invoice'
      ? `Invoice ${s.saleNumber}`
      : `Receipt ${s.saleNumber}`
    : kind === 'invoice'
      ? 'Invoice'
      : 'Receipt'

  useEffect(() => {
    const prev = document.title
    document.title = title
    return () => {
      document.title = prev
    }
  }, [title])

  if (q.isLoading) {
    return <p className="p-8 text-sm text-zinc-800">Loading {kind}…</p>
  }

  if (q.isError || !s || !d) {
    return (
      <div className="p-8">
        <p className="text-sm text-red-700">That sale could not be found.</p>
        <Link className="dgn-btn dgn-btn-secondary mt-4" to="/group/sales">
          Back to sales
        </Link>
      </div>
    )
  }

  const listed = d.payments || []
  const listedTotal = listed.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const gap = Number((s.amountPaid - listedTotal).toFixed(2))
  const collected =
    gap > 0.001
      ? [
          {
            id: 'dispatch',
            amount: gap,
            paymentMethod: s.saleType === 'CASH' ? 'CASH' : null,
            reference: null,
            notes: 'Collected on dispatch',
            businessDate: s.businessDate,
            createdAt: s.dispatchedAt || '',
            recordedBy: s.recordedBy,
          },
          ...listed,
        ]
      : listed

  const typeKey = String(s.saleType || '').toUpperCase()
  const isOpening = typeKey === 'OPENING_BALANCE'
  const saleKind =
    typeKey === 'CASH'
      ? 'Cash sale'
      : isOpening
        ? 'Opening balance'
        : 'Credit sale'

  const invoiceLines =
    (d.lines || []).length > 0
      ? d.lines
      : Number(s.totalAmount) > 0.001
        ? [
            {
              id: 0,
              batchNumber: null,
              productName: isOpening ? 'Opening receivable' : 'Invoice balance',
              sortColor: null,
              qty: 1,
              qtyReturned: 0,
              uom: 'lot',
              unitPrice: Number(s.totalAmount),
              unitsPerDozen: 12,
              lineTotal: Number(s.totalAmount),
            },
          ]
        : []

  const meta = [d.factory.currency || 'NGN', d.factory.timezone || 'Africa/Lagos']
    .filter(Boolean)
    .join(' · ')
  const priceHeader = groupPriceColLabel(invoiceLines)

  const handleSaveImage = async () => {
    setSavingImage(true)
    try {
      const customerDetails = [
        s.customer?.contactPerson || null,
        s.customer?.phone || null,
        s.customer?.address || null,
        s.customer?.region || null,
        s.saleType !== 'CASH' && s.customer?.paymentTermsDays
          ? `Payment terms: ${s.customer.paymentTermsDays} days`
          : null,
      ].filter(Boolean) as string[]

      await downloadSaleDocumentImage({
        kind,
        factoryName: d.factory.name,
        factoryMeta: meta,
        logoSrc: d.factory.logoUrl || null,
        saleNumber: s.saleNumber,
        dateLabel: formatBusinessDate(s.businessDate),
        statusLine: `${saleKind} · ${statusLabel(s)}`,
        customerName: s.customer?.name || '—',
        customerDetails,
        recordedBy: s.recordedBy || '—',
        priceColHeader: priceHeader,
        lines: invoiceLines.map((line) => ({
          goods: groupLineGoodsLabel(line),
          subtext:
            line.qtyReturned > 0
              ? `${qtyDozenLabel(line.qtyReturned, line.uom, line.unitsPerDozen)} returned`
              : null,
          qty:
            line.uom === 'lot'
              ? '1'
              : qtyDozenLabel(line.qty, line.uom, line.unitsPerDozen),
          unitPrice: formatGroupLinePrice(line),
          lineTotal: money(line.lineTotal),
        })),
        payments: collected.map((row) => ({
          when: row.businessDate
            ? formatBusinessDate(row.businessDate)
            : formatDateTime(row.createdAt),
          how: methodLabel(row.paymentMethod),
          reference: row.reference || row.notes || '—',
          amount: money(row.amount),
        })),
        subtotalLabel: money(s.subtotal),
        discountLabel: `− ${money(s.discount)}`,
        totalLabel: money(s.totalAmount),
        paidLabel: money(s.amountPaid),
        balanceDueLabel: money(s.balanceDue),
        isBalanceDue: s.balanceDue > 0.001,
        returnsNote:
          d.returns.length > 0 && kind === 'invoice'
            ? `Returns recorded on this invoice: ${d.returns.length}. Totals above are after refunds.`
            : null,
      })
    } finally {
      setSavingImage(false)
    }
  }

  return (
    <div className="bg-[var(--bg)] px-2.5 py-3 sm:px-6 sm:py-4 print:bg-white print:p-0">
      <div className="dgn-print-hide mx-auto flex max-w-[210mm] items-center justify-between gap-2 pb-3 sm:pb-4">
        <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs font-semibold gap-1.5" asChild>
          <Link to={`/group/sales/${orgId}/${saleId}`}>
            <ArrowLeft className="size-3.5" /> Back to sale
          </Link>
        </Button>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5 text-xs font-semibold gap-1.5 bg-white"
            disabled={savingImage}
            onClick={handleSaveImage}
          >
            <Download className="size-3.5" /> {savingImage ? 'Saving…' : 'Save image'}
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 px-2.5 text-xs font-semibold gap-1.5"
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" /> Print
          </Button>
        </div>
      </div>

      <article className="dgn-doc mx-auto mb-8 max-w-[210mm] rounded-xl border border-zinc-200/80 bg-white shadow-xs print:mb-0 print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <header className="flex items-start justify-between gap-3 border-b border-zinc-300 pb-3 sm:gap-6 sm:pb-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <BrandMark size={56} className="size-8 sm:size-14" src={d.factory.logoUrl} alt={d.factory.name} />
            <div className="min-w-0">
              <p className="text-xs font-semibold leading-tight tracking-tight sm:text-xl">{d.factory.name}</p>
              <p className="mt-0.5 text-[9px] text-zinc-600 sm:text-sm">{meta}</p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-500 sm:text-[11px]">
              {kind === 'invoice' ? 'Invoice' : 'Payment receipt'}
            </p>
            <p className="mt-0.5 font-mono text-xs font-semibold sm:mt-1 sm:text-lg">{s.saleNumber}</p>
            <p className="mt-0.5 text-[10px] text-zinc-700 sm:mt-1 sm:text-sm">{formatBusinessDate(s.businessDate)}</p>
            <p className="mt-0.5 text-[10px] font-semibold sm:mt-1 sm:text-sm">
              {saleKind} · {statusLabel(s)}
            </p>
          </div>
        </header>

        <section className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-6">
          <div className="min-w-0">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-500 sm:text-[11px]">
              Bill to
            </p>
            <p className="mt-0.5 text-[11px] font-semibold leading-snug sm:mt-1 sm:text-base">{s.customer?.name || '—'}</p>
            {s.customer?.contactPerson && (
              <p className="mt-0.5 text-[10px] text-zinc-700 sm:mt-1 sm:text-sm">{s.customer.contactPerson}</p>
            )}
            {s.customer?.phone && <p className="text-[10px] text-zinc-700 sm:text-sm">{s.customer.phone}</p>}
            {s.customer?.address && <p className="text-[10px] text-zinc-700 sm:text-sm">{s.customer.address}</p>}
            {s.customer?.region && <p className="text-[10px] text-zinc-700 sm:text-sm">{s.customer.region}</p>}
            {s.saleType !== 'CASH' && s.customer?.paymentTermsDays ? (
              <p className="mt-1 text-[10px] text-zinc-700 sm:mt-2 sm:text-sm">
                Payment terms: {s.customer.paymentTermsDays} days
              </p>
            ) : null}
          </div>
          <div className="min-w-0">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-500 sm:text-[11px]">
              {kind === 'invoice' ? 'Invoice' : 'Receipt'}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-800 sm:mt-1 sm:text-sm">Date: {formatBusinessDate(s.businessDate)}</p>
            <p className="text-[10px] text-zinc-800 sm:text-sm">Recorded by: {s.recordedBy || '—'}</p>
          </div>
        </section>

        <section className="mt-5 sm:mt-8">
          {kind === 'invoice' ? (
            <table className="w-full text-left text-[10px] sm:text-sm">
              <thead>
                <tr className="border-y border-zinc-300 text-[9px] uppercase tracking-wide text-zinc-500 sm:text-[11px]">
                  <th className="py-1.5 pr-2 sm:py-2 sm:pr-3">#</th>
                  <th className="py-1.5 pr-2 sm:py-2 sm:pr-3">Goods</th>
                  <th className="py-1.5 pr-2 text-right sm:py-2 sm:pr-3">Qty</th>
                  <th className="py-1.5 pr-2 text-right sm:py-2 sm:pr-3">{priceHeader}</th>
                  <th className="py-1.5 text-right sm:py-2">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoiceLines.map((line, index) => (
                  <tr key={line.id || `syn-${index}`} className="border-b border-zinc-200">
                    <td className="py-1.5 pr-2 text-zinc-500 sm:py-2.5 sm:pr-3">{index + 1}</td>
                    <td className="py-1.5 pr-2 font-medium text-zinc-900 sm:py-2.5 sm:pr-3">
                      {groupLineGoodsLabel(line)}
                      {line.qtyReturned > 0 && (
                        <span className="block text-[9px] font-normal text-zinc-600 sm:text-xs">
                          {qtyDozenLabel(line.qtyReturned, line.uom, line.unitsPerDozen)} returned
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 pr-2 text-right whitespace-nowrap text-zinc-900 sm:py-2.5 sm:pr-3">
                      {line.uom === 'lot'
                        ? '1'
                        : qtyDozenLabel(line.qty, line.uom, line.unitsPerDozen)}
                    </td>
                    <td className="py-1.5 pr-2 text-right whitespace-nowrap text-zinc-900 sm:py-2.5 sm:pr-3">
                      {formatGroupLinePrice(line)}
                    </td>
                    <td className="py-1.5 text-right whitespace-nowrap font-semibold text-zinc-900 sm:py-2.5">
                      {money(line.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <>
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-500 sm:text-[11px]">
                Payments received
              </p>
              {collected.length === 0 ? (
                <p className="mt-2 text-[11px] text-zinc-700 sm:mt-3 sm:text-sm">No payments recorded on this sale yet.</p>
              ) : (
                <table className="mt-2 w-full text-left text-[10px] sm:mt-3 sm:text-sm">
                  <thead>
                    <tr className="border-y border-zinc-300 text-[9px] uppercase tracking-wide text-zinc-500 sm:text-[11px]">
                      <th className="py-1.5 pr-2 sm:py-2 sm:pr-3">When</th>
                      <th className="py-1.5 pr-2 sm:py-2 sm:pr-3">How</th>
                      <th className="py-1.5 pr-2 sm:py-2 sm:pr-3">Reference</th>
                      <th className="py-1.5 text-right sm:py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {collected.map((row) => (
                      <tr key={String(row.id)} className="border-b border-zinc-200">
                        <td className="py-1.5 pr-2 whitespace-nowrap sm:py-2.5 sm:pr-3">
                          {row.businessDate
                            ? formatBusinessDate(row.businessDate)
                            : formatDateTime(row.createdAt)}
                        </td>
                        <td className="py-1.5 pr-2 sm:py-2.5 sm:pr-3">{methodLabel(row.paymentMethod)}</td>
                        <td className="py-1.5 pr-2 font-mono text-[9px] sm:py-2.5 sm:pr-3 sm:text-xs">
                          {row.reference || row.notes || '—'}
                        </td>
                        <td className="py-1.5 text-right font-semibold sm:py-2.5">{money(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </section>

        <section className="mt-4 ml-auto w-[64%] space-y-1 text-[10px] sm:mt-6 sm:w-full sm:max-w-xs sm:space-y-1.5 sm:text-sm">
          {kind === 'invoice' && (
            <>
              <DocRow label="Goods value" value={money(s.subtotal)} />
              <DocRow label="Discount" value={`− ${money(s.discount)}`} />
            </>
          )}
          <DocRow label="Invoice total" value={money(s.totalAmount)} strong />
          <DocRow label="Amount received" value={money(s.amountPaid)} />
          <DocRow
            label="Balance due"
            value={money(s.balanceDue)}
            strong
            tone={s.balanceDue > 0.001 ? 'due' : 'paid'}
          />
        </section>

        {d.returns.length > 0 && kind === 'invoice' && (
          <p className="mt-4 text-[10px] text-zinc-600 sm:mt-6 sm:text-xs">
            Returns recorded on this invoice: {d.returns.length}. Totals above are after refunds.
          </p>
        )}

        <footer className="mt-7 grid grid-cols-2 gap-4 sm:mt-10 sm:gap-10">
          <div className="border-t border-zinc-400 pt-1.5 text-[10px] text-zinc-700 sm:pt-2 sm:text-sm">
            Received by / cashier
          </div>
          <div className="border-t border-zinc-400 pt-1.5 text-[10px] text-zinc-700 sm:pt-2 sm:text-sm">
            Customer / driver
          </div>
        </footer>
        <p className="mt-5 text-[9px] text-zinc-500 sm:mt-8 sm:text-xs">
          Please check quantity and condition. Balance on credit sales is due per the terms above.
        </p>
      </article>
    </div>
  )
}

export function GroupSaleInvoicePage() {
  return <GroupSaleDocument kind="invoice" />
}

export function GroupSaleReceiptPage() {
  return <GroupSaleDocument kind="receipt" />
}
