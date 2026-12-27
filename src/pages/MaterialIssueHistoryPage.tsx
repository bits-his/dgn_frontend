import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import CustomTable1 from '@/components/CustomTable1'
import { Button } from '@/components/ui/button'
import { DateRangePreset } from '@/components/DateRangePreset'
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
  eventKind: string
  event: string
  qtyKg: number
  uom: string
  notes: string | null
  batchNumber: string | null
  batchType: string | null
  color: string | null
  label: string | null
  byUser: string | null
  targetBatchNumber?: string | null
  machineName: string | null
  productName: string | null
  productionBatchNumber: string | null
}

function prettyLabel(raw?: string | null) {
  if (!raw) return '—'
  const cleaned = String(raw)
    .replace(/\s*\((Masterbatch|Normal Pigment|Virgin)\)/i, '')
    .trim()
  const hit = SORT_COLORS.find((c) => c.code === cleaned)
  return hit ? hit.name : cleaned || raw
}

function eventBadgeClass(eventKind: string) {
  switch (eventKind) {
    case 'receive':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200'
    case 'mix':
      return 'bg-violet-50 text-violet-800 border border-violet-200'
    case 'writeoff':
      return 'bg-rose-50 text-rose-800 border border-rose-200'
    case 'transfer':
      return 'bg-amber-50 text-amber-900 border border-amber-200'
    case 'issue':
    default:
      return 'bg-sky-50 text-sky-800 border border-sky-200'
  }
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

export function MaterialIssueHistoryPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const kind = (searchParams.get('kind') || 'all') as
    | 'all'
    | 'receive'
    | 'mix'
    | 'issue'
    | 'writeoff'
    | 'transfer'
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
    queryKey: ['store-ledger-history', apiParams],
    queryFn: async () => {
      const { data } = await api.get('/production/store/ledger', { params: apiParams })
      return data as {
        data: HistoryRow[]
        receivedKg: number
        issuedKg: number
        mixKg: number
        writtenOffKg?: number
        transferredKg?: number
        range: { label: string; from: string; to: string }
      }
    },
  })

  const rows = query.data?.data || []
  const receivedKg = Number(query.data?.receivedKg || 0)
  const issuedKg = Number(query.data?.issuedKg || 0)
  const mixKg = Number(query.data?.mixKg || 0)
  const writtenOffKg = Number(query.data?.writtenOffKg || 0)
  const transferredKg = Number(query.data?.transferredKg || 0)
  const rangeLabelText = dateRangeLabel(rangeState, query.data?.range?.label)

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
        cell: ({ row }) => {
          const kindKey = row.original.eventKind
          return (
            <span
              className={cn(
                'inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-bold shadow-2xs',
                eventBadgeClass(kindKey),
              )}
            >
              {row.original.event}
            </span>
          )
        },
      },
      {
        id: 'detail',
        header: 'Detail',
        cell: ({ row }) => {
          const r = row.original
          if (r.eventKind === 'issue') {
            return (
              <div>
                <p className="text-sm font-semibold text-zinc-900">
                  {r.machineName || 'Machine'}
                </p>
                {r.productName ? (
                  <p className="text-[11px] text-zinc-500">{r.productName}</p>
                ) : null}
                {r.productionBatchNumber ? (
                  <Link
                    to={`/batches/${encodeURIComponent(r.productionBatchNumber)}`}
                    className="font-mono text-[11px] font-semibold text-[var(--accent-strong)] hover:underline"
                  >
                    {r.productionBatchNumber}
                  </Link>
                ) : null}
              </div>
            )
          }

          if (r.eventKind === 'transfer') {
            return (
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {r.batchNumber ? (
                    <Link
                      to={`/batches/${encodeURIComponent(r.batchNumber)}`}
                      className="font-mono text-xs font-semibold text-[var(--accent-strong)] hover:underline"
                    >
                      {r.batchNumber}
                    </Link>
                  ) : null}
                  {r.targetBatchNumber ? (
                    <span className="text-[11px] text-zinc-500">
                      →{' '}
                      <Link
                        to={`/batches/${encodeURIComponent(r.targetBatchNumber)}`}
                        className="font-mono font-semibold text-amber-800 hover:underline"
                      >
                        {r.targetBatchNumber}
                      </Link>
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-zinc-600 font-medium">
                  {prettyLabel(r.color || r.label)}
                </p>
                {r.notes ? (
                  <p className="text-[10px] text-zinc-400 truncate max-w-xs">{r.notes}</p>
                ) : null}
              </div>
            )
          }

          if (r.eventKind === 'writeoff') {
            return (
              <div>
                {r.batchNumber ? (
                  <Link
                    to={`/batches/${encodeURIComponent(r.batchNumber)}`}
                    className="font-mono text-xs font-semibold text-[var(--accent-strong)] hover:underline"
                  >
                    {r.batchNumber}
                  </Link>
                ) : (
                  <span className="text-xs text-zinc-400">—</span>
                )}
                <p className="text-[11px] text-zinc-600 font-medium">
                  {prettyLabel(r.color || r.label)}
                </p>
                {r.notes ? (
                  <p className="text-[10px] text-rose-500/80 truncate max-w-xs">{r.notes}</p>
                ) : null}
              </div>
            )
          }

          return (
            <div>
              {r.batchNumber ? (
                <Link
                  to={`/batches/${encodeURIComponent(r.batchNumber)}`}
                  className="font-mono text-xs font-semibold text-[var(--accent-strong)] hover:underline"
                >
                  {r.batchNumber}
                </Link>
              ) : (
                <span className="text-xs text-zinc-400">—</span>
              )}
              <p className="text-[11px] text-zinc-500">
                {prettyLabel(r.label || r.color)}
              </p>
              {r.notes && !r.notes.toLowerCase().includes('handover') ? (
                <p className="text-[10px] text-zinc-400 truncate max-w-xs">{r.notes}</p>
              ) : null}
            </div>
          )
        },
      },
      {
        id: 'qty',
        header: 'kg',
        cell: ({ row }) => (
          <span
            className={cn(
              'font-bold tabular-nums text-xs',
              row.original.direction === 'IN'
                ? 'text-emerald-700'
                : row.original.eventKind === 'writeoff'
                  ? 'text-rose-700'
                  : 'text-amber-800',
            )}
          >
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
    ],
    [],
  )

  return (
    <PageLayout
      title="Material store history"
      description={`Receiving, mixes, issues, transfers, and write-offs · ${rangeLabelText}`}
      actions={
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <DateRangePreset value={rangeState} onChange={setRange} />
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs font-semibold"
            onClick={() => navigate('/production/store')}
          >
            <ArrowLeft className="size-3.5 shrink-0" />
            Store
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'All'],
              ['receive', 'Receiving'],
              ['mix', 'Mixes'],
              ['issue', 'Issues'],
              ['writeoff', 'Write-offs'],
              ['transfer', 'To Recycle'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                kind === value
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-6">
          <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Events</p>
            <p className="text-sm font-bold tabular-nums text-zinc-900">{rows.length}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Received</p>
            <p className="text-sm font-bold tabular-nums text-emerald-700">
              {receivedKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Mix</p>
            <p className="text-sm font-bold tabular-nums text-zinc-900">
              {mixKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Issued</p>
            <p className="text-sm font-bold tabular-nums text-zinc-900">
              {issuedKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Write-off</p>
            <p className={cn('text-sm font-bold tabular-nums', writtenOffKg > 0 ? 'text-rose-700' : 'text-zinc-900')}>
              {writtenOffKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">To Recycle</p>
            <p className={cn('text-sm font-bold tabular-nums', transferredKg > 0 ? 'text-amber-800' : 'text-zinc-900')}>
              {transferredKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
            </p>
          </div>
        </div>

        <div className="md:hidden space-y-1.5">
          {query.isLoading ? (
            <p className="py-6 text-center text-xs text-zinc-500">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">No movements in this range.</p>
          ) : (
            rows.map((row) => (
              <article
                key={row.id}
                className="space-y-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex rounded px-1.5 py-0.5 text-[10px] font-bold',
                      eventBadgeClass(row.eventKind),
                    )}
                  >
                    {row.event}
                  </span>
                  <p className="shrink-0 text-[10px] font-medium tabular-nums text-zinc-500">
                    {formatDateTime(row.createdAt)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 truncate">
                    {row.eventKind === 'issue' ? (
                      <p className="truncate text-xs font-semibold text-zinc-900">
                        {row.machineName || 'Machine'}
                        {row.productName ? <span className="font-normal text-zinc-500"> · {row.productName}</span> : null}
                      </p>
                    ) : (
                      <p className="truncate text-xs text-zinc-600">
                        {row.batchNumber ? (
                          <Link
                            to={`/batches/${encodeURIComponent(row.batchNumber)}`}
                            className="font-mono font-semibold text-[var(--accent-strong)] hover:underline"
                          >
                            {row.batchNumber}
                          </Link>
                        ) : '—'}
                        {row.eventKind === 'transfer' && row.targetBatchNumber ? (
                          <>
                            {' → '}
                            <Link
                              to={`/batches/${encodeURIComponent(row.targetBatchNumber)}`}
                              className="font-mono font-semibold text-amber-800 hover:underline"
                            >
                              {row.targetBatchNumber}
                            </Link>
                          </>
                        ) : null}
                        <span className="text-zinc-500"> · {prettyLabel(row.color || row.label)}</span>
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      'shrink-0 font-bold tabular-nums text-xs',
                      row.direction === 'IN'
                        ? 'text-emerald-700'
                        : row.eventKind === 'writeoff'
                          ? 'text-rose-700'
                          : 'text-amber-800',
                    )}
                  >
                    {row.direction === 'IN' ? '+' : '−'}
                    {Number(row.qtyKg).toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
                  </span>
                </div>
              </article>
            ))
          )}
        </div>

        <div className="hidden md:block">
          <CustomTable1 data={rows} columns={columns} loading={query.isLoading} />
        </div>
      </div>
    </PageLayout>
  )
}
