import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Plus, Eye, Pencil, Trash2, Layers, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { PageLayout } from '@/components/PageLayout'
import CustomTable1 from '@/components/CustomTable1'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { parsePhotoUrls } from '@/lib/maintenanceForm'
import { PhotoGallery } from '@/components/MaintenanceLogExtras'
import type { PhotoMeta } from '@/lib/photoLocation'
import { boughtAsLabel } from '@/lib/materialLabels'

type ScrapReceiptRow = {
  id: number
  batchId: number
  receivedAt: string
  inboundForm: 'RAW' | 'CRUSHED' | 'RECYCLED'
  sourceLocation?: string | null
  grossWeight: number | string
  tareWeight: number | string
  netWeight: number | string
  pricePerKg: number | string
  purchaseCost: number | string
  transportCost?: number | string
  loadingCost?: number | string
  unloadingCost?: number | string
  scaleCost?: number | string
  netBagCost?: number | string
  sortingCost?: number | string
  supervisorCost?: number | string
  otherCost?: number | string
  totalInboundCost?: number | string
  editable?: boolean
  lockReason?: string | null
  gradesPending?: boolean
  wastePending?: boolean
  wasteWeight?: number | string
  contaminationLevel?: string | null
  vehicleInfo?: string | null
  transporterName?: string | null
  photoUrls?: string[] | string | null
  photoMeta?: PhotoMeta[] | string | null
  batch?: {
    id: number
    batchNumber: string
    batchType: string
    status: string
    qtyRemaining: number | string
    businessDate?: string | null
  } | null
  supplier?: { id: number; name: string; code?: string } | null
  material?: { id: number; name: string; code?: string } | null
}

function receiptCost(row: ScrapReceiptRow) {
  return Number(
    row.totalInboundCost ??
      Number(row.purchaseCost || 0) +
        Number(row.transportCost || 0) +
        Number(row.loadingCost || 0) +
        Number(row.unloadingCost || 0) +
        Number(row.scaleCost || 0) +
        Number(row.netBagCost || 0) +
        Number(row.sortingCost || 0) +
        Number(row.supervisorCost || 0) +
        Number(row.otherCost || 0),
  )
}

const STAGE_LABEL: Record<string, string> = {
  SCRAP: 'Bought',
  SORT: 'Sorted',
  CRUSH: 'Crushed',
  WASH: 'Washed',
  DRY: 'Dried',
  RECYCLE: 'Recycled',
  PROD: 'Production',
}

function stageBadgeClass(stage?: string) {
  const s = (stage || '').toUpperCase()
  if (s === 'SCRAP') return 'bg-amber-50 text-amber-800 border-amber-300'
  if (s === 'SORT') return 'bg-blue-50 text-blue-800 border-blue-300'
  if (s === 'CRUSH') return 'bg-purple-50 text-purple-800 border-purple-300'
  if (s === 'WASH') return 'bg-cyan-50 text-cyan-800 border-cyan-300'
  if (s === 'DRY') return 'bg-orange-50 text-orange-800 border-orange-300'
  if (s === 'RECYCLE' || s === 'PROD') return 'bg-emerald-50 text-emerald-800 border-emerald-300'
  return 'bg-zinc-50 text-zinc-700 border-zinc-300'
}

function formatDate(raw?: string) {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function ScrapReceivingListPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.roleCode === 'ADMIN'
  const bulkEnabled = Boolean(user?.organization?.enableBulkProcessing)
  const allowDeleteAnyStage = Boolean((user?.organization as { allowDeleteScrapAnyStage?: boolean } | undefined)?.allowDeleteScrapAnyStage)
  const [deleteError, setDeleteError] = useState('')
  const [mergeError, setMergeError] = useState('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [gradesFilter, setGradesFilter] = useState<'all' | 'pending'>('all')
  const isMultiPriceMode = user?.organization?.scrapBuyMode === 'MULTI_PRICE_EXCLUDE_WASTE'
  const orgId = getEffectiveOrgId(user)
  const receiptsQuery = useQuery({
    queryKey: ['scrap-receipts', orgId],
    queryFn: async () => {
      const { data } = await api.get('/receiving/scrap')
      return data.data as ScrapReceiptRow[]
    },
  })

  const allRows = receiptsQuery.data || []
  const pendingCount = allRows.filter((r) => r.gradesPending || r.wastePending).length
  const rows = useMemo(
    () =>
      gradesFilter === 'pending'
        ? allRows.filter((r) => r.gradesPending || r.wastePending)
        : allRows,
    [allRows, gradesFilter],
  )

  const isMergeable = (r: ScrapReceiptRow) =>
    r.inboundForm === 'RAW' &&
    String(r.batch?.batchType || '').toUpperCase() === 'SCRAP' &&
    Number(r.batch?.qtyRemaining || 0) > 0.001

  const selectedRows = useMemo(
    () => rows.filter((r) => selectedIds.includes(r.id) && isMergeable(r)),
    [rows, selectedIds],
  )
  const selectedKg = useMemo(
    () => +selectedRows.reduce((s, r) => s + Number(r.batch?.qtyRemaining || 0), 0).toFixed(3),
    [selectedRows],
  )

  const mergeMutation = useMutation({
    mutationFn: async (receiptIds: number[]) => {
      const { data } = await api.post('/receiving/scrap/merge-to-crushing', { receiptIds })
      return data.data as { batchNumber: string; totalWeight: number; mergedCount: number }
    },
    onSuccess: async (res) => {
      setMergeError('')
      setSelectedIds([])
      await qc.invalidateQueries()
      navigate(`/process/crushing/new?batch=${encodeURIComponent(res.batchNumber)}`)
    },
    onError: (err: any) => {
      setMergeError(err.response?.data?.err || err.message || 'Could not merge scrap buys.')
    },
  })

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.delete(`/receiving/scrap/${id}`)
      return data.data
    },
    onSuccess: () => {
      setDeleteError('')
      qc.invalidateQueries({ queryKey: ['scrap-receipts'] })
    },
    onError: (err: any) => {
      setDeleteError(err.response?.data?.err || err.message || 'Could not delete this buy')
    },
  })

  function confirmDelete(row: ScrapReceiptRow) {
    const label = row.batch?.batchNumber || `REC-${row.id}`
    if (!window.confirm(`Delete scrap buy ${label}? This cannot be undone.`)) return
    deleteMutation.mutate(row.id)
  }

  const columns: ColumnDef<ScrapReceiptRow>[] = useMemo(
    () => [
      ...(bulkEnabled
        ? [
            {
              id: 'select',
              header: () => <span className="sr-only">Select</span>,
              cell: ({ row }: { row: { original: ScrapReceiptRow } }) => {
                const r = row.original
                const ok = isMergeable(r)
                return (
                  <input
                    type="checkbox"
                    disabled={!ok}
                    checked={selectedIds.includes(r.id)}
                    onChange={() => toggleSelect(r.id)}
                    title={ok ? 'Select to merge for crushing' : 'Only raw scrap buys with remaining kg can be merged'}
                    className="size-4 accent-zinc-900 disabled:opacity-30"
                  />
                )
              },
            } as ColumnDef<ScrapReceiptRow>,
          ]
        : []),
      {
        id: 'receivedAt',
        header: 'Date Received',
        accessorKey: 'receivedAt',
        meta: { mobileOrder: 1 },
        cell: ({ row }) => (
          <span className="text-sm font-semibold text-foreground">
            {formatDate(row.original.receivedAt)}
          </span>
        ),
      },
      {
        id: 'batchNumber',
        header: 'Batch / Ticket',
        accessorKey: 'batch.batchNumber',
        meta: { mobilePrimary: true },
        cell: ({ row }) => {
          const r = row.original
          const batchNum = r.batch?.batchNumber || `REC-${r.id}`
          return (
            <div>
              <div className="flex items-baseline justify-between gap-2 min-w-0">
                <Link
                  to={`/receiving/${r.id}`}
                  className="font-semibold text-sm hover:underline text-[var(--accent-strong)] truncate"
                >
                  {batchNum}
                </Link>
                {r.supplier?.name ? (
                  <span className="md:hidden text-xs text-[var(--ink-faint)] truncate">
                    {r.supplier.name}
                  </span>
                ) : null}
              </div>
              {r.supplier?.name ? (
                <p className="hidden md:block text-xs text-[var(--ink-faint)] truncate max-w-[160px]">
                  {r.supplier.name}
                </p>
              ) : null}
              {r.wastePending || r.gradesPending ? (
                <p className="md:hidden mt-0.5 text-xs font-medium text-amber-800">
                  {[r.wastePending ? 'Waste' : null, r.gradesPending ? 'Grades' : null]
                    .filter(Boolean)
                    .join(' and ')}{' '}
                  still pending
                </p>
              ) : null}
              {r.wastePending || r.gradesPending ? (
                <div className="mt-1 hidden md:flex flex-wrap gap-1">
                  {r.wastePending ? (
                    <span className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                      Waste pending
                    </span>
                  ) : null}
                  {r.gradesPending ? (
                    <span className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                      Grades pending
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        },
      },
      {
        id: 'condition',
        header: 'Bought as',
        accessorKey: 'inboundForm',
        meta: { mobileOrder: 3 },
        cell: ({ row }) => {
          const r = row.original
          const form = r.inboundForm || 'RAW'
          return (
            <div>
              <span className="font-semibold text-sm text-foreground">{boughtAsLabel(form)}</span>
              <p className="text-xs font-semibold text-emerald-700 mt-0.5">
                {Number(r.netWeight || 0).toLocaleString()} kg
              </p>
            </div>
          )
        },
      },
      {
        id: 'stage',
        header: 'Current stage',
        accessorFn: (row) => row.batch?.batchType || 'SCRAP',
        meta: { mobileOrder: 2 },
        cell: ({ row }) => {
          const type = (row.original.batch?.batchType || 'SCRAP').toUpperCase()
          const label = STAGE_LABEL[type] || type
          return (
            <>
              <span className="md:hidden text-sm font-semibold text-foreground">{label}</span>
              <span
                className={cn(
                  'hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border tracking-wide',
                  stageBadgeClass(type),
                )}
              >
                {label}
              </span>
            </>
          )
        },
      },
      {
        id: 'totalInboundCost',
        header: 'Total cost',
        accessorFn: (row) => receiptCost(row),
        meta: { mobileOrder: 4 },
        cell: ({ row }) => {
          const r = row.original
          const total = receiptCost(r)
          return (
            <div>
              <span className="text-sm font-semibold text-foreground block">
                ₦
                {total.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
              <span className="text-xs text-[var(--ink-muted)] block mt-0.5">
                {r.gradesPending
                  ? 'Price after grades'
                  : `Buying at ₦${Number(r.pricePerKg || 0).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}/kg`}
              </span>
            </div>
          )
        },
      },
 
      {
        id: 'photos',
        header: 'Photos',
        meta: { hideOnMobile: true },
        cell: ({ row }) => {
          const all = parsePhotoUrls(row.original.photoUrls)
          if (!all.length) {
            return <span className="text-[11px] text-zinc-400">—</span>
          }
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <PhotoGallery photos={all} meta={row.original.photoMeta} size="sm" maxThumbs={3} />
            </div>
          )
        },
      },
      {
        id: 'actions',
        header: 'Action',
        cell: ({ row }) => {
          const receiptId = row.original.id
          return (
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs font-medium cursor-pointer"
                onClick={() => navigate(`/receiving/${receiptId}`)}
              >
                <Eye className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span>View</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs font-medium cursor-pointer"
                title="View & print scrap purchase summary"
                onClick={() => navigate(`/receiving/${receiptId}/report`)}
              >
                <Printer className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span className="hidden sm:inline">Summary</span>
              </Button>
              {row.original.gradesPending || row.original.wastePending ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs font-medium cursor-pointer border-amber-300 text-amber-900"
                  title="Update waste or grades"
                  onClick={() => navigate(`/receiving/${receiptId}/grades`)}
                >
                  <span>Update</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs font-medium cursor-pointer"
                  disabled={row.original.editable === false}
                  title={
                    row.original.editable === false
                      ? row.original.lockReason || 'Already moved to a later stage'
                      : 'Edit costs'
                  }
                  onClick={() => navigate(`/receiving/${row.original.id}/edit`)}
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  <span>Edit</span>
                </Button>
              )}
              {isAdmin ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs font-medium cursor-pointer text-rose-600 border-rose-200 hover:bg-rose-50"
                  disabled={(row.original.editable === false && !allowDeleteAnyStage) || deleteMutation.isPending}
                  title={
                    row.original.editable === false && !allowDeleteAnyStage
                      ? row.original.lockReason || 'Already moved to a later stage'
                      : 'Delete this buy'
                  }
                  onClick={() => confirmDelete(row.original)}
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Delete</span>
                </Button>
              ) : null}
            </div>
          )
        },
      },
    ],
    [navigate, deleteMutation.isPending, isAdmin, bulkEnabled, selectedIds],
  )

  return (
    <PageLayout
      title="Scrap Buying"
      description={
        isAdmin
          ? 'Every scrap purchase stays here after crushing, washing, or re-crushing'
          : 'Your scrap purchases stay here after crushing, washing, or re-crushing'
      }
      actions={
        <Button
          size="sm"
          className="h-8 text-xs font-semibold cursor-pointer"
          onClick={() => navigate('/receiving/new')}
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>New Scrap Buying</span>
        </Button>
      }
    >
      <div className="space-y-5">
        {isMultiPriceMode && pendingCount > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-semibold',
                gradesFilter === 'all'
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200 bg-white text-zinc-700',
              )}
              onClick={() => setGradesFilter('all')}
            >
              All buys
            </button>
            <button
              type="button"
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-semibold',
                gradesFilter === 'pending'
                  ? 'border-amber-700 bg-amber-700 text-white'
                  : 'border-amber-300 bg-amber-50 text-amber-900',
              )}
              onClick={() => setGradesFilter('pending')}
            >
              Incomplete ({pendingCount})
            </button>
          </div>
        ) : null}

        {deleteError ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {deleteError}
          </p>
        ) : null}

        {mergeError ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {mergeError}
          </p>
        ) : null}

        {bulkEnabled && selectedRows.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5">
            <div className="text-xs text-zinc-700">
              <strong className="text-zinc-900">{selectedRows.length}</strong> lot(s) selected ·{' '}
              <span className="font-mono font-semibold text-emerald-700">
                {selectedKg.toLocaleString()} kg
              </span>{' '}
              ready to merge into one crushing batch
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
              <Button
                size="sm"
                className="h-8 text-xs font-semibold"
                disabled={selectedRows.length < 2 || mergeMutation.isPending}
                onClick={() => mergeMutation.mutate(selectedRows.map((r) => r.id))}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {mergeMutation.isPending ? 'Merging…' : 'Merge & send to Crushing'}
                </span>
              </Button>
            </div>
          </div>
        ) : null}

        {/* Table */}
        <CustomTable1
          data={rows}
          columns={columns}
          // filter={true}
          loading={receiptsQuery.isLoading}
          card={true}
        />
      </div>
    </PageLayout>
  )
}
