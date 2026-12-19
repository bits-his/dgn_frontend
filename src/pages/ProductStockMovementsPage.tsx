import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import CustomTable1 from '@/components/CustomTable1'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { formatDateTime } from '@/lib/dates'
import { fmtDozenPcs, isPieceUom, perDozenOf } from '@/lib/units'
import { cn } from '@/lib/utils'

type Mismatch = {
  code: string
  message: string
  balanceOnHand?: number
  ledgerNet?: number
  batchRemainingSum?: number
  delta?: number
}

type Movement = {
  id: number
  direction: string
  qty: number
  uom: string
  reason: string
  referenceType: string | null
  referenceId: number | null
  notes: string | null
  businessDate: string | null
  createdAt: string
  batchNumber: string | null
  locationName: string | null
  createdBy: string | null
}

type ProductStockData = {
  product: {
    id: number
    code: string | null
    name: string
    uom: string
    unitsPerDozen: number
  }
  balanceOnHand: number
  ledgerNet: number
  totalIn: number
  totalOut: number
  batchRemainingSum: number
  mismatches: Mismatch[]
  hasMismatch: boolean
  balanceLines: Array<{
    id: number
    qtyOnHand: number
    locationName: string | null
    batchNumber: string | null
    batchQtyRemaining: number | null
  }>
  movements: Movement[]
}

function fmt(n: number) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 3 })
}

export function ProductStockMovementsPage() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canAdjust = hasPermission(user, 'inventory.adjust')

  const [direction, setDirection] = useState('')
  const [reason, setReason] = useState('')
  const [reconcileOpen, setReconcileOpen] = useState(false)
  const [correctOnHand, setCorrectOnHand] = useState('')
  const [notes, setNotes] = useState('')
  const [reasonCode, setReasonCode] = useState('STOCK_COUNT')
  const [formError, setFormError] = useState('')
  const [banner, setBanner] = useState('')

  const detail = useQuery({
    queryKey: ['product-stock-movements', productId, direction, reason],
    enabled: Boolean(productId),
    queryFn: async () => {
      const params = new URLSearchParams()
      if (direction) params.set('direction', direction)
      if (reason) params.set('reason', reason)
      const { data } = await api.get(
        `/inventory/products/${productId}/movements?${params.toString()}`,
      )
      return data.data as ProductStockData
    },
  })

  const d = detail.data
  const product = d?.product

  const reconcile = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/inventory/products/${productId}/reconcile`, {
        correctOnHand: Number(correctOnHand),
        notes,
        reasonCode,
      })
      return data
    },
    onSuccess: async (data) => {
      setBanner(data.message || 'Reconciled')
      setReconcileOpen(false)
      setNotes('')
      setFormError('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['product-stock-movements', productId] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-balances'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] }),
        queryClient.invalidateQueries({ queryKey: ['sellable-batches'] }),
      ])
    },
    onError: (err: unknown) => {
      const axiosErr = err as {
        response?: { data?: { err?: string; errors?: Record<string, string> } }
      }
      const errors = axiosErr.response?.data?.errors
      setFormError(
        axiosErr.response?.data?.err ||
          (errors && Object.values(errors)[0]) ||
          'Could not reconcile',
      )
    },
  })

  const syncBatches = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/inventory/products/${productId}/sync-batches`)
      return data
    },
    onSuccess: (data) => {
      setBanner(data.message || 'Batch remaining synced')
      queryClient.invalidateQueries({ queryKey: ['product-stock-movements', productId] })
      queryClient.invalidateQueries({ queryKey: ['sellable-batches'] })
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { err?: string } } }
      setBanner(axiosErr.response?.data?.err || 'Could not sync batches')
    },
  })

  const openReconcile = () => {
    setCorrectOnHand(String(d?.balanceOnHand ?? 0))
    setNotes('')
    setReasonCode('STOCK_COUNT')
    setFormError('')
    setReconcileOpen(true)
  }

  const deltaPreview = useMemo(() => {
    const target = Number(correctOnHand)
    const before = Number(d?.balanceOnHand || 0)
    if (!Number.isFinite(target)) return null
    return +(target - before).toFixed(3)
  }, [correctOnHand, d?.balanceOnHand])

  const ledgerDeltaPreview = useMemo(() => {
    const target = Number(correctOnHand)
    const ledgerBefore = Number(d?.ledgerNet || 0)
    if (!Number.isFinite(target)) return null
    return +(target - ledgerBefore).toFixed(3)
  }, [correctOnHand, d?.ledgerNet])

  const columns = useMemo<ColumnDef<Movement>[]>(
    () => [
      {
        id: 'when',
        header: 'When',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-[11px] font-medium tabular-nums text-zinc-700">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'dir',
        header: 'Type',
        cell: ({ row }) => {
          const inn = row.original.direction === 'IN'
          return (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold',
                inn ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900',
              )}
            >
              {inn ? (
                <ArrowDownLeft className="size-2.5" />
              ) : (
                <ArrowUpRight className="size-2.5" />
              )}
              {row.original.direction}
            </span>
          )
        },
      },
      {
        id: 'qty',
        header: 'Qty',
        cell: ({ row }) => {
          const inn = row.original.direction === 'IN'
          const qty = Number(row.original.qty || 0)
          const pieceUom = isPieceUom(row.original.uom || product?.uom)
          const per = perDozenOf(product?.unitsPerDozen)

          if (!pieceUom) {
            return (
              <span
                className={cn(
                  'font-bold tabular-nums text-[11px] whitespace-nowrap',
                  inn ? 'text-emerald-700' : 'text-amber-800',
                )}
              >
                {inn ? '+' : '−'}
                {fmt(qty)} {row.original.uom}
              </span>
            )
          }

          const dz = Math.floor(qty / per)
          const rem = Math.round(qty % per)
          const remLabel = rem > 0 ? `${rem} ${rem === 1 ? 'pc' : 'pcs'}` : ''
          const dzLabel =
            dz > 0 && rem > 0 ? `${dz} dz ${remLabel}` : dz > 0 ? `${dz} dz` : remLabel || '0 pc'

          return (
            <span className="whitespace-nowrap tabular-nums text-[11px]">
              <span className={cn('font-bold', inn ? 'text-emerald-700' : 'text-amber-800')}>
                {inn ? '+' : '−'}
                {dzLabel}
              </span>
              <span className="text-[10px] text-zinc-400 ml-1">({fmt(qty)} pc)</span>
            </span>
          )
        },
      },
      {
        id: 'reason',
        header: 'Reason',
        cell: ({ row }) => (
          <span className="text-[11px] whitespace-nowrap">
            <span className="font-semibold text-zinc-900">{row.original.reason}</span>
            {row.original.referenceType ? (
              <span className="text-[10px] text-zinc-500 ml-1">
                · {row.original.referenceType}
                {row.original.referenceId != null ? ` #${row.original.referenceId}` : ''}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'batch',
        header: 'Batch',
        cell: ({ row }) =>
          row.original.batchNumber ? (
            <Link
              to={`/batches/${encodeURIComponent(row.original.batchNumber)}`}
              className="font-mono text-[11px] font-semibold text-[var(--accent-strong)] hover:underline whitespace-nowrap"
            >
              {row.original.batchNumber}
            </Link>
          ) : (
            <span className="text-[11px] text-zinc-400">—</span>
          ),
      },
      {
        id: 'location',
        header: 'Location',
        cell: ({ row }) => (
          <span className="text-[11px] text-zinc-700 whitespace-nowrap">
            {row.original.locationName || '—'}
          </span>
        ),
      },
      {
        id: 'by',
        header: 'By',
        cell: ({ row }) => (
          <span className="text-[11px] text-zinc-600 whitespace-nowrap">
            {row.original.createdBy || '—'}
          </span>
        ),
      },
      {
        id: 'notes',
        header: 'Notes',
        cell: ({ row }) => (
          <span
            title={row.original.notes || undefined}
            className="text-[11px] text-zinc-500 line-clamp-1 max-w-[14rem]"
          >
            {row.original.notes || '—'}
          </span>
        ),
      },
    ],
    [product?.uom, product?.unitsPerDozen],
  )

  return (
    <PageLayout
      title={product ? product.name : 'Product movements'}
      description={
        product
          ? `${product.code || 'Product'} · IN/OUT history & reconcile`
          : 'Loading…'
      }
      actions={
        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          {canAdjust && d?.hasMismatch ? (
            <>
              {d.mismatches.some((m) => m.code === 'BALANCE_VS_BATCH') ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 gap-1 text-[11px] font-semibold"
                  disabled={syncBatches.isPending}
                  onClick={() => syncBatches.mutate()}
                >
                  <RefreshCw className="size-3" />
                  Sync batches
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 gap-1 text-[11px] font-semibold"
                onClick={openReconcile}
              >
                Reconcile
              </Button>
            </>
          ) : canAdjust ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 gap-1 text-[11px] font-semibold"
              onClick={openReconcile}
            >
              Reconcile
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2.5 gap-1 text-[11px] font-semibold"
            onClick={() => navigate('/inventory')}
          >
            <ArrowLeft className="size-3" />
            Inventory
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        {banner ? (
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
              <span>{banner}</span>
            </div>
            <button
              type="button"
              className="cursor-pointer pl-2 text-emerald-700 hover:text-emerald-950"
              onClick={() => setBanner('')}
            >
              ×
            </button>
          </div>
        ) : null}

        {d?.hasMismatch ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-2 space-y-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-950">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>Mismatch detected</span>
              <span className="font-normal text-amber-800/80">
                — Use Reconcile to align balances, ledger net, and batches.
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-amber-900">
              {d.mismatches.map((m) => (
                <span key={m.code}>{m.message}</span>
              ))}
            </div>
          </div>
        ) : d && !detail.isLoading ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900 flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 shrink-0" />
            Balances, ledger net, and batch remaining agree.
          </div>
        ) : null}

        {/* Compact 4-column summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 rounded-lg border border-zinc-200 bg-white overflow-hidden">
          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              On hand
            </p>
            <div className="mt-0.5 flex items-baseline gap-1.5 flex-wrap">
              <span className="text-sm font-bold tabular-nums text-emerald-700">
                {product
                  ? isPieceUom(product.uom)
                    ? fmtDozenPcs(d?.balanceOnHand || 0, product.unitsPerDozen)
                    : `${fmt(d?.balanceOnHand || 0)} ${product.uom || ''}`.trim()
                  : '—'}
              </span>
              {product && isPieceUom(product.uom) ? (
                <span className="text-[10px] tabular-nums text-zinc-400">
                  {fmt(d?.balanceOnHand || 0)} pc
                </span>
              ) : null}
            </div>
          </div>

          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Ledger net
            </p>
            <div className="mt-0.5 flex items-baseline gap-1.5 flex-wrap">
              <span
                className={cn(
                  'text-sm font-bold tabular-nums',
                  d?.mismatches.some((m) => m.code === 'BALANCE_VS_LEDGER')
                    ? 'text-red-600'
                    : 'text-zinc-900',
                )}
              >
                {product && isPieceUom(product.uom)
                  ? fmtDozenPcs(d?.ledgerNet || 0, product.unitsPerDozen)
                  : fmt(d?.ledgerNet || 0)}
              </span>
              <span className="text-[10px] tabular-nums text-zinc-400">
                IN {fmt(d?.totalIn || 0)} · OUT {fmt(d?.totalOut || 0)}
              </span>
            </div>
          </div>

          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Batch remaining
            </p>
            <div className="mt-0.5 flex items-baseline gap-1.5 flex-wrap">
              <span
                className={cn(
                  'text-sm font-bold tabular-nums',
                  d?.mismatches.some((m) => m.code === 'BALANCE_VS_BATCH')
                    ? 'text-red-600'
                    : 'text-zinc-900',
                )}
              >
                {product && isPieceUom(product.uom)
                  ? fmtDozenPcs(d?.batchRemainingSum || 0, product.unitsPerDozen)
                  : fmt(d?.batchRemainingSum || 0)}
              </span>
              {product && isPieceUom(product.uom) ? (
                <span className="text-[10px] tabular-nums text-zinc-400">
                  {fmt(d?.batchRemainingSum || 0)} pc
                </span>
              ) : null}
            </div>
          </div>

          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Movements
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-zinc-900">
              {d?.movements?.length || 0}
            </p>
          </div>
        </div>

        {/* Compact balance lines chips */}
        {d?.balanceLines?.length ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50/60 px-2.5 py-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mr-1">
              Balances:
            </span>
            {d.balanceLines.map((line) => (
              <span
                key={line.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-700"
              >
                <span className="text-zinc-500">{line.locationName || 'Location'}</span>
                {line.batchNumber ? (
                  <Link
                    to={`/batches/${encodeURIComponent(line.batchNumber)}`}
                    className="font-mono font-semibold text-[var(--accent-strong)] hover:underline"
                  >
                    {line.batchNumber}
                  </Link>
                ) : null}
                <span className="font-bold tabular-nums text-emerald-700">
                  {isPieceUom(product?.uom)
                    ? fmtDozenPcs(line.qtyOnHand, product?.unitsPerDozen)
                    : fmt(line.qtyOnHand)}
                </span>
                {isPieceUom(product?.uom) ? (
                  <span className="text-[10px] tabular-nums text-zinc-400">
                    ({fmt(line.qtyOnHand)} pc)
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        ) : null}

        {/* Compact filters toolbar */}
        <div className="flex flex-wrap gap-1.5 items-center justify-between">
          <div className="flex flex-wrap gap-1.5 items-center">
            <Select
              value={direction || 'all'}
              onValueChange={(v) => setDirection(v === 'all' ? '' : v)}
            >
              <SelectTrigger className="h-7 w-[6.5rem] text-[11px]">
                <SelectValue placeholder="Direction" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="IN">IN</SelectItem>
                <SelectItem value="OUT">OUT</SelectItem>
              </SelectContent>
            </Select>
            <Select value={reason || 'all'} onValueChange={(v) => setReason(v === 'all' ? '' : v)}>
              <SelectTrigger className="h-7 w-[9rem] text-[11px]">
                <SelectValue placeholder="Reason" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All reasons</SelectItem>
                {[
                  'PRODUCTION',
                  'SALE',
                  'TRANSFER',
                  'ADJUSTMENT',
                  'RETURN',
                  'RECEIVING',
                  'WASTE',
                ].map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="text-[11px] text-zinc-500 tabular-nums">
            {d?.movements?.length || 0} movements
          </span>
        </div>

        <CustomTable1
          data={d?.movements || []}
          columns={columns}
          loading={detail.isLoading}
          card={true}
        />
      </div>

      <Dialog open={reconcileOpen} onOpenChange={setReconcileOpen}>
        <DialogContent className="max-h-[92vh] w-[min(90vw,26rem)] max-w-[min(90vw,26rem)] overflow-y-auto p-3.5 sm:p-4">
          <DialogHeader className="mb-0 pb-2 border-b border-zinc-100">
            <DialogTitle className="text-sm font-bold">Reconcile stock</DialogTitle>
            <DialogDescription className="text-[11px] text-muted-foreground mt-0.5">
              Set the correct physical on hand. Balances, ledger net, and batch remaining will all be
              reconciled to this count.
            </DialogDescription>
          </DialogHeader>

          <form
            className="mt-2.5 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              setFormError('')
              if (!(Number(correctOnHand) >= 0)) {
                setFormError('Enter a valid on-hand quantity.')
                return
              }
              if (notes.trim().length < 5) {
                setFormError('Add a short note (at least 5 characters).')
                return
              }
              reconcile.mutate()
            }}
          >
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-200 bg-zinc-50/80 p-2.5 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  System on hand
                </p>
                <p className="font-bold tabular-nums mt-0.5">
                  {product && isPieceUom(product.uom)
                    ? fmtDozenPcs(d?.balanceOnHand || 0, product.unitsPerDozen)
                    : fmt(d?.balanceOnHand || 0)}
                </p>
                {product && isPieceUom(product.uom) ? (
                  <p className="text-[10px] tabular-nums text-zinc-500">
                    {fmt(d?.balanceOnHand || 0)} pc
                  </p>
                ) : null}
              </div>
              <div className="border-l border-zinc-200 pl-2.5">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Ledger net
                </p>
                <p className="font-bold tabular-nums mt-0.5">
                  {product && isPieceUom(product.uom)
                    ? fmtDozenPcs(d?.ledgerNet || 0, product.unitsPerDozen)
                    : fmt(d?.ledgerNet || 0)}
                </p>
                {product && isPieceUom(product.uom) ? (
                  <p className="text-[10px] tabular-nums text-zinc-500">
                    {fmt(d?.ledgerNet || 0)} pc
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Correct on hand ({product?.uom || 'pc'})
              </label>
              <Input
                type="number"
                step="any"
                min={0}
                className="h-10 text-sm font-semibold tabular-nums"
                value={correctOnHand}
                onChange={(e) => setCorrectOnHand(e.target.value)}
                autoFocus
              />
              {deltaPreview != null && Math.abs(deltaPreview) > 0.0001 ? (
                <p className="mt-1 text-[11px] text-zinc-600">
                  Balance change:{' '}
                  <strong>
                    {deltaPreview > 0 ? '+' : '−'}
                    {Math.abs(deltaPreview)} {product?.uom || 'pc'}
                  </strong>
                  {product && isPieceUom(product.uom) ? (
                    <span className="text-zinc-500">
                      {' '}
                      ({fmtDozenPcs(Math.abs(deltaPreview), product.unitsPerDozen)})
                    </span>
                  ) : null}
                </p>
              ) : null}
              {ledgerDeltaPreview != null && Math.abs(ledgerDeltaPreview) > 0.0001 ? (
                <p className="mt-1 text-[11px] text-zinc-600">
                  Will post ledger ADJUSTMENT {ledgerDeltaPreview > 0 ? 'IN' : 'OUT'}{' '}
                  <strong>
                    {Math.abs(ledgerDeltaPreview)} {product?.uom || 'pc'}
                  </strong>
                  {product && isPieceUom(product.uom) ? (
                    <span className="text-zinc-500">
                      {' '}
                      ({fmtDozenPcs(Math.abs(ledgerDeltaPreview), product.unitsPerDozen)})
                    </span>
                  ) : null}
                </p>
              ) : null}
              {(deltaPreview == null || Math.abs(deltaPreview) <= 0.0001) &&
              (ledgerDeltaPreview == null || Math.abs(ledgerDeltaPreview) <= 0.0001) ? (
                <p className="mt-1 text-[11px] text-zinc-500">
                  No balance or ledger change — will only sync batch remaining.
                </p>
              ) : null}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Reason</label>
              <Select value={reasonCode} onValueChange={setReasonCode}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['STOCK_COUNT', 'DATA_ENTRY_ERROR', 'DAMAGE', 'OTHER'].map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Note (required)
              </label>
              <Input
                className="h-9 text-xs"
                placeholder="e.g. stock take 21 Oct"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {formError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                {formError}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={reconcile.isPending}
                onClick={() => setReconcileOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={reconcile.isPending}>
                {reconcile.isPending ? 'Saving…' : 'Confirm reconcile'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </PageLayout>
  )
}
