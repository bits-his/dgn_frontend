import { CheckCircle2, Clock, Printer, Wallet } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatBusinessDate, formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import {
  PAYMENT_STATUS_META,
  categoryLabel,
  recordCategoryLabel,
  isVoucherStage,
  money,
  paymentAmount,
  type PaymentRecord,
} from '@/lib/paymentFlow'

type Step = {
  key: string
  label: string
  done: boolean
  current: boolean
  actor: string | null
  at: string | null
  note: string | null
}

function recordItems(row: PaymentRecord) {
  if (row.items && row.items.length > 0) return row.items
  return [
    {
      category: row.category,
      description: row.title,
      amount: Number(row.requestedAmount || 0),
    },
  ]
}

function itemCategory(item: NonNullable<PaymentRecord['items']>[number], row: PaymentRecord, categories?: Array<{ code: string; label: string }>) {
  if (item.category) return categoryLabel(item.category, categories)
  if (item.description && item.description !== row.title) return item.description
  return categoryLabel(row.category, categories)
}

function buildSteps(row: PaymentRecord): Step[] {
  const voucher = isVoucherStage(row)
  return [
    {
      key: 'raised',
      label: 'Requisition submitted',
      done: true,
      current: false,
      actor: row.requesterName,
      at: row.createdAt,
      note: row.description,
    },
    {
      key: 'admin',
      label: 'Manager approves requisition',
      done: Boolean(row.adminDecidedAt),
      current: row.status === 'PENDING_ADMIN',
      actor:
        row.adminDecidedByName ||
        (row.assignedAdminName ? `Waiting on ${row.assignedAdminName}` : 'Waiting on Manager'),
      at: row.adminDecidedAt,
      note: row.adminNote,
    },
    {
      key: 'raise',
      label: 'Accountant raises payment voucher',
      done: Boolean(row.pvRaisedAt),
      current: row.status === 'PENDING_PV',
      actor: row.pvRaisedByName || (row.status === 'PENDING_PV' ? 'Waiting on Accountant' : null),
      at: row.pvRaisedAt,
      note: row.pvNumber ? `${row.pvNumber}${row.pvNote ? ` · ${row.pvNote}` : ''}` : row.pvNote,
    },
    {
      key: 'pv-admin',
      label: 'Admin approves payment voucher',
      done: Boolean(row.managerDecidedAt) && row.status !== 'PENDING_PV',
      current: row.status === 'PENDING_MANAGER',
      actor:
        row.managerDecidedByName ||
        (row.status === 'PENDING_MANAGER' ? 'Waiting on Admin' : null),
      at: row.managerDecidedAt,
      note: row.managerNote,
    },
    {
      key: 'paid',
      label: 'Accountant marks paid · wallet credited',
      done: Boolean(row.paidAt),
      current: row.status === 'APPROVED_FOR_PAYMENT',
      actor: row.paidByName,
      at: row.paidAt,
      note: row.paymentReference ? `Ref: ${row.paymentReference}` : null,
    },
  ].filter((step) => voucher || step.key === 'raised' || step.key === 'admin' || step.key === 'raise')
}

function printVoucherSlip(
  row: PaymentRecord,
  categories?: Array<{ code: string; label: string }>,
  factoryName = 'Factory',
) {
  const win = window.open('', '_blank', 'width=820,height=720')
  if (!win) return
  const esc = (s: unknown) =>
    String(s ?? '—')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  const items = recordItems(row)
  const itemRows = items
    .map(
      (item) =>
        `<tr><td>${esc(itemCategory(item, row, categories))}</td><td>${esc(money(item.amount))}</td></tr>`,
    )
    .join('')

  win.document.write(`<!doctype html>
<html>
<head>
  <title>Payment Voucher ${esc(row.pvNumber || row.requestNumber)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; padding: 28px; max-width: 740px; margin: 0 auto; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .muted { color: #52525b; font-size: 12px; }
    .amt { margin: 18px 0; padding: 14px 16px; border: 1px solid #e4e4e7; border-radius: 10px; display: flex; justify-content: space-between; gap: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 16px 0; }
    th, td { border: 1px solid #e4e4e7; padding: 8px 10px; text-align: left; }
    th { background: #fafafa; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #52525b; }
  </style>
</head>
<body>
  <h1>${esc(factoryName)} — Payment Voucher</h1>
  <p class="muted">PV ${esc(row.pvNumber || 'Pending')} · Request ${esc(row.requestNumber)}</p>
  <div class="amt"><div><strong>${esc(row.title)}</strong><div class="muted">${esc(recordCategoryLabel(row, categories))}</div></div><strong>${esc(money(paymentAmount(row)))}</strong></div>
  <table>
    <thead><tr><th>Category</th><th>Amount</th></tr></thead>
    <tbody>${itemRows}</tbody>
  </table>
  ${row.description ? `<p>Notes: ${esc(row.description)}</p>` : ''}
  <p>Wallet: <strong>${esc(row.beneficiaryName)}</strong></p>
  <p>Requested by: ${esc(row.requesterName)}</p>
  <p>Account: ${esc(row.bankAccountLabel || '—')} · ${esc(row.paymentMethod || '—')}</p>
  <p>Reference: ${esc(row.paymentReference || '—')}</p>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`)
  win.document.close()
}

export function PaymentRecordModal({
  row,
  categories,
  onClose,
  onReview,
  onRaisePv,
  onApprovePv,
  onMarkPaid,
}: {
  row: PaymentRecord | null
  categories?: Array<{ code: string; label: string }>
  onClose: () => void
  onReview?: (row: PaymentRecord) => void
  onRaisePv?: (row: PaymentRecord) => void
  onApprovePv?: (row: PaymentRecord) => void
  onMarkPaid?: (row: PaymentRecord) => void
}) {
  const user = useAuthStore((s) => s.user)
  const factoryName = user?.organization?.name || 'Factory'
  const status = row ? PAYMENT_STATUS_META[row.status] : null
  const steps = row ? buildSteps(row) : []
  const voucher = row ? isVoucherStage(row) : false
  const items = row ? recordItems(row) : []

  return (
    <Dialog open={Boolean(row)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] w-[min(96vw,52rem)] max-w-[min(96vw,52rem)] overflow-y-auto p-0 sm:rounded-2xl">
        {row ? (
          <div>
            <div className="border-b border-zinc-100 bg-zinc-50/80 px-5 pb-4 pt-5">
              <DialogHeader className="mb-0 pr-8">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="font-mono text-base font-bold tracking-tight">
                    {row.pvNumber || row.requestNumber}
                  </DialogTitle>
                  {row.pvNumber ? (
                    <span className="font-mono text-[11px] text-zinc-400">{row.requestNumber}</span>
                  ) : null}
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      status?.cls || 'border-zinc-200 bg-white text-zinc-700',
                    )}
                  >
                    {status?.label || row.status}
                  </span>
                </div>
                <DialogDescription className="whitespace-pre-wrap text-sm font-medium text-zinc-700">
                  {row.title}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 flex items-end justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {row.pvNumber ? 'Voucher amount' : 'Requested amount'}
                  </p>
                  <p className="mt-1 text-2xl font-black tabular-nums text-zinc-950">
                    {money(paymentAmount(row))}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    Wallet
                  </p>
                  <p className="mt-1 text-sm font-semibold text-zinc-900">
                    {row.beneficiaryName || '—'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4 px-5 py-4">
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                <Fact label="Category" value={recordCategoryLabel(row, categories)} />
                <Fact label="Requested by" value={row.requesterName || '—'} />
                <Fact label="Raised" value={formatDateTime(row.createdAt)} />
                <Fact
                  label="Stage"
                  value={row.pvNumber ? 'Payment voucher' : voucher ? 'Ready to raise PV' : 'Payment requisition'}
                />
                <Fact label="Beneficiary" value={row.beneficiaryName || '—'} />
                <Fact label="Business date" value={formatBusinessDate(row.businessDate)} />
                {row.accountantName ? <Fact label="Accountant" value={row.accountantName} /> : null}
                {row.pvRaisedByName ? <Fact label="Raised by" value={row.pvRaisedByName} /> : null}
                {row.pvRaisedAt ? <Fact label="PV raised" value={formatDateTime(row.pvRaisedAt)} /> : null}
                {row.paymentMethod ? <Fact label="Payment method" value={row.paymentMethod} /> : null}
                {row.paymentReference ? <Fact label="Payment reference" value={row.paymentReference} /> : null}
                {row.paidByName ? <Fact label="Paid by" value={row.paidByName} /> : null}
                {row.paidAt ? <Fact label="Paid at" value={formatDateTime(row.paidAt)} /> : null}
                {row.bankAccountLabel ? (
                  <div className="col-span-2 sm:col-span-3">
                    <Fact
                      label="Bank / cash account"
                      value={`${row.bankAccountLabel}${row.paymentMethod ? ` · ${row.paymentMethod}` : ''}`}
                    />
                  </div>
                ) : null}
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Purpose</p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-zinc-800">{row.title}</p>
              </div>

              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Items</p>
                <div className="overflow-x-auto rounded-lg border border-zinc-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {items.map((item, index) => (
                        <tr key={item.id ?? `${item.category || item.description}-${index}`}>
                          <td className="px-3 py-2 font-medium text-zinc-900">
                            {itemCategory(item, row, categories)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-zinc-900">
                            {money(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-zinc-200 bg-zinc-50">
                        <td className="px-3 py-2 text-[11px] font-semibold text-zinc-600">
                          Total
                        </td>
                        <td className="px-3 py-2 text-right text-sm font-black tabular-nums text-zinc-950">
                          {money(row.requestedAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {row.description ? (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    Details / notes
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-zinc-700">
                    {row.description}
                  </p>
                </div>
              ) : null}

              {row.adminNote || row.pvNote || row.managerNote ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  {row.adminNote ? <Fact label="Manager note" value={row.adminNote} /> : null}
                  {row.pvNote ? <Fact label="Voucher note" value={row.pvNote} /> : null}
                  {row.managerNote ? <Fact label="Admin note" value={row.managerNote} /> : null}
                </div>
              ) : null}

              {row.status === 'REJECTED' && row.rejectionReason ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-rose-800">
                  <p className="text-xs font-bold">
                    Rejected by {row.rejectedByName || 'Approver'}
                    {row.rejectedAt ? ` · ${formatDateTime(row.rejectedAt)}` : ''}
                  </p>
                  <p className="mt-1 text-xs">{row.rejectionReason}</p>
                </div>
              ) : null}

              <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Progress
                </p>
                <ol className="relative space-y-0 border-l border-zinc-200 ml-2.5">
                  {steps.map((step) => (
                    <li key={step.key} className="relative pb-4 pl-5 last:pb-0">
                      <span
                        className={cn(
                          'absolute -left-[9px] top-0.5 flex size-4 items-center justify-center rounded-full border bg-white',
                          step.done
                            ? 'border-emerald-500 text-emerald-600'
                            : step.current
                              ? 'border-amber-400 text-amber-600'
                              : 'border-zinc-200 text-zinc-300',
                        )}
                      >
                        {step.done ? (
                          <CheckCircle2 className="size-3.5" />
                        ) : (
                          <Clock className="size-3" />
                        )}
                      </span>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-zinc-900">{step.label}</p>
                          {step.actor ? (
                            <p className="mt-0.5 text-[11px] text-zinc-600">{step.actor}</p>
                          ) : null}
                          {step.note ? (
                            <p className="mt-0.5 text-[11px] text-zinc-500">{step.note}</p>
                          ) : null}
                        </div>
                        <span className="shrink-0 text-[10px] tabular-nums text-zinc-400">
                          {step.at ? formatDateTime(step.at) : step.current ? 'Now' : 'Pending'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 px-5 py-3">
              {row.pvNumber ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => printVoucherSlip(row, categories, factoryName)}
                >
                  <Printer className="size-3.5" />
                  Print
                </Button>
              ) : null}
              {row.actions?.canAdminApprove && onReview ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 bg-amber-600 text-xs text-white hover:bg-amber-700"
                  onClick={() => onReview(row)}
                >
                  Review requisition
                </Button>
              ) : null}
              {row.actions?.canRaisePv && onRaisePv ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 bg-sky-600 text-xs text-white hover:bg-sky-700"
                  onClick={() => onRaisePv(row)}
                >
                  Raise PV
                </Button>
              ) : null}
              {row.actions?.canManagerApprove && onApprovePv ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                  onClick={() => onApprovePv(row)}
                >
                  Approve voucher
                </Button>
              ) : null}
              {row.actions?.canProcessPayment && onMarkPaid ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                  onClick={() => onMarkPaid(row)}
                >
                  <Wallet className="size-3.5" />
                  Mark as paid
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{label}</p>
      <p className="mt-0.5 whitespace-pre-wrap text-xs font-semibold text-zinc-900">{value}</p>
    </div>
  )
}
