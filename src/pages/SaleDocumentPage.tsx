import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Download, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/stores/auth-store'
import { downloadSaleDocumentImage } from '@/lib/invoiceImage'
import { dozenPriceFromUnit, isPieceUom, perDozenOf, qtyDozenLabel } from '@/lib/units'

type DocLine = {
  id: number
  batchNumber?: string | null
  productName: string | null
  sortColor?: string | null
  materialName?: string | null
  qty: number
  qtyReturned: number
  uom: string
  unitPrice: number
  unitsPerDozen?: number | null
  lineTotal: number
}

type DocPayment = {
  id: number | string
  amount: number
  paymentMethod: string | null
  receivedAt: string | null
  reference: string | null
  note: string | null
  recordedAt: string | null
  recordedBy: string | null
}

type DocSale = {
  saleNumber: string
  customer: {
    code?: string | null
    name: string
    phone: string | null
    customerType?: string | null
    address?: string | null
    contactPerson?: string | null
    region?: string | null
    paymentTermsDays?: number | null
  } | null
  saleType: string
  status: string
  businessDate: string | null
  subtotal: number
  discount: number
  transportCharge: number
  totalAmount: number
  amountPaid: number
  balanceDue: number
  paymentStatus: string
  vehicleNumber: string | null
  driverName: string | null
  driverPhone: string | null
  destination: string | null
  dispatchedAt: string | null
  soldBy: string | null
  lines: DocLine[]
  returns: { returnNumber: string; qty: number; uom: string; refundAmount: number }[]
  payments?: DocPayment[]
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function formatBusinessDate(raw?: string | null) {
  if (!raw) return '—'
  const s = String(raw).trim()
  let date: Date | null = null
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    date = new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
  } else if (/^\d{6}$/.test(s)) {
    date = new Date(2000 + Number(s.slice(0, 2)), Number(s.slice(2, 4)) - 1, Number(s.slice(4, 6)))
  }
  if (date && !Number.isNaN(date.getTime())) {
    return date.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }
  return raw
}

function formatWhen(raw?: string | null) {
  if (!raw) return '—'
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function methodLabel(method?: string | null) {
  if (method === 'CASH') return 'Cash'
  if (method === 'TRANSFER') return 'Bank transfer'
  if (method === 'POS') return 'POS'
  return method || 'On dispatch'
}

function statusLabel(sale: DocSale) {
  if (sale.balanceDue <= 0.001) return 'Paid'
  if (sale.amountPaid > 0.001) return 'Part paid'
  return 'Unpaid'
}

function paymentsForDocument(sale: DocSale): DocPayment[] {
  const listed = sale.payments || []
  const listedTotal = listed.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const gap = Number((sale.amountPaid - listedTotal).toFixed(2))
  if (gap > 0.001) {
    return [
      {
        id: 'dispatch',
        amount: gap,
        paymentMethod: sale.saleType === 'CASH' ? 'CASH' : null,
        receivedAt: sale.dispatchedAt,
        reference: null,
        note: 'Collected on dispatch',
        recordedAt: sale.dispatchedAt,
        recordedBy: sale.soldBy,
      },
      ...listed,
    ]
  }
  return listed
}

function lineGoodsLabel(line: DocLine) {
  if (line.productName && line.sortColor) {
    return `${line.productName} · ${line.sortColor}`
  }
  return line.productName || line.sortColor || line.materialName || '—'
}

function priceColumnLabel(lines: DocLine[]) {
  if (!lines.length) return 'Unit price'
  const uoms = lines.filter((l) => l.uom !== 'lot').map((l) => String(l.uom || '').toLowerCase())
  if (!uoms.length) return 'Unit price'
  if (uoms.every((u) => isPieceUom(u))) return 'Price / dz'
  if (uoms.every((u) => u === 'kg')) return 'Price / kg'
  return 'Unit price'
}

function formatLinePrice(line: DocLine) {
  if (line.uom === 'lot') return money(line.unitPrice)
  if (isPieceUom(line.uom)) {
    return `${money(dozenPriceFromUnit(line.unitPrice, perDozenOf(line.unitsPerDozen)))}/dz`
  }
  if (String(line.uom || '').toLowerCase() === 'kg') {
    return `${money(line.unitPrice)}/kg`
  }
  return money(line.unitPrice)
}

function FactoryMark() {
  const user = useAuthStore((s) => s.user)
  const orgName = user?.organization?.name || 'Factory'
  const meta = [user?.organization?.currency || 'NGN', user?.organization?.timezone || 'Africa/Lagos']
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
      <BrandMark size={56} className="size-8 sm:size-14" />
      <div className="min-w-0">
        <p className="text-xs font-semibold leading-tight tracking-tight sm:text-xl">{orgName}</p>
        <p className="mt-0.5 text-[9px] text-zinc-600 sm:text-sm">{meta}</p>
      </div>
    </div>
  )
}

function SaleDocument({ kind }: { kind: 'invoice' | 'receipt' }) {
  const { saleNumber } = useParams()
  const [params] = useSearchParams()
  const paymentId = params.get('p')
  const user = useAuthStore((s) => s.user)
  const [savingImage, setSavingImage] = useState(false)

  const sale = useQuery({
    queryKey: ['sale', saleNumber],
    queryFn: async () => {
      const { data } = await api.get(`/sales/${saleNumber}`)
      return data.data as DocSale
    },
  })

  const s = sale.data
  const title = s
    ? kind === 'invoice'
      ? `Invoice ${s.saleNumber}`
      : `Receipt ${s.saleNumber}`
    : kind === 'invoice'
      ? 'Invoice'
      : 'Receipt'

  useEffect(() => {
    const previous = document.title
    document.title = title
    return () => {
      document.title = previous
    }
  }, [title])

  if (sale.isLoading) {
    return <p className="p-8 text-sm text-zinc-800">Loading {kind}…</p>
  }

  if (sale.isError || !s) {
    return (
      <div className="p-8">
        <p className="text-sm text-red-700">That sale could not be found.</p>
        <Link className="dgn-btn dgn-btn-secondary mt-4" to="/sales">
          Back to sales
        </Link>
      </div>
    )
  }

  const collected = paymentsForDocument(s)
  const focused = paymentId ? collected.find((row) => String(row.id) === paymentId) : null
  const receiptRows = kind === 'receipt' ? (focused ? [focused] : collected) : collected
  const typeKey = String(s.saleType || '').toUpperCase()
  const isOpening = typeKey === 'OPENING_BALANCE'
  const saleKind =
    typeKey === 'CASH'
      ? 'Cash sale'
      : typeKey === 'OPENING_BALANCE'
        ? 'Opening balance'
        : 'Credit sale'
  // Opening balances are money-only (no product lines). Mirror that on the invoice.
  const invoiceLines: DocLine[] =
    (s.lines || []).length > 0
      ? s.lines
      : Number(s.totalAmount) > 0.001
        ? [
            {
              id: 0,
              batchNumber: null,
              productName: isOpening ? 'Opening receivable' : 'Invoice balance',
              qty: 1,
              qtyReturned: 0,
              uom: 'lot',
              unitPrice: Number(s.totalAmount),
              unitsPerDozen: null,
              lineTotal: Number(s.totalAmount),
            },
          ]
        : []

  const priceHeader = priceColumnLabel(invoiceLines)
  const orgName = user?.organization?.name || 'Factory'
  const orgMeta = [user?.organization?.currency || 'NGN', user?.organization?.timezone || 'Africa/Lagos']
    .filter(Boolean)
    .join(' · ')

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
        factoryName: orgName,
        factoryMeta: orgMeta,
        logoSrc: user?.organization?.logoUrl || null,
        saleNumber: s.saleNumber,
        dateLabel: formatBusinessDate(s.businessDate),
        statusLine: `${saleKind} · ${statusLabel(s)}`,
        customerName: s.customer?.name || '—',
        customerDetails,
        recordedBy: s.soldBy || '—',
        priceColHeader: priceHeader,
        lines: invoiceLines.map((line) => ({
          goods: lineGoodsLabel(line),
          subtext:
            line.qtyReturned > 0
              ? `${qtyDozenLabel(line.qtyReturned, line.uom, line.unitsPerDozen)} returned`
              : null,
          qty:
            line.uom === 'lot'
              ? '1'
              : qtyDozenLabel(line.qty, line.uom, line.unitsPerDozen),
          unitPrice: formatLinePrice(line),
          lineTotal: money(line.lineTotal),
        })),
        payments: receiptRows.map((row) => ({
          when: formatWhen(row.receivedAt || row.recordedAt),
          how: methodLabel(row.paymentMethod),
          reference: row.reference || row.note || '—',
          amount: money(row.amount),
        })),
        focusedPayment: Boolean(focused),
        subtotalLabel: money(s.subtotal),
        discountLabel: `− ${money(s.discount)}`,
        totalLabel: money(s.totalAmount),
        paidLabel: money(s.amountPaid),
        balanceDueLabel: money(s.balanceDue),
        isBalanceDue: s.balanceDue > 0.001,
        returnsNote:
          s.returns.length > 0 && kind === 'invoice'
            ? `Returns recorded on this invoice: ${s.returns.length}. Totals above are after refunds.`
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
          <Link to={window.location.pathname.startsWith('/pellet-sales') ? `/pellet-sales/${s.saleNumber}` : `/sales/${s.saleNumber}`}>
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
          <FactoryMark />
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
            <p className="mt-0.5 text-[10px] text-zinc-800 sm:mt-1 sm:text-sm">
              Date: {formatBusinessDate(s.businessDate)}
            </p>
            <p className="text-[10px] text-zinc-800 sm:text-sm">Recorded by: {s.soldBy || '—'}</p>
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
                      {lineGoodsLabel(line)}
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
                      {formatLinePrice(line)}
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
                {focused ? 'This payment' : 'Payments received'}
              </p>
              {receiptRows.length === 0 ? (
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
                    {receiptRows.map((row) => (
                      <tr key={String(row.id)} className="border-b border-zinc-200">
                        <td className="py-1.5 pr-2 whitespace-nowrap sm:py-2.5 sm:pr-3">
                          {formatWhen(row.receivedAt || row.recordedAt)}
                        </td>
                        <td className="py-1.5 pr-2 sm:py-2.5 sm:pr-3">{methodLabel(row.paymentMethod)}</td>
                        <td className="py-1.5 pr-2 font-mono text-[9px] sm:py-2.5 sm:pr-3 sm:text-xs">
                          {row.reference || row.note || '—'}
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

        {s.returns.length > 0 && kind === 'invoice' && (
          <p className="mt-4 text-[10px] text-zinc-600 sm:mt-6 sm:text-xs">
            Returns recorded on this invoice: {s.returns.length}. Totals above are after refunds.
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

export function SaleInvoicePage() {
  return <SaleDocument kind="invoice" />
}

export function SaleReceiptPage() {
  return <SaleDocument kind="receipt" />
}
