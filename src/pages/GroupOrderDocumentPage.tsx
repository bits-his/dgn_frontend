import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { BrandMark } from '@/components/BrandMark'
import { formatMoney } from '@/lib/format'
import { formatDateTime } from '@/lib/dates'

type OrderDetailResponse =
  | {
      kind: 'order'
      order: {
        id: number
        orderNumber: string
        orderType: string
        status: string
        fromName: string
        toName: string
        description?: string | null
        items: Array<{
          colorCode?: string
          colorName?: string
          description?: string
          dispatchedKg?: number
          qtyKg?: number
          kg?: number
          qty?: number
          unitPrice?: number
          lineTotal?: number
          amount?: number
        }>
        dispatchedKg: number
        receivedKg?: number | null
        unitPrice: number
        totalAmount: number
        paidAmount: number
        balanceDue: number
        paymentStatus: string
        dispatchedAt?: string | null
        confirmedAt?: string | null
        createdAt: string
        notes?: string | null
      }
      payments: Array<{
        id: number
        amount: number
        paymentMethod?: string | null
        reference?: string | null
        paidAt?: string | null
        notes?: string | null
      }>
    }
  | {
      kind: 'tolling'
      job: {
        id: number
        jobNumber: string
        status: string
        clientType: string
        clientName: string
        clientPhone?: string | null
        processorName: string
        materialLabel?: string | null
        colorLines: Array<{ color?: string; colorCode?: string; colorName?: string; inputKg?: number; kg?: number; sentKg?: number; outputKg?: number }>
        inputSentKg: number
        inputReceivedKg?: number | null
        outputPelletKg?: number | null
        wasteKg?: number | null
        feeBasis: string
        feeRatePerKg: number
        extraFlatFee: number
        totalFee: number
        paidAmount: number
        paymentStatus: string
        createdAt: string
        notes?: string | null
      }
      payments: Array<{
        id: number
        amount: number
        paymentMethod?: string | null
        reference?: string | null
        paidAt?: string | null
        notes?: string | null
      }>
    }

export function GroupOrderInvoicePage() {
  const { kind, id } = useParams()

  const q = useQuery({
    queryKey: ['group-order-detail', kind, id],
    enabled: Boolean(kind && id),
    queryFn: async () => {
      const { data } = await api.get(`/group/orders/${kind}/${id}`)
      return data.data as OrderDetailResponse
    },
  })

  const d = q.data
  const docTitle =
    d?.kind === 'tolling'
      ? `Recycling Invoice ${d.job.jobNumber}`
      : d?.kind === 'order'
        ? `Order Invoice ${d.order.orderNumber}`
        : 'Order Invoice'

  useEffect(() => {
    const prev = document.title
    document.title = docTitle
    return () => {
      document.title = prev
    }
  }, [docTitle])

  if (q.isLoading) {
    return <p className="p-8 text-sm text-zinc-800">Loading invoice…</p>
  }

  if (q.isError || !d) {
    return (
      <div className="p-8">
        <p className="text-sm text-red-700">Order invoice not found.</p>
        <Link className="dgn-btn dgn-btn-secondary mt-4" to="/group/orders">
          Back to factory orders
        </Link>
      </div>
    )
  }

  return (
    <div className="bg-[var(--bg)] px-3 py-4 sm:px-6 print:bg-white print:p-0">
      <div className="dgn-print-hide mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 pb-4">
        <Link className="dgn-btn dgn-btn-ghost" to={`/group/orders/${kind}/${id}`}>
          <ArrowLeft className="h-4 w-4" /> Back to order
        </Link>
        <button type="button" className="dgn-btn dgn-btn-primary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print
        </button>
      </div>

      {d.kind === 'order' ? (
        <article className="dgn-doc mx-auto mb-8 max-w-[210mm] rounded-xl border border-zinc-200/80 bg-white shadow-xs print:mb-0 print:max-w-none print:rounded-none print:border-0 print:shadow-none">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-zinc-300 pb-5">
            <div className="flex items-center gap-3">
              <BrandMark size={52} alt={d.order.fromName} />
              <div>
                <p className="text-xl font-semibold tracking-tight">{d.order.fromName}</p>
                <p className="mt-0.5 text-sm text-zinc-600">Inter-company transfer / invoice</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Factory order
              </p>
              <p className="mt-1 font-mono text-lg font-semibold">{d.order.orderNumber}</p>
              <p className="mt-1 text-sm text-zinc-700">{formatDateTime(d.order.createdAt)}</p>
              <p className="mt-1 text-sm font-semibold">
                {d.order.status} · {d.order.paymentStatus}
              </p>
            </div>
          </header>

          <section className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">To factory</p>
              <p className="mt-1 font-semibold">{d.order.toName}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Order type</p>
              <p className="mt-1 text-sm text-zinc-800">{d.order.orderType.replace(/_/g, ' ')}</p>
              {d.order.description ? <p className="text-sm text-zinc-700">{d.order.description}</p> : null}
            </div>
          </section>

          <section className="mt-8">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-y border-zinc-300 text-[11px] uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Material / Color</th>
                  <th className="py-2 pr-3 text-right">Dispatched</th>
                  <th className="py-2 pr-3 text-right">Unit price</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {d.order.items.length > 0 ? (
                  d.order.items.map((item, idx) => {
                    const kg = Number(item.kg ?? item.dispatchedKg ?? item.qtyKg ?? item.qty ?? 0)
                    const amt = item.amount ?? item.lineTotal
                    return (
                      <tr key={idx} className="border-b border-zinc-200">
                        <td className="py-2.5 pr-3 text-zinc-500">{idx + 1}</td>
                        <td className="py-2.5 pr-3 text-zinc-900">{item.colorCode || item.colorName || item.description || 'Material'}</td>
                        <td className="py-2.5 pr-3 text-right">{kg.toLocaleString()} kg</td>
                        <td className="py-2.5 pr-3 text-right">{item.unitPrice != null ? formatMoney(item.unitPrice, 'NGN') : '—'}</td>
                        <td className="py-2.5 text-right font-semibold">{amt != null ? formatMoney(amt, 'NGN') : '—'}</td>
                      </tr>
                    )
                  })
                ) : (
                  <tr className="border-b border-zinc-200">
                    <td className="py-2.5 pr-3 text-zinc-500">1</td>
                    <td className="py-2.5 pr-3 text-zinc-900">{d.order.description || d.order.orderType.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 pr-3 text-right">{d.order.dispatchedKg.toLocaleString()} kg</td>
                    <td className="py-2.5 pr-3 text-right">{formatMoney(d.order.unitPrice, 'NGN')}/kg</td>
                    <td className="py-2.5 text-right font-semibold">{formatMoney(d.order.totalAmount, 'NGN')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="mt-6 ml-auto w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between font-semibold">
              <span className="text-zinc-600">Total amount</span>
              <span>{formatMoney(d.order.totalAmount, 'NGN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600">Paid</span>
              <span>{formatMoney(d.order.paidAmount, 'NGN')}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span className="text-zinc-600">Balance due</span>
              <span className={d.order.balanceDue > 0.01 ? 'text-red-700' : 'text-teal-800'}>
                {formatMoney(d.order.balanceDue, 'NGN')}
              </span>
            </div>
          </section>

          <footer className="mt-10 grid gap-10 sm:grid-cols-2">
            <div className="border-t border-zinc-400 pt-2 text-sm text-zinc-700">Dispatched by ({d.order.fromName})</div>
            <div className="border-t border-zinc-400 pt-2 text-sm text-zinc-700">Received by ({d.order.toName})</div>
          </footer>
        </article>
      ) : (
        <article className="dgn-doc mx-auto mb-8 max-w-[210mm] rounded-xl border border-zinc-200/80 bg-white shadow-xs print:mb-0 print:max-w-none print:rounded-none print:border-0 print:shadow-none">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-zinc-300 pb-5">
            <div className="flex items-center gap-3">
              <BrandMark size={52} alt={d.job.processorName} />
              <div>
                <p className="text-xl font-semibold tracking-tight">{d.job.processorName}</p>
                <p className="mt-0.5 text-sm text-zinc-600">Recycling job invoice</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Recycling job</p>
              <p className="mt-1 font-mono text-lg font-semibold">{d.job.jobNumber}</p>
              <p className="mt-1 text-sm text-zinc-700">{formatDateTime(d.job.createdAt)}</p>
              <p className="mt-1 text-sm font-semibold">{d.job.status} · {d.job.paymentStatus}</p>
            </div>
          </header>

          <section className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Client</p>
              <p className="mt-1 font-semibold">{d.job.clientName}</p>
              {d.job.clientPhone ? <p className="text-sm text-zinc-700">{d.job.clientPhone}</p> : null}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Quantities</p>
              <p className="mt-1 text-sm text-zinc-800">Input sent: {d.job.inputSentKg.toLocaleString()} kg</p>
              {d.job.outputPelletKg != null ? (
                <p className="text-sm text-zinc-800">Output pellets: {d.job.outputPelletKg.toLocaleString()} kg</p>
              ) : null}
            </div>
          </section>

          {d.job.colorLines.length > 0 ? (
            <section className="mt-8">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-y border-zinc-300 text-[11px] uppercase tracking-wide text-zinc-500">
                    <th className="py-2 pr-3">Color</th>
                    <th className="py-2 pr-3 text-right">Input</th>
                    <th className="py-2 text-right">Output</th>
                  </tr>
                </thead>
                <tbody>
                  {d.job.colorLines.map((cl, idx) => (
                    <tr key={idx} className="border-b border-zinc-200">
                      <td className="py-2.5 pr-3 text-zinc-900">{cl.colorName || cl.colorCode || cl.color || 'Color'}</td>
                      <td className="py-2.5 pr-3 text-right">{Number(cl.inputKg ?? cl.sentKg ?? cl.kg ?? 0).toLocaleString()} kg</td>
                      <td className="py-2.5 text-right font-semibold">{cl.outputKg != null ? `${Number(cl.outputKg).toLocaleString()} kg` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          <section className="mt-6 ml-auto w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between font-semibold">
              <span className="text-zinc-600">Total fee</span>
              <span>{formatMoney(d.job.totalFee, 'NGN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600">Paid</span>
              <span>{formatMoney(d.job.paidAmount, 'NGN')}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span className="text-zinc-600">Balance due</span>
              <span className={d.job.totalFee - d.job.paidAmount > 0.01 ? 'text-red-700' : 'text-teal-800'}>
                {formatMoney(Math.max(0, d.job.totalFee - d.job.paidAmount), 'NGN')}
              </span>
            </div>
          </section>
        </article>
      )}
    </div>
  )
}
