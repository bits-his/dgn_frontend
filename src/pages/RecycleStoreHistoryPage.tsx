import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeft, Undo2 } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import CustomTable1 from '@/components/CustomTable1'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DateRangePreset } from '@/components/DateRangePreset'
import { StatPill } from '@/components/ui'
import {
  dateRangeApiParams,
  dateRangeLabel,
  type DateRangeState,
} from '@/lib/dateRange'
import { formatDateTime } from '@/lib/dates'
import { SORT_COLORS } from '@/lib/sortColors'
import { cn } from '@/lib/utils'

type HistoryRow = {
  id: number
  businessDate: string | null
  createdAt: string
  direction: string
  event: string
  eventKind?: string
  qtyKg: number
  uom: string
  notes: string | null
  batchNumber: string | null
  batchType: string | null
  color: string | null
  byUser: string | null
  returned?: boolean
  canReturnWriteOff?: boolean
}

function eventPillClass(row: HistoryRow) {
  if (row.eventKind === 'writeoff') return 'bg-red-50 text-red-700'
  if (row.eventKind === 'writeoff_return') return 'bg-sky-50 text-sky-800'
  return row.direction === 'IN'
    ? 'bg-emerald-50 text-emerald-800'
    : 'bg-teal-50 text-teal-800'
}

function qtyClass(row: HistoryRow) {
  if (row.eventKind === 'writeoff') return 'text-red-700'
  if (row.eventKind === 'writeoff_return') return 'text-sky-700'
  return row.direction === 'IN' ? 'text-emerald-700' : 'text-teal-700'
}

function fmtKg(n: number) {
  return `${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`
}

function colorName(code?: string | null) {
  if (!code) return '—'
  return SORT_COLORS.find((c) => c.code === code)?.name || code
}

function applyRangeToParams(current: URLSearchParams, next: DateRangeState) {
  const params = new URLSearchParams(current)
  params.set('rangePreset', next.rangePreset)
  if (next.rangePreset === 'custom' && next.from && next.to) {
    params.set('from', next.from)
    params.set('to', next.to)
  } else {
    params.delete('from')
    params.delete('to')
  }
  return params
}

export function RecycleStoreHistoryPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [returnTarget, setReturnTarget] = useState<HistoryRow | null>(null)
  const [returning, setReturning] = useState(false)
  const [returnError, setReturnError] = useState('')
  const kind = (searchParams.get('kind') || 'all') as
    | 'all'
    | 'receive'
    | 'transfer'
    | 'writeoff'
  const rangeState: DateRangeState = {
    rangePreset: searchParams.get('rangePreset') || 'this_month',
    from: searchParams.get('from') || undefined,
    to: searchParams.get('to') || undefined,
  }
  const apiParams = { ...dateRangeApiParams(rangeState), kind }

  const setRange = (next: DateRangeState) => {
    setSearchParams(applyRangeToParams(searchParams, next), { replace: true })
  }

  const setKind = (next: typeof kind) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'all') params.delete('kind')
    else params.set('kind', next)
    setSearchParams(params, { replace: true })
  }

  const query = useQuery({
    queryKey: ['recycle-store-history', apiParams],
    queryFn: async () => {
      const { data } = await api.get('/production/recycle-store/history', {
        params: apiParams,
      })
      return data as {
        data: HistoryRow[]
        receivedKg: number
        transferredKg: number
        writtenOffKg: number
        returnedKg: number
        range: { label: string; from: string; to: string }
      }
    },
  })

  const rows = query.data?.data || []
  const receivedKg = Number(query.data?.receivedKg || 0)
  const transferredKg = Number(query.data?.transferredKg || 0)
  const writtenOffKg = Number(query.data?.writtenOffKg || 0)
  const rangeLabelText = dateRangeLabel(rangeState, query.data?.range?.label)

  const closeReturnModal = () => {
    if (returning) return
    setReturnTarget(null)
    setReturnError('')
  }

  const handleReturnWriteOff = async () => {
    if (!returnTarget) return
    setReturning(true)
    setReturnError('')
    try {
      await api.post(
        `/production/recycle-store/history/${returnTarget.id}/return-write-off`,
        {},
      )
      setReturnTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['recycle-store-history'] })
      await queryClient.invalidateQueries({ queryKey: ['recycle-store'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { err?: string; message?: string } } }
      setReturnError(
        axiosErr.response?.data?.err ||
          axiosErr.response?.data?.message ||
          'Could not return this write-off',
      )
    } finally {
      setReturning(false)
    }
  }

  const columns = useMemo<ColumnDef<HistoryRow>[]>(
    () => [
      {
        id: 'when',
        header: 'When',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-zinc-800">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'event',
        header: 'Event',
        cell: ({ row }) => (
          <span
            className={cn(
              'inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-bold',
              eventPillClass(row.original),
            )}
          >
            {row.original.event}
          </span>
        ),
      },
      {
        id: 'lot',
        header: 'Lot',
        cell: ({ row }) =>
          row.original.batchNumber ? (
            <Link
              to={`/batches/${encodeURIComponent(row.original.batchNumber)}`}
              className="font-mono text-xs font-semibold text-[var(--accent-strong)] hover:underline"
            >
              {row.original.batchNumber}
            </Link>
          ) : (
            <span className="text-xs text-zinc-400">—</span>
          ),
      },
      {
        id: 'color',
        header: 'Color',
        cell: ({ row }) => (
          <span className="text-xs text-zinc-800">{colorName(row.original.color)}</span>
        ),
      },
      {
        id: 'qty',
        header: 'kg',
        cell: ({ row }) => (
          <span className={cn('font-bold tabular-nums text-xs', qtyClass(row.original))}>
            {row.original.direction === 'IN' ? '+' : '−'}
            {Number(row.original.qtyKg).toLocaleString(undefined, {
              maximumFractionDigits: 1,
            })}{' '}
            kg
          </span>
        ),
      },
      {
        id: 'by',
        header: 'By',
        cell: ({ row }) => (
          <span className="text-xs text-zinc-600">{row.original.byUser || '—'}</span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const r = row.original
          if (r.eventKind !== 'writeoff') return null
          if (r.returned) {
            return (
              <span className="inline-flex rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-bold text-zinc-500">
                Returned
              </span>
            )
          }
          if (!r.canReturnWriteOff) return null
          return (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs font-semibold gap-1 border-sky-200 text-sky-700 hover:bg-sky-50 hover:text-sky-800"
              onClick={() => {
                setReturnError('')
                setReturnTarget(r)
              }}
            >
              <Undo2 className="size-3" />
              Return
            </Button>
          )
        },
      },
    ],
    [],
  )

  return (
    <PageLayout
      title="Recycle store history"
      description={`Receiving, transfers and write-offs · ${rangeLabelText}`}
      actions={
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <DateRangePreset value={rangeState} onChange={setRange} />
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs font-semibold"
            onClick={() => navigate('/production/recycle-store')}
          >
            <ArrowLeft className="size-3.5 shrink-0" />
            Store
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All'],
              ['receive', 'Receiving'],
              ['transfer', 'Transfers'],
              ['writeoff', 'Write-offs'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                kind === value
                  ? 'bg-teal-600 text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <StatPill label="Events" value={String(rows.length)} tone="accent" />
          <StatPill
            label="Received"
            value={`${receivedKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`}
            tone="success"
          />
          <StatPill
            label="Transferred out"
            value={`${transferredKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`}
            tone="default"
          />
          <StatPill
            label="Written off"
            value={`${writtenOffKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`}
            tone={writtenOffKg > 0 ? 'danger' : 'default'}
          />
        </div>

        <div className="md:hidden space-y-2.5">
          {query.isLoading ? (
            <p className="py-8 text-center text-xs text-zinc-500">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">No movements in this range.</p>
          ) : (
            rows.map((row) => (
              <article
                key={row.id}
                className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      'inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-bold',
                      eventPillClass(row),
                    )}
                  >
                    {row.event}
                  </span>
                  <p className="shrink-0 text-[11px] font-semibold tabular-nums text-zinc-500">
                    {formatDateTime(row.createdAt)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 text-sm">
                  {row.batchNumber ? (
                    <Link
                      to={`/batches/${encodeURIComponent(row.batchNumber)}`}
                      className="font-mono text-xs font-semibold text-[var(--accent-strong)] hover:underline"
                    >
                      {row.batchNumber}
                    </Link>
                  ) : (
                    <span className="text-xs text-zinc-400">—</span>
                  )}
                  <span className={cn('font-bold tabular-nums text-xs', qtyClass(row))}>
                    {row.direction === 'IN' ? '+' : '−'}
                    {Number(row.qtyKg).toLocaleString(undefined, {
                      maximumFractionDigits: 1,
                    })}{' '}
                    kg
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  {colorName(row.color)}
                  {row.byUser ? ` · ${row.byUser}` : ''}
                </p>
                {row.eventKind === 'writeoff' && (
                  <div className="flex items-center justify-end border-t border-zinc-100 pt-2">
                    {row.returned ? (
                      <span className="inline-flex rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-bold text-zinc-500">
                        Returned
                      </span>
                    ) : row.canReturnWriteOff ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs font-semibold gap-1 border-sky-200 text-sky-700 hover:bg-sky-50 hover:text-sky-800"
                        onClick={() => {
                          setReturnError('')
                          setReturnTarget(row)
                        }}
                      >
                        <Undo2 className="size-3" />
                        Return write-off
                      </Button>
                    ) : null}
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        <div className="hidden md:block">
          <CustomTable1 data={rows} columns={columns} loading={query.isLoading} />
        </div>
      </div>

      <Dialog
        open={Boolean(returnTarget)}
        onOpenChange={(open) => {
          if (!open) closeReturnModal()
        }}
      >
        <DialogContent className="max-h-[92vh] w-[min(90vw,28rem)] max-w-[min(90vw,28rem)] overflow-y-auto p-4 sm:p-5 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:max-w-none max-sm:pt-[max(1.25rem,env(safe-area-inset-top))] max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <DialogHeader className="mb-0 pb-2 border-b border-zinc-100 dark:border-zinc-800">
            <DialogTitle className="text-base font-bold tracking-tight text-foreground">
              Confirm return of write-off
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              This puts the written-off kg back on the lot in the Recycle Store. Use it only if
              the write-off was done by mistake.
            </DialogDescription>
          </DialogHeader>

          {returnTarget && (
            <div className="mt-3 space-y-4">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 text-xs space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Lot</span>
                  <span className="font-mono font-semibold">
                    {returnTarget.batchNumber || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Color</span>
                  <span className="font-medium">{colorName(returnTarget.color)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Written off</span>
                  <span className="font-bold tabular-nums text-red-700">
                    {fmtKg(returnTarget.qtyKg)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">When</span>
                  <span className="font-medium tabular-nums">
                    {formatDateTime(returnTarget.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">By</span>
                  <span className="font-medium">{returnTarget.byUser || '—'}</span>
                </div>
              </div>

              <p className="text-xs text-zinc-600">
                The full {fmtKg(returnTarget.qtyKg)} will be returned to this lot. This cannot be
                returned a second time.
              </p>

              {returnError && (
                <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700 border border-red-200">
                  {returnError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={returning}
                  onClick={closeReturnModal}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={returning}
                  onClick={handleReturnWriteOff}
                  className="bg-sky-600 hover:bg-sky-700 text-white font-bold gap-1.5"
                  size="sm"
                >
                  <Undo2 className="size-3.5" />
                  {returning ? 'Returning…' : 'Yes, return it'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageLayout>
  )
}
