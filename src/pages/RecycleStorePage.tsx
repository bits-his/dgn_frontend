import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import {
  AlertTriangle,
  CheckCircle2,
  History,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { api } from '@/lib/api'
import { getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { PageLayout } from '@/components/PageLayout'
import { InitialRmStockDialog } from '@/components/InitialRmStockDialog'
import CustomTable1 from '@/components/CustomTable1'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { StatPill } from '@/components/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SORT_COLORS } from '@/lib/sortColors'
import { materialKindLabel } from '@/lib/materialLabels'

type BatchColorItem = {
  id?: number
  color: string
  qtyCrushed?: number | string
  qtyWashed?: number | string
  qtyDried?: number | string
  qtyAvailable?: number | string | null
}

type BatchItem = {
  id: number
  batchNumber: string
  batchType: string
  qtyRemaining: number | string
  availableKg?: number | string | null
  sortColor?: string | null
  colorItems?: BatchColorItem[]
  material?: { name?: string | null } | null
  businessDate?: string | null
  createdAt?: string | null
}

function formatBizDate(raw?: string | null) {
  if (!raw) return '—'
  const str = String(raw).trim()
  if (/^\d{6}$/.test(str)) {
    const yy = Number(str.slice(0, 2))
    const mm = Number(str.slice(2, 4))
    const dd = Number(str.slice(4, 6))
    const d = new Date(2000 + yy, Math.max(0, mm - 1), dd)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    }
  }
  const d = new Date(str)
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  }
  return str
}

function colorItemAvailable(item: BatchColorItem) {
  if (item.qtyAvailable !== undefined && item.qtyAvailable !== null) {
    return Number(item.qtyAvailable) || 0
  }
  return Number(item.qtyDried ?? item.qtyWashed ?? item.qtyCrushed ?? 0)
}

function batchAvailable(batch?: BatchItem | null) {
  return Number(batch?.availableKg ?? batch?.qtyRemaining ?? 0)
}

function colorName(code?: string | null) {
  if (!code) return ''
  return SORT_COLORS.find((c) => c.code === code)?.name || code
}

const COLOR_HEX: Record<string, string> = {
  WHITE: '#f8fafc',
  CLEAR: '#e2e8f0',
  TRANSPARENT: '#e2e8f0',
  BLACK: '#18181b',
  BLUE: '#2563eb',
  SKY_BLUE: '#38bdf8',
  LIGHT_BLUE: '#60a5fa',
  DARK_BLUE: '#1e3a8a',
  NAVY: '#1e3a8a',
  RED: '#dc2626',
  GREEN: '#16a34a',
  LIGHT_GREEN: '#4ade80',
  DARK_GREEN: '#166534',
  YELLOW: '#eab308',
  ORANGE: '#f97316',
  PURPLE: '#9333ea',
  PINK: '#ec4899',
  BROWN: '#92400e',
  GREY: '#6b7280',
  GRAY: '#6b7280',
  SILVER: '#cbd5e1',
  GOLD: '#ca8a04',
}

function colorHex(code?: string | null) {
  const key = String(code || '').trim().toUpperCase().replace(/[\s-]+/g, '_')
  return COLOR_HEX[key] || '#94a3b8'
}

function stageLabel(batchType?: string | null) {
  const t = String(batchType || '').toUpperCase()
  if (t === 'WASH' || t === 'WASHED') return 'Washed'
  if (t === 'RECRUSH' || t === 'RECRUSHED') return 'Re-crushed'
  if (t === 'CRUSH' || t === 'CRUSHED') return 'Crushed'
  if (t === 'DRY' || t === 'DRIED') return 'Dried'
  if (t === 'RECYCLE' || t === 'RECYCLED') return 'Pellets'
  if (t === 'PELLET' || t === 'PELLETS') return 'Pellets'
  return materialKindLabel({ batchType }) || batchType || '—'
}

type RecycleColorRow = BatchItem & {
  rowKey: string
  colorCode: string
  colorLabel: string
  colorDot: string
  stage: string
  colorQty: number
  isMerged?: boolean
  batchCount?: number
  batchNumbers?: string[]
}

function fmt(n: number, digits = 1) {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  })
}

export function RecycleStorePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const canAddInitialStock = Boolean(
    user?.isPlatformAdmin || user?.roleCode === 'ADMIN' || user?.roleCode === 'FACTORY_MANAGER',
  )
  const mergeByColor = Boolean(user?.organization?.mergeRecycleStoreByColor)
  const [search, setSearch] = useState('')
  const [initialOpen, setInitialOpen] = useState(false)
  const [successBanner, setSuccessBanner] = useState('')
  const [errorBanner, setErrorBanner] = useState('')

  const [transferBatch, setTransferBatch] = useState<RecycleColorRow | null>(null)
  const [transferDest, setTransferDest] = useState<'material_store' | 'recycling'>('material_store')
  const [transferQty, setTransferQty] = useState('')
  const [transferError, setTransferError] = useState('')
  const [transferring, setTransferring] = useState(false)

  const [writeOffBatch, setWriteOffBatch] = useState<RecycleColorRow | null>(null)
  const [writeOffQty, setWriteOffQty] = useState('')
  const [writeOffConfirm, setWriteOffConfirm] = useState(false)
  const [writeOffError, setWriteOffError] = useState('')
  const [writingOff, setWritingOff] = useState(false)

  const recycleStoreQuery = useQuery({
    queryKey: ['recycle-store', orgId],
    queryFn: async () => {
      const { data } = await api.get('/recycle-store')
      return (data.data || []) as BatchItem[]
    },
  })

  const recycleBatches = recycleStoreQuery.data || []
  const totalRecycleKg = useMemo(
    () => recycleBatches.reduce((sum, b) => sum + batchAvailable(b), 0),
    [recycleBatches],
  )

  const colorRows = useMemo<RecycleColorRow[]>(() => {
    const out: RecycleColorRow[] = []
    for (const batch of recycleBatches) {
      const avail = batchAvailable(batch)
      const stage = stageLabel(batch.batchType)
      const items = Array.isArray(batch.colorItems) ? batch.colorItems : []
      const activeItems = items.filter((item) => {
        const qty = colorItemAvailable(item)
        return item.color && qty > 0.001
      })
      if (activeItems.length > 0) {
        for (const item of activeItems) {
          const code = String(item.color).trim()
          const qty = colorItemAvailable(item)
          out.push({
            ...batch,
            rowKey: `${batch.id}-${code}`,
            colorCode: code,
            colorLabel: colorName(code),
            colorDot: colorHex(code),
            stage,
            colorQty: qty,
          })
        }
      } else {
        const code = String(batch.sortColor || '').trim()
        out.push({
          ...batch,
          rowKey: `${batch.id}-single`,
          colorCode: code,
          colorLabel: colorName(code) || 'Unspecified',
          colorDot: colorHex(code),
          stage,
          colorQty: avail,
        })
      }
    }
    return out
  }, [recycleBatches])

  const displayRows = useMemo<RecycleColorRow[]>(() => {
    if (!mergeByColor) return colorRows
    const grouped = new Map<
      string,
      RecycleColorRow & { _stages: Set<string>; _batches: Set<string> }
    >()
    for (const row of colorRows) {
      const codeKey = String(row.colorCode || row.colorLabel || row.rowKey).trim().toUpperCase()
      const existing = grouped.get(codeKey)
      if (!existing) {
        grouped.set(codeKey, {
          ...row,
          rowKey: `merged-${codeKey}`,
          isMerged: true,
          batchCount: 1,
          batchNumbers: [row.batchNumber],
          _stages: new Set([row.stage]),
          _batches: new Set([row.batchNumber]),
        })
      } else {
        existing.colorQty = +(existing.colorQty + row.colorQty).toFixed(3)
        existing._stages.add(row.stage)
        existing._batches.add(row.batchNumber)
        existing.batchCount = existing._batches.size
        existing.batchNumbers = Array.from(existing._batches)
        existing.stage = Array.from(existing._stages).join(' / ')
      }
    }
    return Array.from(grouped.values()).map(({ _stages, _batches, ...rest }) => rest)
  }, [colorRows, mergeByColor])

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return displayRows
    return displayRows.filter((b) => {
      return (
        b.batchNumber.toLowerCase().includes(q) ||
        (b.batchNumbers || []).some((bn) => bn.toLowerCase().includes(q)) ||
        b.colorLabel.toLowerCase().includes(q) ||
        b.stage.toLowerCase().includes(q) ||
        String(b.material?.name || '').toLowerCase().includes(q)
      )
    })
  }, [displayRows, search])

  const openTransferModal = (row: RecycleColorRow) => {
    setTransferBatch(row)
    setTransferDest('material_store')
    setTransferQty(String(row.colorQty))
    setTransferError('')
  }

  const openWriteOffModal = (row: RecycleColorRow) => {
    setWriteOffBatch(row)
    setWriteOffQty(String(row.colorQty))
    setWriteOffConfirm(false)
    setWriteOffError('')
  }

  const closeWriteOffModal = () => {
    if (writingOff) return
    setWriteOffBatch(null)
    setWriteOffQty('')
    setWriteOffConfirm(false)
    setWriteOffError('')
  }

  const reviewWriteOff = (e: FormEvent) => {
    e.preventDefault()
    if (!writeOffBatch) return
    const available = writeOffBatch.colorQty
    const qty = Number(writeOffQty)
    if (!(qty > 0)) {
      setWriteOffError('Enter how many kg to write off.')
      return
    }
    if (qty > available + 0.001) {
      setWriteOffError(`Only ${fmt(available, 1)} kg available for ${writeOffBatch.colorLabel}.`)
      return
    }
    setWriteOffError('')
    setWriteOffConfirm(true)
  }

  const handleWriteOff = async () => {
    if (!writeOffBatch) return
    const qty = Number(writeOffQty)
    setWritingOff(true)
    setWriteOffError('')
    setErrorBanner('')
    setSuccessBanner('')
    try {
      const { data } = writeOffBatch.isMerged
        ? await api.post('/recycle-store/write-off-merged', {
            colorCode: writeOffBatch.colorCode || writeOffBatch.colorLabel,
            qty,
          })
        : await api.post(
            `/recycle-store/${encodeURIComponent(writeOffBatch.batchNumber)}/write-off`,
            { qty },
          )
      setSuccessBanner(
        data.message ||
          `Wrote off ${fmt(qty, 1)} kg (${writeOffBatch.colorLabel})`,
      )
      setWriteOffBatch(null)
      setWriteOffQty('')
      setWriteOffConfirm(false)
      await queryClient.invalidateQueries({ queryKey: ['recycle-store'] })
      await queryClient.invalidateQueries({ queryKey: ['recycle-store-history'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { err?: string; message?: string } } }
      setWriteOffError(
        axiosErr.response?.data?.err ||
          axiosErr.response?.data?.message ||
          'Could not write off this lot',
      )
      setWriteOffConfirm(false)
    } finally {
      setWritingOff(false)
    }
  }

  const closeTransferModal = () => {
    if (transferring) return
    setTransferBatch(null)
    setTransferQty('')
    setTransferError('')
  }

  const handleTransfer = async (e: FormEvent) => {
    e.preventDefault()
    if (!transferBatch) return
    const available = transferBatch.colorQty
    const qty = Number(transferQty)
    if (!(qty > 0)) {
      setTransferError('Enter how many kg to transfer.')
      return
    }
    if (qty > available + 0.001) {
      setTransferError(`Only ${fmt(available, 1)} kg available for ${transferBatch.colorLabel}.`)
      return
    }

    const toRecycling = transferDest === 'recycling'
    setTransferring(true)
    setTransferError('')
    setErrorBanner('')
    setSuccessBanner('')
    try {
      const { data } = transferBatch.isMerged
        ? await api.post('/production/store/transfer-merged', {
            colorCode: transferBatch.colorCode || transferBatch.colorLabel,
            qty,
            destination: toRecycling ? 'RECYCLING' : 'PROD-STORE',
          })
        : await api.post('/production/store/transfer', {
            batchNumber: transferBatch.batchNumber,
            qty,
            colorCode: transferBatch.colorCode || undefined,
            destination: toRecycling ? 'RECYCLING' : 'PROD-STORE',
          })
      setSuccessBanner(
        data.message ||
          `Moved ${fmt(qty, 1)} kg (${transferBatch.colorLabel}) to ${toRecycling ? 'Recycling' : 'Material store'}`,
      )
      setTransferBatch(null)
      setTransferQty('')
      await queryClient.invalidateQueries({ queryKey: ['recycle-store'] })
      await queryClient.invalidateQueries({ queryKey: ['production-store'] })
      await queryClient.invalidateQueries({ queryKey: ['process-inputs', 'recycling'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { err?: string; message?: string } } }
      setTransferError(
        axiosErr.response?.data?.err ||
          axiosErr.response?.data?.message ||
          'Could not move to Material store',
      )
    } finally {
      setTransferring(false)
    }
  }

  const columns: ColumnDef<BatchItem>[] = useMemo(
    () => [
      {
        id: 'batchNumber',
        header: mergeByColor ? 'Batches (FIFO)' : 'Lot',
        accessorKey: 'batchNumber',
        cell: ({ row }) => {
          const item = row.original as RecycleColorRow
          if (item.isMerged) {
            const list = item.batchNumbers || [item.batchNumber]
            return (
              <div className="space-y-0.5">
                <span className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 border border-teal-200">
                  {list.length} {list.length === 1 ? 'batch' : 'batches'}
                </span>
                <div className="flex flex-wrap gap-1">
                  {list.slice(0, 2).map((bn) => (
                    <Link
                      key={bn}
                      to={`/batches/${bn}`}
                      className="text-[10px] font-mono text-[var(--accent-strong)] hover:underline"
                    >
                      {bn}
                    </Link>
                  ))}
                  {list.length > 2 ? (
                    <span className="text-[10px] text-zinc-400">+{list.length - 2}</span>
                  ) : null}
                </div>
              </div>
            )
          }
          return (
            <Link
              to={`/batches/${row.original.batchNumber}`}
              className="font-semibold text-xs text-[var(--accent-strong)] hover:underline font-mono"
            >
              {row.original.batchNumber}
            </Link>
          )
        },
      },
      {
        id: 'date',
        header: 'Date',
        cell: ({ row }) => {
          const raw = row.original.businessDate || row.original.createdAt
          return <span className="whitespace-nowrap text-xs text-zinc-600">{formatBizDate(raw)}</span>
        },
      },
      {
        id: 'material',
        header: 'Stage',
        cell: ({ row }) => {
          const item = row.original as RecycleColorRow
          return (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
              {item.stage}
            </span>
          )
        },
      },
      {
        id: 'color',
        header: 'Color',
        cell: ({ row }) => {
          const item = row.original as RecycleColorRow
          return (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <span
                className="size-2.5 shrink-0 rounded-full border border-black/10"
                style={{ backgroundColor: item.colorDot }}
              />
              {item.colorLabel}
            </span>
          )
        },
      },
      {
        id: 'qtyRemaining',
        header: 'Available',
        cell: ({ row }) => {
          const item = row.original as RecycleColorRow
          return (
            <span className="font-bold tabular-nums text-emerald-700 text-xs">
              {fmt(item.colorQty, 1)} kg
            </span>
          )
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              className="h-7 px-2.5 text-xs font-semibold gap-1 bg-teal-600 hover:bg-teal-700 text-white"
              onClick={() => openTransferModal(row.original as RecycleColorRow)}
            >
              <PackageCheck className="size-3" />
              Transfer
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs font-semibold gap-1 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => openWriteOffModal(row.original as RecycleColorRow)}
            >
              <Trash2 className="size-3" />
              Write off
            </Button>
          </div>
        ),
      },
    ],
    [mergeByColor],
  )

  const availableOnModal = transferBatch ? transferBatch.colorQty : 0
  const writeOffAvailable = writeOffBatch ? writeOffBatch.colorQty : 0
  const writeOffQtyNum = Number(writeOffQty) || 0
  const writeOffRemaining = Math.max(0, writeOffAvailable - writeOffQtyNum)

  return (
    <PageLayout
      title="Recycle store"
      description="Washed lots and bought recycled pellets. Transfer kg to Material store before mix / issue."
      actions={
        <div className="flex max-w-full items-center justify-end gap-1.5">
          {canAddInitialStock ? (
            <Button
              type="button"
              size="sm"
              className="h-9 shrink-0 gap-1.5 px-2.5 sm:px-3 text-xs font-semibold"
              onClick={() => setInitialOpen(true)}
            >
              <Plus className="size-3.5" />
              Initial stock
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 w-9 shrink-0 px-0 sm:w-auto sm:gap-1.5 sm:px-3 text-xs font-semibold"
            onClick={() => navigate('/recycle-store/history')}
            aria-label="History"
            title="History"
          >
            <History className="size-3.5" />
            <span className="hidden sm:inline">History</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5">
          <StatPill
            label="In store"
            value={`${fmt(totalRecycleKg, 1)} kg`}
            tone="success"
          />
          <StatPill
            label={mergeByColor ? 'Merged colours' : 'Color rows'}
            value={String(displayRows.length)}
            tone={displayRows.length > 0 ? 'accent' : 'default'}
          />
        </div>

        {successBanner && (
          <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-900 border border-emerald-200 shadow-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button
              type="button"
              className="text-emerald-600 hover:text-emerald-900 cursor-pointer p-1"
              onClick={() => setSuccessBanner('')}
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="flex items-center justify-between rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800 border border-red-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-red-600 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              className="text-red-600 hover:text-red-900 cursor-pointer p-1"
              onClick={() => setErrorBanner('')}
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-900">Store lots</h2>
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400 pointer-events-none" />
              <Input
                type="text"
                className="pl-8 text-xs h-8 w-full bg-white"
                placeholder="Search…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {filteredBatches.length === 0 && !recycleStoreQuery.isLoading ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/80 px-4 py-8 text-center text-sm text-muted-foreground">
              Recycle store is empty. Finish washing or re-crushing, or buy recycled pellets.
            </p>
          ) : (
            <CustomTable1
              data={filteredBatches}
              columns={columns}
              filter={false}
              loading={recycleStoreQuery.isLoading}
              card={true}
            />
          )}
        </div>
      </div>

      <Dialog
        open={Boolean(transferBatch)}
        onOpenChange={(open) => {
          if (!open) closeTransferModal()
        }}
      >
        <DialogContent className="max-h-[92vh] w-[min(90vw,28rem)] max-w-[min(90vw,28rem)] overflow-y-auto p-4 sm:p-5 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:max-w-none max-sm:pt-[max(1.25rem,env(safe-area-inset-top))] max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <DialogHeader className="mb-0 pb-2 border-b border-zinc-100 dark:border-zinc-800">
            <DialogTitle className="text-base font-bold tracking-tight text-foreground">
              {transferDest === 'recycling' ? 'Send to Recycling (pellets)' : 'Transfer to Material store'}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              Choose whether to move straight to Material store or send to Recycling to turn into pellets.
            </DialogDescription>
          </DialogHeader>

          {transferBatch && (
            <form className="mt-3 space-y-4" onSubmit={handleTransfer}>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 text-xs space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">
                    {transferBatch.isMerged ? 'Batches (FIFO)' : 'Lot'}
                  </span>
                  <span className="font-mono font-semibold text-right">
                    {transferBatch.isMerged
                      ? `${transferBatch.batchCount || 1} (${(transferBatch.batchNumbers || [transferBatch.batchNumber]).join(', ')})`
                      : transferBatch.batchNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Color</span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span
                      className="size-2.5 rounded-full border border-black/10"
                      style={{ backgroundColor: transferBatch.colorDot }}
                    />
                    {transferBatch.colorLabel}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Available</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    {fmt(availableOnModal, 1)} kg
                  </span>
                </div>
              </div>

              {transferError && (
                <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700 border border-red-200">
                  {transferError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Destination
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTransferDest('material_store')}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      transferDest === 'material_store'
                        ? 'border-teal-600 bg-teal-50 text-teal-900'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    Material store
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransferDest('recycling')}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      transferDest === 'recycling'
                        ? 'border-teal-600 bg-teal-50 text-teal-900'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    Recycling (pellets)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  kg to transfer
                </label>
                <Input
                  type="number"
                  step="any"
                  min={0}
                  max={availableOnModal}
                  className="h-10 text-sm font-semibold tabular-nums"
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  autoFocus
                />
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                    onClick={() => setTransferQty(String(availableOnModal))}
                  >
                    Transfer all ({fmt(availableOnModal, 1)} kg)
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={transferring}
                  onClick={closeTransferModal}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={transferring}
                  className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
                  size="sm"
                >
                  <PackageCheck className="size-3.5" />
                  {transferring ? 'Moving…' : 'Move to Material store'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(writeOffBatch)}
        onOpenChange={(open) => {
          if (!open) closeWriteOffModal()
        }}
      >
        <DialogContent className="max-h-[92vh] w-[min(90vw,28rem)] max-w-[min(90vw,28rem)] overflow-y-auto p-4 sm:p-5 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:max-w-none max-sm:pt-[max(1.25rem,env(safe-area-inset-top))] max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <DialogHeader className="mb-0 pb-2 border-b border-zinc-100 dark:border-zinc-800">
            <DialogTitle className="text-base font-bold tracking-tight text-foreground">
              {writeOffConfirm ? 'Confirm write-off' : 'Write off from Recycle store'}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              {writeOffConfirm
                ? 'Please confirm — this removes kg from the Recycle Store.'
                : 'Enter how many kg to write off. You can return it from History if it was a mistake.'}
            </DialogDescription>
          </DialogHeader>

          {writeOffBatch && !writeOffConfirm && (
            <form className="mt-3 space-y-4" onSubmit={reviewWriteOff}>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 text-xs space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">
                    {writeOffBatch.isMerged ? 'Batches (FIFO)' : 'Lot'}
                  </span>
                  <span className="font-mono font-semibold text-right">
                    {writeOffBatch.isMerged
                      ? `${writeOffBatch.batchCount || 1} (${(writeOffBatch.batchNumbers || [writeOffBatch.batchNumber]).join(', ')})`
                      : writeOffBatch.batchNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Material</span>
                  <span className="font-medium">
                    {materialKindLabel({ batchType: writeOffBatch.batchType }) ||
                      writeOffBatch.batchType}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Color</span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span
                      className="size-2.5 shrink-0 rounded-full border border-zinc-300/80"
                      style={{ backgroundColor: writeOffBatch.colorDot }}
                    />
                    {writeOffBatch.colorLabel}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Available</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    {fmt(writeOffAvailable, 1)} kg
                  </span>
                </div>
              </div>

              {writeOffError && (
                <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700 border border-red-200">
                  {writeOffError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  kg to write off
                </label>
                <Input
                  type="number"
                  step="any"
                  min={0}
                  max={writeOffAvailable}
                  className="h-10 text-sm font-semibold tabular-nums"
                  value={writeOffQty}
                  onChange={(e) => setWriteOffQty(e.target.value)}
                  autoFocus
                />
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                    onClick={() => setWriteOffQty(String(writeOffAvailable))}
                  >
                    Write off all ({fmt(writeOffAvailable, 1)} kg)
                  </button>
                  <span className="text-[11px] tabular-nums text-zinc-500">
                    Remaining after: {fmt(writeOffRemaining, 1)} kg
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={closeWriteOffModal}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-red-600 hover:bg-red-700 text-white font-bold gap-1.5"
                  size="sm"
                >
                  <Trash2 className="size-3.5" />
                  Review write-off
                </Button>
              </div>
            </form>
          )}

          {writeOffBatch && writeOffConfirm && (
            <div className="mt-3 space-y-4">
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs space-y-1.5 text-red-900">
                <p>
                  Write off{' '}
                  <span className="font-bold tabular-nums">{fmt(writeOffQtyNum, 1)} kg</span> of{' '}
                  <span className="font-semibold">{writeOffBatch.colorLabel}</span>{' '}
                  {writeOffBatch.isMerged ? (
                    <>across {writeOffBatch.batchCount || 1} batches (FIFO)</>
                  ) : (
                    <>
                      from lot{' '}
                      <span className="font-mono font-bold">{writeOffBatch.batchNumber}</span>
                    </>
                  )}
                  ?
                </p>
                <p className="tabular-nums text-red-700">
                  {fmt(writeOffRemaining, 1)} kg will remain for this color in the Recycle Store.
                </p>
              </div>

              {writeOffError && (
                <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700 border border-red-200">
                  {writeOffError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={writingOff}
                  onClick={() => setWriteOffConfirm(false)}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={writingOff}
                  onClick={handleWriteOff}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold gap-1.5"
                  size="sm"
                >
                  <Trash2 className="size-3.5" />
                  {writingOff ? 'Writing off…' : 'Yes, write off'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <InitialRmStockDialog
        open={initialOpen}
        defaultStage="RECYCLE"
        onClose={() => setInitialOpen(false)}
        onDone={(msg) => {
          setInitialOpen(false)
          if (msg) setSuccessBanner(msg)
        }}
      />
    </PageLayout>
  )
}
