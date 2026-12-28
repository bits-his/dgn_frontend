import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { useSortColors } from '@/hooks/useSortColors'
import { formatMoney } from '@/lib/format'
import { Button } from '@/components/ui/button'

type TollingColorLine = {
  color: string
  inputKg: number
  outputKg?: number | null
  wasteKg?: number | null
}

type TollingJob = {
  id: number
  jobNumber: string
  status: string
  clientType: string
  clientName?: string | null
  clientPhone?: string | null
  customer?: { id: number; name: string; phone?: string | null } | null
  ownerOrg?: { id: number; name: string } | null
  processorOrg?: { id: number; name: string } | null
  materialLabel?: string | null
  colorLines?: TollingColorLine[]
  inputSentKg: number | string
  outputPelletKg?: number | string | null
  wasteKg?: number | string | null
  wasteDisposition?: string | null
  machineName?: string | null
  operatorName?: string | null
  handoverTo?: string | null
  feeBasis: string
  feeRatePerKg: number | string
  extraFlatFee: number | string
  totalFee: number | string
  paidAmount: number | string
  paymentStatus: string
  completedAt?: string | null
  createdAt?: string | null
  notes?: string | null
}

export function TollingInvoicePage() {
  const { id } = useParams()
  const user = useAuthStore((s) => s.user)
  const { nameOf } = useSortColors()

  const jobsQuery = useQuery({
    queryKey: ['tolling-jobs'],
    queryFn: async () => {
      const { data } = await api.get('/tolling/jobs')
      return (data.data || []) as TollingJob[]
    },
  })

  const job = (jobsQuery.data || []).find((j) => String(j.id) === String(id) || j.jobNumber === id)

  if (jobsQuery.isLoading) {
    return <p className="p-8 text-sm text-zinc-500">Loading invoice…</p>
  }

  if (!job) {
    return (
      <div className="mx-auto max-w-xl p-8 text-center">
        <p className="text-sm font-medium text-zinc-800">Recycling invoice not found.</p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link to="/tolling">Back to Recycling jobs</Link>
        </Button>
      </div>
    )
  }

  const companyName = job.processorOrg?.name || user?.organization?.name || 'Factory'
  const clientName =
    job.clientType === 'SISTER_FACTORY'
      ? job.ownerOrg?.name || job.clientName || 'Sister factory'
      : job.customer?.name || job.clientName || 'Customer'
  const lines = Array.isArray(job.colorLines) ? job.colorLines : []
  const total = Number(job.totalFee || 0)
  const paid = Number(job.paidAmount || 0)
  const due = Math.max(0, +(total - paid).toFixed(2))
  const isPaid = job.paymentStatus === 'PAID'
  const currency = user?.organization?.currency || 'NGN'
  const invoiceDate = new Date(job.completedAt || job.createdAt || Date.now()).toLocaleDateString(
    undefined,
    { day: '2-digit', month: 'short', year: 'numeric' },
  )

  return (
    <div className="min-h-screen bg-zinc-100/70 px-4 py-6 print:bg-white print:p-0">
      <div className="dgn-print-hide mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm" className="gap-1.5 bg-white">
          <Link to="/tolling">
            <ArrowLeft className="size-3.5" />
            Back to Recycling jobs
          </Link>
        </Button>
        <Button size="sm" className="gap-1.5" onClick={() => window.print()}>
          <Printer className="size-3.5" />
          Print invoice
        </Button>
      </div>

      <article className="dgn-doc mx-auto w-full max-w-[210mm] overflow-hidden rounded-lg border border-zinc-200 bg-white font-sans text-zinc-900 shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b-4 border-zinc-900 px-8 py-7">
          <div className="flex min-w-0 items-center gap-4">
            <img
              src={user?.organization?.logoUrl || '/factory-manager-icon.png'}
              alt={companyName}
              className="size-14 shrink-0 rounded-xl object-contain"
            />
            <div>
              <p className="text-2xl font-black leading-tight tracking-tight text-zinc-950">
                {companyName}
              </p>
              <p className="mt-0.5 text-xs font-medium text-zinc-500">
                Recycling service invoice · {job.materialLabel || 'Recycled pellets'}
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">
              Service Invoice
            </p>
            <p className="mt-1.5 font-mono text-2xl font-black tracking-tight text-zinc-950">
              {job.jobNumber}
            </p>
            <span
              className={`mt-2 inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                isPaid
                  ? 'bg-emerald-100 text-emerald-800'
                  : job.paymentStatus === 'PARTIAL'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
              }`}
            >
              {job.paymentStatus}
            </span>
          </div>
        </header>

        <section className="grid gap-4 border-b border-zinc-200 px-8 py-5 text-xs sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Billed to</p>
            <p className="mt-1 text-sm font-bold text-zinc-900">{clientName}</p>
            {job.customer?.phone || job.clientPhone ? (
              <p className="mt-0.5 text-zinc-500">{job.customer?.phone || job.clientPhone}</p>
            ) : null}
          </div>
          <div className="space-y-1 sm:text-right">
            <p>
              <span className="text-zinc-400">Date:</span>{' '}
              <strong className="text-zinc-800">{invoiceDate}</strong>
            </p>
            {job.machineName ? (
              <p>
                <span className="text-zinc-400">Machine:</span>{' '}
                <strong className="text-zinc-800">{job.machineName}</strong>
              </p>
            ) : null}
            {job.operatorName ? (
              <p>
                <span className="text-zinc-400">Processed by:</span>{' '}
                <strong className="text-zinc-800">{job.operatorName}</strong>
              </p>
            ) : null}
          </div>
        </section>

        <section className="px-8 py-6">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-zinc-900 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                <th className="py-2 pr-3">Color</th>
                <th className="py-2 px-3 text-right">Input</th>
                <th className="py-2 px-3 text-right">Output pellets</th>
                <th className="py-2 pl-3 text-right">Waste</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {lines.map((l, idx) => (
                <tr key={l.color + idx}>
                  <td className="py-2.5 pr-3 font-semibold text-zinc-900">{nameOf(l.color)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-700">
                    {Number(l.inputKg || 0).toLocaleString()} kg
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-emerald-700">
                    {l.outputKg != null ? `${Number(l.outputKg).toLocaleString()} kg` : '—'}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-zinc-600">
                    {l.wasteKg != null ? `${Number(l.wasteKg).toLocaleString()} kg` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-200 font-bold text-zinc-900">
                <td className="py-2.5 pr-3">Total</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  {Number(job.inputSentKg || 0).toLocaleString()} kg
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                  {job.outputPelletKg != null ? `${Number(job.outputPelletKg).toLocaleString()} kg` : '—'}
                </td>
                <td className="py-2.5 pl-3 text-right font-mono tabular-nums">
                  {job.wasteKg != null ? `${Number(job.wasteKg).toLocaleString()} kg` : '—'}
                </td>
              </tr>
            </tfoot>
          </table>

          <div className="mt-6 flex justify-end">
            <div className="w-full max-w-xs space-y-1.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">
                  Rate ({job.feeBasis === 'PER_INPUT_KG' ? 'per input kg' : 'per output kg'})
                </span>
                <span className="font-mono font-medium">
                  {formatMoney(job.feeRatePerKg, currency)}/kg
                </span>
              </div>
              {Number(job.extraFlatFee || 0) > 0 ? (
                <div className="flex justify-between">
                  <span className="text-zinc-500">Flat extra fee</span>
                  <span className="font-mono font-medium">
                    {formatMoney(job.extraFlatFee, currency)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-zinc-300 pt-2 text-sm font-black text-zinc-950">
                <span>Total fee</span>
                <span className="font-mono">{formatMoney(total, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Paid</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {formatMoney(paid, currency)}
                </span>
              </div>
              {due > 0.01 ? (
                <div className="flex justify-between border-t border-zinc-200 pt-1.5 font-bold text-rose-700">
                  <span>Balance due</span>
                  <span className="font-mono">{formatMoney(due, currency)}</span>
                </div>
              ) : null}
            </div>
          </div>

          {job.status === 'RETURNED' || job.notes ? (
            <div className="mt-6 border-t border-zinc-200 pt-4 text-[11px] text-zinc-500 space-y-1">
              {job.status === 'RETURNED' ? (
                <p>
                  Handed over{job.handoverTo ? ` to ${job.handoverTo}` : ''} · Waste:{' '}
                  {String(job.wasteDisposition || 'RETAINED').toLowerCase()}
                </p>
              ) : null}
              {job.notes ? <p>{job.notes}</p> : null}
            </div>
          ) : null}
        </section>
      </article>
    </div>
  )
}
