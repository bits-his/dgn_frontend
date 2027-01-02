import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, CreditCard, Pencil, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, Field } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog as UiDialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { hasPermission, getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { useTranslation } from '@/i18n/LanguageContext'
import { DistributorPaymentForm } from '@/pages/DistributorPaymentForm'
import { dozenPriceFromUnit, isPieceUom, perDozenOf, qtyDozenLabel } from '@/lib/units'

type SaleLine = {
  id: number
  productId?: number | null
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
  unitCost: number
  lineCost: number
  lineMargin: number
  lineMarginPercent: number
}

type SaleReturnRow = {
  id: number
  returnNumber: string
  batchNumber: string | null
  qty: number
  uom: string
  reason: string
  condition: string
  refundAmount: number
  reworkBatchNumber: string | null
  businessDate: string | null
  notes: string | null
}

type SaleDetail = {
  id: number
  saleNumber: string
  customer: {
    id: number
    code?: string | null
    name: string
    phone: string | null
    customerType?: string | null
    address?: string | null
    advanceBalance?: number
  } | null
  saleType: string
  status: string
  businessDate: string | null
  subtotal: number
  discount: number
  transportCharge: number
  totalAmount: number
  totalCost: number
  grossMargin: number
  grossMarginPercent: number
  amountPaid: number
  balanceDue: number
  paymentStatus: string
  vehicleNumber: string | null
  driverName: string | null
  driverPhone: string | null
  destination: string | null
  dispatchedAt: string | null
  notes: string | null
  dispatchNotes?: string | null
  soldBy: string | null
  lines: SaleLine[]
  returns: SaleReturnRow[]
  payments?: {
    id: number | string
    amount: number
    paymentMethod: string | null
    receivedAt: string | null
    reference: string | null
    note: string | null
    recordedAt: string | null
    recordedBy: string | null
  }[]
}

const CONDITION_COPY: Record<string, string> = {
  RESALEABLE: 'Good — goes back into the finished goods store',
  REWORK: 'Damaged but recyclable — becomes a regrind batch for crushing',
  SCRAP: 'Unusable — written off as a loss, nothing returns to stock',
}

const REASON_COPY: Record<string, string> = {
  DAMAGED_IN_TRANSIT: 'Damaged in transit',
  QUALITY_COMPLAINT: 'Quality complaint',
  WRONG_PRODUCT: 'Wrong product supplied',
  OVER_SUPPLY: 'Customer got too many',
  CUSTOMER_CANCELLED: 'Customer cancelled',
  OTHER: 'Other',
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
  return method || '—'
}

export function SaleDetailPage() {
  const { t } = useTranslation()
  const { saleNumber } = useParams()
  const location = useLocation()
  const salesListPath =
    location.pathname.startsWith('/pellet-sales') || location.pathname.startsWith('/crushed-sales')
      ? '/pellet-sales'
      : '/sales'
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const canSell = hasPermission(user, 'sales.create')
  const isAdmin = user?.roleCode === 'ADMIN' || Boolean(user?.isPlatformAdmin)
  const [returningLine, setReturningLine] = useState<SaleLine | null>(null)
  const [payOpen, setPayOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)

  const sale = useQuery({
    queryKey: ['sale', orgId, saleNumber],
    queryFn: async () => {
      const { data } = await api.get(`/sales/${saleNumber}`)
      return data.data as SaleDetail
    },
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['sale', saleNumber] })
    queryClient.invalidateQueries({ queryKey: ['sales'] })
    queryClient.invalidateQueries({ queryKey: ['sales-overview'] })
    queryClient.invalidateQueries({ queryKey: ['sellable-batches'] })
    queryClient.invalidateQueries({ queryKey: ['distributors'] })
    queryClient.invalidateQueries({ queryKey: ['distributor'] })
  }

  if (sale.isLoading) {
    return <p className="text-sm text-zinc-800">Loading sale…</p>
  }

  if (sale.isError || !sale.data) {
    return (
      <Card>
        <p className="text-sm text-red-700">That sale could not be found.</p>
        <Link className="dgn-btn dgn-btn-secondary mt-4" to={salesListPath}>
          Back to sales
        </Link>
      </Card>
    )
  }

  const s = sale.data
  const saleType = String(s.saleType || '').toUpperCase()
  const isTransfer = saleType === 'SHOP_TRANSFER' || saleType === 'TRANSFER'
  const unpaid = !isTransfer && s.balanceDue > 0.001
  const payments = s.payments || []
  const customerIsDistributor =
    s.customer?.customerType === 'DISTRIBUTOR' && Boolean(s.customer.code)
  const typeLabel = isTransfer
    ? 'Shop transfer'
    : saleType === 'CASH'
      ? 'Cash sale'
      : saleType === 'CREDIT'
        ? 'Credit sale'
        : saleType === 'OPENING_BALANCE'
          ? 'Opening balance'
          : s.saleType

  return (
    <PageLayout
      title={s.saleNumber}
      description={`${s.customer?.name || 'Customer'} · ${typeLabel}`}
      back={true}
      backTo={salesListPath}
      backLabel={t('Back')}
      actions={
        !isTransfer ? (
          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-3 text-xs font-semibold gap-1.5 whitespace-nowrap inline-flex items-center"
                onClick={() => setEditOpen(true)}
              >
                <Pencil className="size-3.5 shrink-0" />
                <span>{t('Edit')}</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5 whitespace-nowrap inline-flex items-center"
              asChild
            >
              <Link
                to={`${salesListPath}/${s.saleNumber}/invoice`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="size-3.5 shrink-0" />
                <span>{t('Invoice')}</span>
              </Link>
            </Button>
            {s.amountPaid > 0.001 && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-3 text-xs font-semibold gap-1.5 whitespace-nowrap inline-flex items-center"
                asChild
              >
                <Link
                  to={`${salesListPath}/${s.saleNumber}/receipt`}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="size-3.5 shrink-0" />
                  <span>{t('Receipt')}</span>
                </Link>
              </Button>
            )}
          </div>
        ) : null
      }
    >
      <div className="space-y-2.5">
        <Card className="!p-3 sm:!p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-zinc-500">{typeLabel}</p>
              <p className="mt-0.5 text-sm font-semibold text-zinc-900">
                {s.customer?.name || '—'}
              </p>
              {s.customer?.code ? (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="mt-1.5 h-7 px-2.5 text-[11px] font-semibold gap-1 border-zinc-200 text-zinc-700 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors"
                >
                  <Link to={`/distributors/${s.customer.code}`}>
                    <BookOpen className="size-3" />
                    {t(isTransfer ? 'View shop' : customerIsDistributor ? 'Open ledger' : s.customer.code)}
                  </Link>
                </Button>
              ) : null}
            </div>
            <div className="text-right text-xs text-zinc-600">
              <p>{formatBusinessDate(s.businessDate)}</p>
              <p className="mt-0.5">{s.soldBy || '—'}</p>
            </div>
          </div>
          {isTransfer ? (
            <p className="mt-2.5 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] text-violet-800">
              Factory → shop stock issue — not a sale, no invoice or payment.
            </p>
          ) : (
            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-2.5 sm:grid-cols-4">
              <Fact label={t('Total')} value={money(s.totalAmount)} />
              <Fact label={t('Paid')} value={money(s.amountPaid)} tone="good" />
              <Fact
                label={t('Balance')}
                value={money(s.balanceDue)}
                tone={unpaid ? 'bad' : 'good'}
              />
              <Fact label={t('Margin')} value={`${s.grossMarginPercent}%`} />
            </div>
          )}
          {s.dispatchNotes ? (
            <p className="mt-2 text-[11px] text-zinc-600">{s.dispatchNotes}</p>
          ) : null}
        </Card>

        <div className={isTransfer ? 'space-y-3' : 'grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start'}>
          <div className={isTransfer ? '' : 'space-y-3 lg:col-span-7'}>
            <Card className="!p-3 sm:!p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  {t(
                    isTransfer
                      ? 'Stock issued'
                      : saleType === 'OPENING_BALANCE'
                        ? 'Opening balance'
                        : 'Goods',
                  )}
                </h2>
                <p className="text-[11px] text-zinc-500">
                  {s.lines.length > 0
                    ? `${s.lines.length} line${s.lines.length === 1 ? '' : 's'}`
                    : saleType === 'OPENING_BALANCE'
                      ? 'Money balance only'
                      : 'No lines'}
                </p>
              </div>
              <div className="mt-2 divide-y divide-zinc-100">
                {s.lines.length === 0 && Number(s.totalAmount) > 0.001 ? (
                  <div className="flex items-start justify-between gap-2 py-1.5 text-xs">
                    <p className="min-w-0 font-medium text-zinc-900">
                      {saleType === 'OPENING_BALANCE'
                        ? 'Opening receivable'
                        : 'Invoice balance'}
                    </p>
                    <p className="shrink-0 font-semibold tabular-nums">
                      {money(s.totalAmount)}
                    </p>
                  </div>
                ) : null}
                {s.lines.map((line) => {
                  const returnable = line.qty - line.qtyReturned
                  return (
                    <div
                      key={line.id}
                      className="flex items-center justify-between gap-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900">
                          {line.productName || line.sortColor || line.materialName || '—'}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {line.batchNumber ? `${line.batchNumber} · ` : ''}
                          {qtyDozenLabel(line.qty, line.uom, line.unitsPerDozen)}
                          {!isTransfer
                            ? ` · ${
                                isPieceUom(line.uom)
                                  ? `${money(
                                      dozenPriceFromUnit(
                                        line.unitPrice,
                                        perDozenOf(line.unitsPerDozen),
                                      ),
                                    )}/dz`
                                  : money(line.unitPrice)
                              }`
                            : ''}
                          {line.qtyReturned > 0
                            ? ` · ${qtyDozenLabel(line.qtyReturned, line.uom, line.unitsPerDozen)} returned`
                            : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        {!isTransfer ? (
                          <p className="font-semibold tabular-nums text-zinc-900">{money(line.lineTotal)}</p>
                        ) : null}
                        {canSell && !isTransfer && returnable > 0.001 ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-[11px] font-semibold gap-1 border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 hover:text-amber-900"
                            onClick={() => setReturningLine(line)}
                          >
                            <RotateCcw className="size-3" />
                            {t('Return')}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>

            {!isTransfer && s.returns.length > 0 ? (
              <Card className="!p-3 sm:!p-3.5">
                <h2 className="text-sm font-semibold">{t('Returns')}</h2>
                <div className="mt-2 divide-y divide-zinc-100">
                  {s.returns.map((ret) => (
                    <div
                      key={ret.id}
                      className="flex items-start justify-between gap-2 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900">
                          {REASON_COPY[ret.reason] ?? ret.reason}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {qtyDozenLabel(ret.qty, ret.uom)} · {ret.condition.toLowerCase()}
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums">
                        {money(ret.refundAmount)}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
          </div>

          {!isTransfer ? (
            <Card className="!p-3 sm:!p-3.5 lg:col-span-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">{t('Payments')}</h2>
                  <p className="text-[11px] text-zinc-600">
                    {unpaid
                      ? `${money(s.balanceDue)} owed · ${money(s.amountPaid)} collected`
                      : `${money(s.amountPaid)} collected`}
                  </p>
                </div>
                {canSell && unpaid ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 px-3 text-xs font-semibold gap-1.5"
                    onClick={() => setPayOpen(true)}
                  >
                    <CreditCard className="size-3.5" />
                    {t('Record payment')}
                  </Button>
                ) : null}
              </div>
              {payments.length > 0 ? (
                <div className="mt-2 divide-y divide-zinc-100">
                  {payments.map((row) => (
                    <div
                      key={String(row.id)}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900">
                          {methodLabel(row.paymentMethod)} · {money(row.amount)}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {formatWhen(row.receivedAt || row.recordedAt)}
                          {row.reference ? ` · ${row.reference}` : ''}
                        </p>
                      </div>
                      <Link
                        to={`${salesListPath}/${s.saleNumber}/receipt?p=${encodeURIComponent(String(row.id))}`}
                        className="shrink-0 text-[11px] font-semibold text-[var(--accent-strong)]"
                      >
                        Receipt
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-zinc-500">No payments yet.</p>
              )}
            </Card>
          ) : null}
        </div>

      {returningLine && (
        <ReturnDialog
          line={returningLine}
          onClose={() => setReturningLine(null)}
          onSaved={() => {
            setReturningLine(null)
            refresh()
          }}
        />
      )}

      {editOpen && (
        <EditSaleDialog
          sale={s}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false)
            refresh()
          }}
        />
      )}

      {payOpen && (
        <Dialog title="Record payment" onClose={() => setPayOpen(false)}>
          <DistributorPaymentForm
            distributorIdOrCode={s.customer?.code || s.customer?.id || ''}
            distributorName={s.customer?.name}
            totalOutstanding={s.balanceDue}
            advanceBalance={Number(s.customer?.advanceBalance || 0)}
            unpaid={[
              {
                saleNumber: s.saleNumber,
                businessDate: s.businessDate,
                totalAmount: s.totalAmount,
                amountPaid: s.amountPaid,
                balanceDue: s.balanceDue,
                paymentStatus: s.paymentStatus,
              },
            ]}
            onCancel={() => setPayOpen(false)}
            onSaved={() => {
              setPayOpen(false)
              refresh()
            }}
          />
        </Dialog>
      )}
      </div>
    </PageLayout>
  )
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
      <p className="text-[10px] font-medium text-zinc-500">{label}</p>
      <p
        className={
          'mt-0.5 text-sm font-semibold tabular-nums text-zinc-900 ' +
          (tone === 'good' ? 'text-teal-700' : tone === 'bad' ? 'text-red-700' : '')
        }
      >
        {value}
      </p>
    </div>
  )
}

function Dialog({
  title,
  children,
  onClose,
}: {
  title: string
  children: React.ReactNode
  onClose: () => void
}) {
  return (
    <UiDialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-5">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-base font-bold">{title}</DialogTitle>
        </DialogHeader>
        <div className="pt-1">{children}</div>
      </DialogContent>
    </UiDialog>
  )
}

function ReturnDialog({
  line,
  onClose,
  onSaved,
}: {
  line: SaleLine
  onClose: () => void
  onSaved: () => void
}) {
  const returnable = line.qty - line.qtyReturned
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('QUALITY_COMPLAINT')
  const [condition, setCondition] = useState('RESALEABLE')
  const [refundAmount, setRefundAmount] = useState('')
  const [reworkWeightKg, setReworkWeightKg] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const amount = Number(qty) || 0
  const defaultRefund = amount * line.unitPrice

  const submit = async () => {
    setError(null)
    setSaving(true)
    try {
      await api.post('/sales/returns', {
        saleLineId: line.id,
        qty: amount,
        reason,
        condition,
        refundAmount: refundAmount === '' ? undefined : Number(refundAmount),
        reworkWeightKg: reworkWeightKg === '' ? undefined : Number(reworkWeightKg),
        notes,
      })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not record the return'))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog title="Take goods back" onClose={onClose}>
      <p className="text-sm text-zinc-800">
        {line.batchNumber} · {qtyDozenLabel(returnable, line.uom, line.unitsPerDozen)} still returnable out of {qtyDozenLabel(line.qty, line.uom, line.unitsPerDozen)} sold.
      </p>

      <div className="mt-4 grid gap-4">
        <Field label={`Quantity coming back (${qtyDozenLabel(returnable, line.uom, line.unitsPerDozen)} max)`}>
          <div className="flex items-center gap-2">
            <input
              className="dgn-input flex-1"
              type="number"
              inputMode="decimal"
              max={returnable}
              min={0}
              step="any"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 px-3 text-xs font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
              onClick={() => setQty(String(returnable))}
            >
              Max
            </Button>
          </div>
        </Field>

        <Field label="Why is it coming back?">
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(REASON_COPY).map(([code, label]) => (
                <SelectItem key={code} value={code}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="What condition is it in?" hint={CONDITION_COPY[condition]}>
          <Select value={condition} onValueChange={setCondition}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="RESALEABLE">Good — can be sold again</SelectItem>
              <SelectItem value="REWORK">Damaged — recycle it</SelectItem>
              <SelectItem value="SCRAP">Unusable — write it off</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        {condition === 'REWORK' && (
          <Field
            label="Weight for regrind (kg)"
            hint="Leave blank to work it out from the product's standard weight"
          >
            <input
              className="dgn-input"
              type="number"
              inputMode="decimal"
              value={reworkWeightKg}
              onChange={(e) => setReworkWeightKg(e.target.value)}
            />
          </Field>
        )}

        <Field
          label="Refund / credit (₦)"
          hint={`Leave blank to credit the full ${money(defaultRefund)} originally charged`}
        >
          <input
            className="dgn-input"
            type="number"
            inputMode="decimal"
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            placeholder={String(defaultRefund || '')}
          />
        </Field>

        <Field label="What happened?" hint="Required — at least 5 characters">
          <textarea
            className="dgn-input"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="mt-5 flex items-center justify-end gap-2">
        <Button type="button" variant="outline" size="sm" className="h-9 px-4 text-xs font-semibold" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-9 px-5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800"
          disabled={saving || !(amount > 0) || notes.trim().length < 5}
          onClick={submit}
        >
          {saving ? 'Recording…' : 'Record return'}
        </Button>
      </div>
    </Dialog>
  )
}

function toDateInputValue(raw?: string | null) {
  if (!raw) return ''
  const s = String(raw).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  if (/^\d{6}$/.test(s)) {
    return `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}`
  }
  return ''
}

function EditSaleDialog({
  sale,
  onClose,
  onSaved,
}: {
  sale: SaleDetail
  onClose: () => void
  onSaved: () => void
}) {
  type EditableLine = {
    key: string
    id?: number
    productId: number
    productName: string
    uom: string
    unitsPerDozen: number
    qtyReturned: number
    qty: string
    pricePerUnit: string // for piece UOM we show price/dz and convert on save
  }

  const [customerId, setCustomerId] = useState(String(sale.customer?.id || ''))
  const [businessDate, setBusinessDate] = useState(toDateInputValue(sale.businessDate))
  const [discount, setDiscount] = useState(String(Number(sale.discount || 0)))
  const [notes, setNotes] = useState(sale.notes || sale.dispatchNotes || '')
  const [lines, setLines] = useState<EditableLine[]>(() =>
    (sale.lines || []).map((l) => {
      const per = perDozenOf(l.unitsPerDozen)
      const isPcs = isPieceUom(l.uom)
      return {
        key: `existing-${l.id}`,
        id: l.id,
        productId: Number(l.productId || 0),
        productName: l.productName || 'Product',
        uom: l.uom || 'pcs',
        unitsPerDozen: per,
        qtyReturned: Number(l.qtyReturned || 0),
        qty: String(isPcs ? +(Number(l.qty || 0) / per).toFixed(3) : Number(l.qty || 0)),
        pricePerUnit: String(
          isPcs ? dozenPriceFromUnit(Number(l.unitPrice || 0), per) : Number(l.unitPrice || 0),
        ),
      }
    }),
  )
  const [addingProductId, setAddingProductId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const modalUser = useAuthStore((s) => s.user)
  const modalOrgId = getEffectiveOrgId(modalUser)
  const customersQuery = useQuery({
    queryKey: ['distributors', modalOrgId],
    queryFn: async () => {
      const { data } = await api.get('/distributors')
      return (data.data || []) as Array<{ id: number; name: string; code?: string | null }>
    },
  })

  const sellableQuery = useQuery({
    queryKey: ['sellable-batches', modalOrgId],
    queryFn: async () => {
      const { data } = await api.get('/sales/sellable-batches')
      return (data.data || []) as Array<{
        productId: number
        productName: string
        uom: string
        unitsPerDozen?: number | null
        qtyAvailable: number
        sellingPrice?: number | null
        dozenPrice?: number | null
      }>
    },
  })

  const calcSubtotal = lines.reduce((sum, l) => {
    const q = Number(l.qty) || 0
    const p = Number(l.pricePerUnit) || 0
    return sum + q * p
  }, 0)
  const discNum = Math.max(0, Number(discount) || 0)
  const calcTotal = Math.max(0, calcSubtotal - discNum)
  const calcBalance = calcTotal - Number(sale.amountPaid || 0)

  const addLine = () => {
    const prod = (sellableQuery.data || []).find((p) => String(p.productId) === addingProductId)
    if (!prod) return
    const per = perDozenOf(prod.unitsPerDozen)
    const isPcs = isPieceUom(prod.uom)
    const unitPrice = Number(prod.sellingPrice || 0)
    const prodDozen = Number(prod.dozenPrice) || 0
    setLines((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}-${prod.productId}`,
        productId: prod.productId,
        productName: prod.productName,
        uom: prod.uom || 'pcs',
        unitsPerDozen: per,
        qtyReturned: 0,
        qty: '1',
        pricePerUnit: isPcs
          ? String(prodDozen > 0 ? prodDozen : (unitPrice > 0 ? dozenPriceFromUnit(unitPrice, per) : ''))
          : String(unitPrice > 0 ? unitPrice : ''),
      },
    ])
    setAddingProductId('')
  }

  const submit = async () => {
    setError(null)
    if (!customerId) {
      setError('Select a customer.')
      return
    }
    const payloadLines = lines
      .map((l) => {
        const isPcs = isPieceUom(l.uom)
        const enteredQty = Number(l.qty) || 0
        const qty = isPcs ? +(enteredQty * l.unitsPerDozen).toFixed(3) : +enteredQty.toFixed(3)
        const enteredPrice = Number(l.pricePerUnit) || 0
        // Piece goods are billed by the dozen price only — the backend derives
        // and stores the per-piece price. Non-piece goods still send a unit price.
        return {
          ...(l.id ? { id: l.id } : {}),
          productId: l.productId,
          qty,
          ...(isPcs
            ? { ...(enteredPrice > 0 ? { dozenPrice: enteredPrice } : {}) }
            : { unitPrice: +enteredPrice.toFixed(6) }),
        }
      })
      .filter((l) => l.qty > 0 && l.productId > 0)

    setSaving(true)
    try {
      await api.patch(`/sales/${sale.saleNumber}`, {
        customerId: Number(customerId),
        businessDate: businessDate || undefined,
        discount: discNum,
        notes: notes.trim() || null,
        lines: payloadLines,
      })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      setError(String((body && body.err) || 'Could not update sale'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog title={`Edit sale · ${sale.saleNumber}`} onClose={onClose}>
      <div className="space-y-4">
        {/* Customer & Date */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-zinc-700">Customer</Label>
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger className="h-9 w-full rounded-lg border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 shadow-none">
                <SelectValue placeholder={sale.customer?.name || 'Select customer'} />
              </SelectTrigger>
              <SelectContent>
                {(customersQuery.data || []).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                    {c.code ? ` (${c.code})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-zinc-700">Date</Label>
            <Input
              type="date"
              className="h-9 w-full rounded-lg border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 shadow-none"
              value={businessDate}
              onChange={(e) => setBusinessDate(e.target.value)}
            />
          </div>
        </div>

        {/* Items */}
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/80 px-3.5 py-2.5">
            <p className="text-xs font-semibold text-zinc-900">Items</p>
            <p className="text-[11px] text-zinc-500">Stock &amp; balance update on save</p>
          </div>

          {lines.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-zinc-500">
              No items yet — add one below.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100">
              <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_96px_124px_100px_36px] gap-2 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <span>Product</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Price</span>
                <span className="text-right">Total</span>
                <span />
              </div>

              {lines.map((l) => {
                const isPcs = isPieceUom(l.uom)
                const q = Number(l.qty) || 0
                const p = Number(l.pricePerUnit) || 0
                const lineTotal = q * p
                const minQty = isPcs ? +(l.qtyReturned / l.unitsPerDozen).toFixed(3) : l.qtyReturned
                return (
                  <div
                    key={l.key}
                    className="grid grid-cols-1 gap-2 px-3.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_96px_124px_100px_36px] sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-zinc-900">{l.productName}</p>
                      <p className="text-[10px] text-zinc-500">
                        {isPcs ? 'Sold per dozen' : `Sold per ${l.uom}`}
                        {l.qtyReturned > 0 ? ` · ${qtyDozenLabel(l.qtyReturned, l.uom, l.unitsPerDozen)} returned` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 sm:block">
                      <span className="w-16 text-[11px] font-medium text-zinc-500 sm:hidden">
                        Qty ({isPcs ? 'dz' : l.uom})
                      </span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min={minQty || 0}
                        step="any"
                        aria-label={`Qty (${isPcs ? 'dz' : l.uom})`}
                        className="h-9 rounded-lg border-zinc-200 bg-white text-right text-xs font-medium tabular-nums shadow-none"
                        value={l.qty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x) => (x.key === l.key ? { ...x, qty: e.target.value } : x)),
                          )
                        }
                      />
                    </div>

                    <div className="flex items-center gap-2 sm:block">
                      <span className="w-16 text-[11px] font-medium text-zinc-500 sm:hidden">
                        {isPcs ? '₦ / dz' : `₦ / ${l.uom}`}
                      </span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        aria-label={isPcs ? 'Price per dozen' : `Price per ${l.uom}`}
                        className="h-9 rounded-lg border-zinc-200 bg-white text-right text-xs font-medium tabular-nums shadow-none"
                        value={l.pricePerUnit}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x) =>
                              x.key === l.key ? { ...x, pricePerUnit: e.target.value } : x,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between sm:block sm:text-right">
                      <span className="text-[11px] text-zinc-500 sm:hidden">Total</span>
                      <span className="text-xs font-semibold tabular-nums text-zinc-900">
                        {money(lineTotal)}
                      </span>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={l.qtyReturned > 0}
                        title={l.qtyReturned > 0 ? 'Cannot remove a line with returned goods' : 'Remove item'}
                        className="h-8 w-8 p-0 text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                        onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Add item bar */}
          <div className="flex items-center gap-2 border-t border-zinc-100 bg-zinc-50/50 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <Select value={addingProductId} onValueChange={setAddingProductId}>
                <SelectTrigger className="h-9 rounded-lg border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 shadow-none">
                  <SelectValue placeholder="Add another item from stock…" />
                </SelectTrigger>
                <SelectContent>
                  {(sellableQuery.data || []).map((p) => (
                    <SelectItem key={p.productId} value={String(p.productId)}>
                      {p.productName} ({qtyDozenLabel(p.qtyAvailable, p.uom, p.unitsPerDozen)} left)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!addingProductId}
              className="h-9 shrink-0 gap-1.5 rounded-lg border-zinc-200 bg-white px-3.5 text-xs font-semibold"
              onClick={addLine}
            >
              <Plus className="size-3.5" />
              Add
            </Button>
          </div>
        </div>

        {/* Discount & Totals */}
        <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-zinc-700">Discount (₦)</Label>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className="h-9 rounded-lg border-zinc-200 bg-white text-xs font-medium tabular-nums shadow-none"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-xs space-y-1">
            <div className="flex justify-between text-zinc-500">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium text-zinc-700">{money(calcSubtotal)}</span>
            </div>
            {discNum > 0 && (
              <div className="flex justify-between text-zinc-500">
                <span>Discount</span>
                <span className="tabular-nums text-zinc-700">−{money(discNum)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-zinc-200 pt-1.5 text-sm font-semibold text-zinc-900">
              <span>New total</span>
              <span className="tabular-nums">{money(calcTotal)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>Balance due (paid {money(sale.amountPaid)})</span>
              <span className={`tabular-nums font-semibold ${calcBalance > 0.01 ? 'text-red-600' : 'text-emerald-700'}`}>
                {money(calcBalance)}
              </span>
            </div>
          </div>
        </div>

        {/* Notes */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-zinc-700">Notes</Label>
          <textarea
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
            rows={2}
            placeholder="Optional note about this sale…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-700">{error}</p>}

      <div className="mt-5 flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
        <Button type="button" variant="outline" size="sm" className="h-9 px-4 text-xs font-semibold" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-9 px-5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800"
          disabled={saving || !customerId}
          onClick={submit}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </Dialog>
  )
}
