import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Download, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { BrandMark } from '@/components/BrandMark'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { downloadSaleDocumentImage } from '@/lib/invoiceImage'
import { boughtAsLabel } from '@/lib/materialLabels'
import { formatBusinessDate } from '@/lib/dates'

type ScrapReceiptDoc = {
  id: number
  batchId: number
  receivedAt: string
  inboundForm: 'RAW' | 'CRUSHED' | 'RECYCLED' | string
  sourceLocation?: string | null
  grossWeight: number | string
  tareWeight: number | string
  wasteWeight?: number | string
  netWeight: number | string
  pricePerKg: number | string
  purchaseCost: number | string
  transportCost?: number | string
  loadingCost?: number | string
  unloadingCost?: number | string
  scaleCost?: number | string
  netBagCost?: number | string
  sortingPricePerKg?: number | string
  sortingCost?: number | string
  supervisorPricePerKg?: number | string
  supervisorCost?: number | string
  otherCost?: number | string
  totalInboundCost?: number | string
  costPerKg?: number | string
  boughtByName?: string | null
  contaminationLevel?: string | null
  vehicleInfo?: string | null
  transporterName?: string | null
  gradesPending?: boolean
  wastePending?: boolean
  batch?: {
    id: number
    batchNumber: string
    batchType?: string
    businessDate?: string | null
    createdBy?: { id: number; firstname?: string; lastname?: string } | null
  } | null
  supplier?: { id: number; name: string; phone?: string | null } | null
  material?: { id: number; name: string } | null
  receivingEmployee?: { id: number; firstname?: string; lastname?: string } | null
  priceLines?: Array<{
    id: number
    label?: string | null
    colorCode?: string | null
    weightKg: number | string
    pricePerKg: number | string
    lineTotal: number | string
  }>
  colorLines?: Array<{ id?: number; color: string; qtyKg: number }>
}

function money(n: number | string | null | undefined) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function kg(n: number | string | null | undefined) {
  return `${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`
}

export function ScrapReceiptDocumentPage() {
  const { id } = useParams<{ id: string }>()
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const [savingImage, setSavingImage] = useState(false)

  const receiptQuery = useQuery({
    queryKey: ['scrap-receipt', orgId, id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/receiving/scrap/${id}`)
      return data.data as ScrapReceiptDoc
    },
  })

  const r = receiptQuery.data
  const batchNumber = r?.batch?.batchNumber || (id ? `REC-${id}` : 'Report')

  useEffect(() => {
    const prev = document.title
    document.title = `Scrap Purchase ${batchNumber}`
    return () => {
      document.title = prev
    }
  }, [batchNumber])

  if (receiptQuery.isLoading) {
    return (
      <PageLayout title="Scrap Purchase Summary" back backTo="/receiving" backLabel="Scrap buying">
        <p className="text-sm text-zinc-500">Loading purchase summary…</p>
      </PageLayout>
    )
  }

  if (receiptQuery.isError || !r) {
    return (
      <PageLayout title="Scrap Purchase Summary" back backTo="/receiving" backLabel="Scrap buying">
        <p className="text-sm text-red-700">That scrap purchase could not be found.</p>
      </PageLayout>
    )
  }

  const orgName = user?.organization?.name || 'Factory'
  const orgMeta = [user?.organization?.currency || 'NGN', user?.organization?.timezone || 'Africa/Lagos']
    .filter(Boolean)
    .join(' · ')

  const purchaseCost = Number(r.purchaseCost || 0)
  const extraSpendTotal = +(
    Number(r.transportCost || 0) +
    Number(r.loadingCost || 0) +
    Number(r.unloadingCost || 0) +
    Number(r.scaleCost || 0) +
    Number(r.netBagCost || 0) +
    Number(r.sortingCost || 0) +
    Number(r.supervisorCost || 0) +
    Number(r.otherCost || 0)
  ).toFixed(2)
  const totalCost = Number(r.totalInboundCost ?? +(purchaseCost + extraSpendTotal).toFixed(2))
  const netWeight = Number(r.netWeight || 0)
  const wasteWeight = Number(r.wasteWeight || 0)
  const effectivePerKg =
    Number(r.costPerKg || 0) > 0
      ? Number(r.costPerKg)
      : netWeight > 0
        ? +(totalCost / netWeight).toFixed(2)
        : 0

  const recordedBy =
    r.boughtByName ||
    (r.receivingEmployee
      ? `${r.receivingEmployee.firstname || ''} ${r.receivingEmployee.lastname || ''}`.trim()
      : null) ||
    (r.batch?.createdBy
      ? `${r.batch.createdBy.firstname || ''} ${r.batch.createdBy.lastname || ''}`.trim()
      : null) ||
    '—'

  const priceLines = r.priceLines || []
  const expenseItems = [
    { label: 'Transport', amount: Number(r.transportCost || 0) },
    { label: 'Loading', amount: Number(r.loadingCost || 0) },
    { label: 'Unloading', amount: Number(r.unloadingCost || 0) },
    { label: 'Scale fee', amount: Number(r.scaleCost || 0) },
    { label: 'Net bags', amount: Number(r.netBagCost || 0) },
    { label: 'Sorting', amount: Number(r.sortingCost || 0) },
    { label: 'Supervisor', amount: Number(r.supervisorCost || 0) },
    { label: 'Other', amount: Number(r.otherCost || 0) },
  ].filter((item) => item.amount > 0.001)

  const dateLabel = r.batch?.businessDate
    ? formatBusinessDate(r.batch.businessDate)
    : formatBusinessDate(r.receivedAt)

  const handleSaveImage = async () => {
    setSavingImage(true)
    try {
      await downloadSaleDocumentImage({
        kind: 'receipt',
        factoryName: orgName,
        factoryMeta: orgMeta,
        logoSrc: user?.organization?.logoUrl || null,
        saleNumber: r.supplier?.name || dateLabel,
        dateLabel,
        statusLine: `Scrap purchase · ${kg(netWeight)} net`,
        customerName: r.supplier?.name || 'Supplier not stated',
        customerDetails: [
          r.sourceLocation ? `Origin: ${r.sourceLocation}` : null,
          r.vehicleInfo ? `Vehicle: ${r.vehicleInfo}` : null,
          r.transporterName ? `Driver: ${r.transporterName}` : null,
        ].filter(Boolean) as string[],
        recordedBy,
        priceColHeader: 'Rate',
        lines: [
          ...(priceLines.length > 0
            ? priceLines.map((pl) => ({
                goods: `${r.material?.name || 'Scrap'} · ${pl.label || pl.colorCode || 'Grade'}`,
                subtext: boughtAsLabel(r.inboundForm),
                qty: kg(pl.weightKg),
                unitPrice: `${money(pl.pricePerKg)}/kg`,
                lineTotal: money(pl.lineTotal),
              }))
            : [
                {
                  goods: r.material?.name || 'Scrap Material',
                  subtext: boughtAsLabel(r.inboundForm),
                  qty: kg(netWeight),
                  unitPrice: Number(r.pricePerKg || 0) > 0 ? `${money(r.pricePerKg)}/kg` : '—',
                  lineTotal: money(purchaseCost),
                },
              ]),
          ...expenseItems.map((ex) => ({
            goods: ex.label,
            subtext: 'Buying expense',
            qty: '—',
            unitPrice: '—',
            lineTotal: money(ex.amount),
          })),
        ],
        payments: [],
        subtotalLabel: purchaseCost > 0 ? money(purchaseCost) : undefined,
        totalLabel: money(totalCost),
        paidLabel: money(purchaseCost),
        balanceDueLabel: money(extraSpendTotal),
        isBalanceDue: false,
        returnsNote:
          netWeight > 0
            ? `Landed cost: ${money(effectivePerKg)}/kg${wasteWeight > 0 ? ` · Waste ${kg(wasteWeight)}` : ''}`
            : null,
      })
    } finally {
      setSavingImage(false)
    }
  }

  return (
    <PageLayout
      title={r.supplier?.name || 'Scrap Purchase Summary'}
      description={`${dateLabel} · ${r.material?.name || 'Scrap'} (${boughtAsLabel(r.inboundForm)}) · Bought by ${recordedBy}`}
      back
      backTo="/receiving"
      backLabel="Scrap buying"
      printHideHeader
      className="print:bg-white print:p-0"
      cardClassName="print:border-0 print:bg-white print:shadow-none"
      contentClassName="print:p-0"
      actions={
        <div className="dgn-print-hide flex items-center gap-1.5">
          <Button variant="outline" size="sm" className="h-8 text-xs font-medium" asChild>
            <Link to={`/batches/${encodeURIComponent(batchNumber)}`}>View batch</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs font-medium"
            disabled={savingImage}
            onClick={handleSaveImage}
          >
            <Download className="size-3.5" />
            <span>{savingImage ? 'Saving…' : 'Save image'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 px-3 text-xs font-semibold"
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" />
            <span>Print</span>
          </Button>
        </div>
      }
    >
      <div className="mx-auto max-w-2xl space-y-4 print:max-w-none print:space-y-3">
        {/* Print-only statement header */}
        <header className="hidden print:flex items-start justify-between gap-4 border-b border-zinc-400 pb-3">
          <div className="flex items-center gap-2.5">
            <BrandMark size={40} className="size-10 shrink-0" />
            <div>
              <p className="text-base font-bold text-zinc-900">{orgName}</p>
              <p className="text-[11px] text-zinc-600">{orgMeta}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Scrap Purchase Summary
            </p>
            <p className="text-sm font-bold text-zinc-900">{r.supplier?.name || 'Walk-in supplier'}</p>
            <p className="text-[11px] text-zinc-600">{dateLabel}</p>
          </div>
        </header>

        {/* Clean 4-column summary strip (minimal borders) */}
        <div className="grid grid-cols-2 divide-x divide-y divide-zinc-100 rounded-lg bg-white py-1 sm:grid-cols-4 sm:divide-y-0 print:divide-zinc-200 print:border-b print:border-zinc-300 print:rounded-none print:pb-3">
          <div className="px-3 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Net weight</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700 print:text-black">{kg(netWeight)}</p>
            {wasteWeight > 0 ? <p className="text-[10px] text-zinc-500">Waste {kg(wasteWeight)}</p> : null}
          </div>
          <div className="px-3 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Material buy</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">{money(purchaseCost)}</p>
          </div>
          <div className="px-3 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Buying expenses</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">{money(extraSpendTotal)}</p>
          </div>
          <div className="px-3 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Total spend</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-zinc-900">{money(totalCost)}</p>
            <p className="text-[10px] text-zinc-500">{money(effectivePerKg)}/kg landed</p>
          </div>
        </div>

        {/* Flat lot details (no outer borders) */}
        <dl className="grid grid-cols-2 gap-x-6 divide-y divide-zinc-100 rounded-lg bg-white px-3 text-xs sm:grid-cols-4 sm:divide-y-0 sm:py-2 print:rounded-none print:px-0">
          <div className="py-1.5 sm:py-0">
            <dt className="text-[10px] uppercase tracking-wide text-zinc-400 print:text-zinc-600">Supplier</dt>
            <dd className="mt-0.5 font-semibold text-zinc-900">{r.supplier?.name || 'Walk-in'}</dd>
          </div>
          <div className="py-1.5 sm:py-0">
            <dt className="text-[10px] uppercase tracking-wide text-zinc-400 print:text-zinc-600">Material</dt>
            <dd className="mt-0.5 font-semibold text-zinc-900">
              {r.material?.name || 'Scrap'} ({boughtAsLabel(r.inboundForm)})
            </dd>
          </div>
          <div className="py-1.5 sm:py-0">
            <dt className="text-[10px] uppercase tracking-wide text-zinc-400 print:text-zinc-600">Gross / Tare</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-zinc-800">
              {kg(r.grossWeight)} / {kg(r.tareWeight)}
            </dd>
          </div>
          <div className="py-1.5 sm:py-0">
            <dt className="text-[10px] uppercase tracking-wide text-zinc-400 print:text-zinc-600">Recorded by</dt>
            <dd className="mt-0.5 font-medium text-zinc-800">{recordedBy}</dd>
          </div>
          {r.sourceLocation || r.vehicleInfo || r.transporterName ? (
            <div className="col-span-2 py-1.5 sm:col-span-4 sm:pt-2 text-[11px] text-zinc-500">
              {[
                r.sourceLocation ? `Origin: ${r.sourceLocation}` : null,
                r.vehicleInfo ? `Vehicle: ${r.vehicleInfo}` : null,
                r.transporterName ? `Driver: ${r.transporterName}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          ) : null}
        </dl>

        {/* Clean breakdown table */}
        <div className="rounded-lg bg-white p-3 print:rounded-none print:p-0">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                <th className="py-1.5 pr-3">Particulars</th>
                <th className="py-1.5 pr-3 text-right">Qty / Rate</th>
                <th className="py-1.5 pr-3 text-right">Share</th>
                <th className="py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
              {priceLines.length > 0 ? (
                priceLines.map((pl) => {
                  const amt = Number(pl.lineTotal || 0)
                  return (
                    <tr key={pl.id}>
                      <td className="py-1.5 pr-3 font-medium">
                        {r.material?.name || 'Scrap'} · {pl.label || pl.colorCode || 'Grade'}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">
                        {kg(pl.weightKg)} @ {money(pl.pricePerKg)}/kg
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-500">
                        {totalCost > 0 ? `${((amt / totalCost) * 100).toFixed(0)}%` : '—'}
                      </td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">{money(amt)}</td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td className="py-1.5 pr-3 font-medium">
                    {r.material?.name || 'Scrap'} ({boughtAsLabel(r.inboundForm)})
                    {(r.colorLines || []).length > 0 ? (
                      <span className="ml-1.5 text-[11px] font-normal text-zinc-500">
                        [{r.colorLines!.map((c) => `${c.color} ${kg(c.qtyKg)}`).join(', ')}]
                      </span>
                    ) : null}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">
                    {kg(netWeight)}
                    {Number(r.pricePerKg || 0) > 0 ? ` @ ${money(r.pricePerKg)}/kg` : ''}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-500">
                    {totalCost > 0 ? `${((purchaseCost / totalCost) * 100).toFixed(0)}%` : '—'}
                  </td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{money(purchaseCost)}</td>
                </tr>
              )}

              {expenseItems.map((ex, idx) => (
                <tr key={idx} className="text-zinc-700">
                  <td className="py-1.5 pr-3">{ex.label}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-500">
                    {netWeight > 0 ? `${money(ex.amount / netWeight)}/kg` : '—'}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-500">
                    {totalCost > 0 ? `${((ex.amount / totalCost) * 100).toFixed(0)}%` : '—'}
                  </td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-zinc-900">{money(ex.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-zinc-300 font-bold">
                <td className="pt-2 pr-3">Total landed spend</td>
                <td className="pt-2 pr-3 text-right tabular-nums text-zinc-600">{money(effectivePerKg)}/kg</td>
                <td className="pt-2 pr-3 text-right tabular-nums text-zinc-500">100%</td>
                <td className="pt-2 text-right tabular-nums">{money(totalCost)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </PageLayout>
  )
}
