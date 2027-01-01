import { useMemo } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Plus, Eye, Play } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import CustomTable1 from '@/components/CustomTable1'
import { Button } from '@/components/ui/button'
import {
  STAGE_META,
  type InputBatch,
  colorName,
  formatBusinessDate,
  formatCreatedAt,
  qtyLabel,
} from '@/pages/ProcessStagePage'
import { materialKindLabel } from '@/lib/materialLabels'
import { useTranslation } from '@/i18n/LanguageContext'
import { useAuthStore } from '@/stores/auth-store'

type QueueRow = InputBatch & {
  crushSessionId?: number
  viewBatchNumber?: string | null
}

function crushLotSummary(inputs: Array<{ batchNumber: string }>, qtyOnCrusher: number) {
  const kg = `${Number(qtyOnCrusher || 0).toLocaleString()} kg on crusher`
  if (inputs.length <= 1) {
    return [inputs[0]?.batchNumber, kg].filter(Boolean).join(' · ')
  }
  return `${inputs.length} lots · ${kg}`
}

function MobileColorList({ items }: { items: Array<{ color: string; qty: number }> }) {
  if (!items.length) {
    return <span className="text-xs text-[var(--ink-muted)]">—</span>
  }
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
      {items.map((item) => (
        <div key={`${item.color}-${item.qty}`} className="flex min-w-0 items-baseline justify-between gap-2">
          <span className="truncate text-xs text-zinc-800">{colorName(item.color)}</span>
          <span className="shrink-0 text-xs font-semibold tabular-nums text-zinc-900">
            {qtyLabel(item.qty, 'kg')}
          </span>
        </div>
      ))}
    </div>
  )
}

export function ProcessStageListPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { stage = 'sorting' } = useParams()
  const [searchParams] = useSearchParams()

  const meta = STAGE_META[stage] || STAGE_META.sorting
  const isSorting = stage === 'sorting'
  const isCrushing = stage === 'crushing'
  const isWashing = stage === 'washing'
  const isRecycling = stage === 'recycling'
  const isRecrushing = stage === 'recrushing'
  const openCrushing = Boolean(useAuthStore((s) => s.user)?.organization?.enableOpenCrushing)
  const batSessions = openCrushing && (isWashing || isRecycling || isRecrushing)
  const showColor = !isSorting && !isCrushing
  const batchParam = searchParams.get('batch')

  const inputs = useQuery({
    queryKey: ['process-inputs', stage],
    enabled: !batSessions,
    queryFn: async () => {
      const { data } = await api.get(`/process/${stage}/inputs`)
      return data.data as InputBatch[]
    },
  })

  const stageSessions = useQuery({
    queryKey: [stage + '-sessions', batchParam || ''],
    enabled: batSessions,
    queryFn: async () => {
      const { data } = await api.get(`/process/${stage}/sessions`, {
        params: batchParam ? { batch: batchParam } : undefined,
      })
      return (data.data || []) as Array<{
        id: number
        sessionNumber: string
        batLabel: string
        startedAt?: string | null
        qtyToWash: number
        qtyToRecycle: number
        qtyToRecrush: number
        qtyOnCrusher?: number
        qtyCrushed: number
        qtyWashed: number
        outputBatchNumber?: string | null
        outputBatchOpen?: boolean
        colorRemaining?: Array<{ color: string; qtyRemaining: number }>
      }>
    },
  })

  const openSessions = useQuery({
    queryKey: ['crush-sessions', 'OPEN'],
    enabled: isCrushing && openCrushing,
    queryFn: async () => {
      const { data } = await api.get('/process/crushing/sessions', { params: { status: 'OPEN' } })
      return (data.data || []) as Array<{
        id: number
        sessionNumber: string
        batLabel?: string
        startedAt?: string | null
        qtyOnCrusher: number
        outputBatchNumber?: string | null
        inputs: Array<{ batchNumber: string }>
      }>
    },
  })

  const queueRows = useMemo((): QueueRow[] => {
    const lots = (inputs.data || []) as QueueRow[]
    if (!(isCrushing && openCrushing)) return lots
    const openRows = (openSessions.data || []).map((session) => {
      const viewBatchNumber = session.outputBatchNumber || session.inputs[0]?.batchNumber || null
      return {
        id: session.id,
        crushSessionId: session.id,
        batchNumber: session.batLabel || session.outputBatchNumber || session.sessionNumber,
        viewBatchNumber,
        batchType: 'OPEN',
        qtyRemaining: session.qtyOnCrusher,
        availableKg: session.qtyOnCrusher,
        uom: 'kg',
        businessDate: session.startedAt,
        createdAt: session.startedAt || undefined,
        materialKind: 'Scrap on crusher',
      } satisfies QueueRow
    })
    return [...openRows, ...lots]
  }, [inputs.data, isCrushing, openCrushing, openSessions.data])

  const queueColumns = useMemo((): ColumnDef<QueueRow>[] => [
    {
      accessorKey: 'businessDate',
      header: () => t('Date'),
      cell: ({ row }) => (
        <span className="text-xs sm:text-sm font-bold tabular-nums text-foreground">
          {formatBusinessDate(row.original.businessDate) || formatCreatedAt(row.original.createdAt)}
        </span>
      ),
    },
    {
      accessorKey: 'batchNumber',
      header: () => t('Batch'),
      meta: { mobilePrimary: true },
      cell: ({ row }) => {
        const viewBatch = row.original.viewBatchNumber || row.original.batchNumber
        return (
        <div>
          {viewBatch ? (
          <Link
            to={`/batches/${viewBatch}`}
            className="font-semibold tracking-tight text-sm text-[var(--accent-strong)] hover:underline"
          >
            {row.original.batchNumber}
          </Link>
          ) : (
          <p className="font-semibold tracking-tight text-sm text-[var(--accent-strong)]">
            {row.original.batchNumber}
          </p>
          )}
          <p className="mt-0.5 hidden md:block text-xs text-[var(--ink-faint)]">{row.original.batchType}</p>
        </div>
        )
      },
    },
    ...(showColor
      ? [
          {
            accessorKey: 'sortColor',
            header: () => t('Color'),
            meta: { mobileFull: true },
            cell: ({ row }: { row: { original: QueueRow } }) => {
              const colorItems = row.original.colorItems
              if (colorItems && colorItems.length > 0) {
                // Inputs carry server-computed qtyAvailable per colour.
                const colourKg = (c: (typeof colorItems)[number]) =>
                  Number(c.qtyAvailable ?? 0)
                const fullTooltip = colorItems
                  .map((c) => `${colorName(c.color)}: ${colourKg(c)}kg`)
                  .join(' · ')

                return (
                  <>
                    <div className="md:hidden">
                      <MobileColorList
                        items={colorItems.map((c) => ({ color: c.color, qty: colourKg(c) }))}
                      />
                    </div>
                    <div
                      className="hidden md:flex items-center gap-1 sm:gap-1.5 flex-nowrap"
                      title={fullTooltip}
                    >
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-medium bg-zinc-100 text-zinc-800 border border-zinc-200/80 shrink-0">
                        {colorName(colorItems[0].color)}: {colourKg(colorItems[0])}kg
                      </span>
                      {colorItems.length > 1 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-zinc-100 text-zinc-800 border border-zinc-200/80 shrink-0">
                          {colorName(colorItems[1].color)}: {colourKg(colorItems[1])}kg
                        </span>
                      )}
                      {colorItems.length > 2 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 shrink-0 cursor-default">
                          +{colorItems.length - 2} more
                        </span>
                      )}
                    </div>
                  </>
                )
              }
              return (
                <span className="text-xs sm:text-sm text-[var(--ink-muted)]">
                  {colorName(row.original.sortColor)}
                </span>
              )
            },
          },
        ]
      : []),
    {
      accessorFn: (row) =>
        row.materialKind ||
        materialKindLabel({
          inboundForm: row.inboundForm || row.scrapReceipt?.inboundForm,
          batchType: row.batchType,
          materialName: row.material?.name,
        }),
      id: 'material',
      header: () => t('Material'),
      cell: ({ row }) => {
        const kind =
          row.original.materialKind ||
          materialKindLabel({
            inboundForm: row.original.inboundForm || row.original.scrapReceipt?.inboundForm,
            batchType: row.original.batchType,
            materialName: row.original.material?.name,
          })
        return (
          <div>
            <span className="text-sm font-medium text-foreground block">{kind}</span>
            <span className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 block">
              {qtyLabel(
                row.original.availableKg != null
                  ? row.original.availableKg
                  : row.original.qtyRemaining,
                row.original.uom,
              )}
            </span>
          </div>
        )
      },
    },
    {
      id: 'actions',
      header: () => t('Action'),
      enableSorting: false,
      cell: ({ row }) => {
        const viewBatch = row.original.viewBatchNumber || row.original.batchNumber
        return (
        <div className="flex items-center justify-end gap-1.5">
          {viewBatch ? (
          <Button
            variant="outline"
            size="sm"
            className="h-7 sm:h-8 px-2 sm:px-2.5 text-xs font-medium cursor-pointer"
            onClick={() => navigate(`/batches/${viewBatch}`)}
            title="View batch details"
          >
            <Eye className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            <span className="hidden sm:inline">{t('View')}</span>
          </Button>
          ) : null}
          <Button
            size="sm"
            className="h-7 sm:h-8 px-2 sm:px-3 text-xs font-semibold cursor-pointer"
            onClick={() =>
              row.original.crushSessionId
                ? navigate(`/process/crushing/sessions/${row.original.crushSessionId}`)
                : navigate(`/process/${stage}/new?batch=${encodeURIComponent(row.original.batchNumber)}`)
            }
          >
            <Play className="h-3 w-3 shrink-0 fill-current" />
            <span>{t('Process')}</span>
          </Button>
        </div>
        )
      },
    },
  ], [showColor, stage, navigate, t])

  const batColumns = useMemo((): ColumnDef<{
    id: number
    sessionNumber: string
    batLabel: string
    startedAt?: string | null
    qtyToWash: number
    qtyToRecycle: number
    qtyToRecrush: number
    qtyOnCrusher?: number
    qtyWashed: number
    outputBatchNumber?: string | null
    colorRemaining?: Array<{ color: string; qtyRemaining: number }>
  }>[] => [
    {
      accessorKey: 'startedAt',
      header: () => t('Date'),
      meta: { mobileOrder: 1 },
      cell: ({ row }) => (
        <span className="text-xs sm:text-sm font-bold tabular-nums text-foreground">
          {row.original.startedAt ? formatCreatedAt(row.original.startedAt) : '—'}
        </span>
      ),
    },
    {
      id: 'leftKg',
      header: () => t('Left'),
      meta: { hideOnDesktop: true, mobileOrder: 4 },
      cell: ({ row }) => {
        const left = isRecrushing
          ? Number(row.original.qtyToRecrush || 0)
          : isRecycling
            ? Number(row.original.qtyToRecycle || 0)
            : Number(row.original.qtyToWash || 0)
        return (
          <span className="text-sm font-semibold tabular-nums text-emerald-700">
            {qtyLabel(left, 'kg')}
          </span>
        )
      },
    },
    {
      accessorKey: 'batLabel',
      header: () => t('Batch'),
      meta: { mobilePrimary: true },
      cell: ({ row }) => {
        const showSession = row.original.sessionNumber && row.original.sessionNumber !== row.original.batLabel
        return (
        <div>
          <p className="font-semibold tracking-tight text-sm text-[var(--accent-strong)]">
            {row.original.batLabel}
          </p>
          {showSession ? (
            <p className="mt-0.5 text-xs text-[var(--ink-faint)]">{row.original.sessionNumber}</p>
          ) : null}
        </div>
        )
      },
    },
    {
      id: 'color',
      header: () => t('Color'),
      meta: { mobileFull: true },
      cell: ({ row }) => {
        const colorItems = row.original.colorRemaining || []
        if (!colorItems.length) {
          return <span className="text-xs sm:text-sm text-[var(--ink-muted)]">—</span>
        }
        const fullTooltip = colorItems
          .map((c) => `${colorName(c.color)}: ${Number(c.qtyRemaining || 0)}kg`)
          .join(' · ')
        return (
          <>
            <div className="md:hidden">
              <MobileColorList
                items={colorItems.map((c) => ({
                  color: c.color,
                  qty: Number(c.qtyRemaining || 0),
                }))}
              />
            </div>
            <div className="hidden md:flex items-center gap-1 sm:gap-1.5 flex-nowrap" title={fullTooltip}>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-medium bg-zinc-100 text-zinc-800 border border-zinc-200/80 shrink-0">
                {colorName(colorItems[0].color)}: {Number(colorItems[0].qtyRemaining || 0)}kg
              </span>
              {colorItems.length > 1 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-zinc-100 text-zinc-800 border border-zinc-200/80 shrink-0">
                  {colorName(colorItems[1].color)}: {Number(colorItems[1].qtyRemaining || 0)}kg
                </span>
              )}
              {colorItems.length > 2 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 shrink-0 cursor-default">
                  +{colorItems.length - 2} more
                </span>
              )}
            </div>
          </>
        )
      },
    },
    {
      id: 'remaining',
      header: () => t('Material'),
      meta: { mobileOrder: 2 },
      cell: ({ row }) => (
        <div>
          <span className="text-sm font-medium text-foreground block">
            {isRecrushing || isRecycling ? 'Washed scrap' : 'Crushed scrap'}
          </span>
          {isWashing ? (
            <span className="hidden md:block text-xs text-[var(--ink-muted)]">
              {qtyLabel(row.original.qtyWashed, 'kg')} washed
            </span>
          ) : null}
          <span className="hidden md:block text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {qtyLabel(isRecrushing ? row.original.qtyToRecrush : isRecycling ? row.original.qtyToRecycle : row.original.qtyToWash, 'kg')} left
          </span>
        </div>
      ),
    },
    {
      id: 'washedKg',
      header: () => t('Washed'),
      meta: { hideOnDesktop: true, mobileOrder: 3 },
      cell: ({ row }) => (
        <span className="text-sm font-semibold tabular-nums text-foreground">
          {qtyLabel(row.original.qtyWashed, 'kg')}
        </span>
      ),
    },
    {
      id: 'actions',
      header: () => t('Action'),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.original.outputBatchNumber ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7 sm:h-8 px-2 sm:px-2.5 text-xs font-medium cursor-pointer"
              onClick={() => navigate(`/batches/${row.original.outputBatchNumber}`)}
              title="View batch details"
            >
              <Eye className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <span className="hidden sm:inline">{t('View')}</span>
            </Button>
          ) : null}
          <Button
            size="sm"
            className="h-7 sm:h-8 px-2 sm:px-3 text-xs font-semibold cursor-pointer"
            onClick={() => navigate(`/process/${stage}/sessions/${row.original.id}`)}
          >
            <Play className="h-3 w-3 shrink-0 fill-current" />
            <span>{
              isRecycling &&
              Number(row.original.qtyToRecycle || 0) <= 0.001 &&
              Number(row.original.qtyToWash || 0) <= 0.001 &&
              Number(row.original.qtyOnCrusher || 0) <= 0.001
                ? t('Close batch')
                : t('Process')
            }</span>
          </Button>
        </div>
      ),
    },
  ], [isWashing, isRecycling, isRecrushing, navigate, stage, t])

  if (stage === 'drying') {
    return <Navigate to="/recycle-store" replace />
  }

  if (batchParam && !batSessions) {
    return <Navigate to={`/process/${stage}/new?batch=${encodeURIComponent(batchParam)}`} replace />
  }

  if (batchParam && batSessions) {
    if (stageSessions.isLoading) {
      return (
        <PageLayout title={t(meta.title)}>
          <p className="text-sm text-zinc-500">Opening batch…</p>
        </PageLayout>
      )
    }
    const match = (stageSessions.data || []).find((row) => row.outputBatchNumber === batchParam)
    if (match) {
      return <Navigate to={`/process/${stage}/sessions/${match.id}`} replace />
    }
  }

  return (
    <PageLayout
      title={t(meta.title)}
      description={
        isCrushing && openCrushing
          ? t('Start a crush, add more lots if needed. The same batch goes through washing and recycling.')
          : batSessions
            ? t('Open the same batch from crushing. Batches stay here while some kg is washed and some kg is still left.')
            : t(meta.queueTitle)
      }
      actions={
        isCrushing && openCrushing ? (
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            className="h-8 text-xs font-semibold cursor-pointer"
            onClick={() => navigate(`/process/${stage}/new`)}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>{t('Start crush')}</span>
          </Button>
        </div>
        ) : batSessions ? null : (
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            className="h-8 text-xs font-semibold cursor-pointer"
            onClick={() => navigate(`/process/${stage}/new`)}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>{t('Record {stage}', { stage: t(meta.title) })}</span>
          </Button>
        </div>
        )
      }
    >
      <div className="space-y-4">
        {isCrushing && openCrushing && (openSessions.data || []).length > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <p className="text-sm font-semibold text-amber-950">Open crushes</p>
            <p className="mt-0.5 text-xs text-amber-800">
              These crushes stay open so you can add more lots.  
            </p>
            <div className="mt-2 space-y-2">
              {(openSessions.data || []).map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-900">{(session as { batLabel?: string }).batLabel || session.sessionNumber}</p>
                    <p className="text-xs text-zinc-500">
                      {crushLotSummary(session.inputs, session.qtyOnCrusher)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="h-8 shrink-0 text-xs font-semibold"
                    onClick={() => navigate(`/process/crushing/sessions/${session.id}`)}
                  >
                    Continue
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {batSessions && (stageSessions.data || []).length > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <p className="text-sm font-semibold text-amber-950">
              {isRecrushing ? 'Open re-crushing' : isRecycling ? 'Open recycling' : 'Open washes'}
            </p>
            <p className="mt-0.5 text-xs text-amber-800">
              {isRecrushing
                ? 'These batches stay open so you can keep re-crushing.'
                : isRecycling
                  ? 'These batches stay open so you can keep recycling.'
                  : 'These batches stay open so you can keep washing.'}
            </p>
            <div className="mt-2 space-y-2">
              {(stageSessions.data || []).map((session) => {
                const left = isRecrushing
                  ? Number(session.qtyToRecrush || 0)
                  : isRecycling
                    ? Number(session.qtyToRecycle || 0)
                    : Number(session.qtyToWash || 0)
                return (
                  <div
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">{session.batLabel || session.sessionNumber}</p>
                      <p className="text-xs text-zinc-500">
                        {session.sessionNumber} · {left > 0.001 ? `${left.toLocaleString()} kg left` : 'Ready to close'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      className="h-8 text-xs font-semibold"
                      onClick={() => navigate(`/process/${stage}/sessions/${session.id}`)}
                    >
                      Continue
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}
        {batSessions ? (
        <CustomTable1
          data={stageSessions.data || []}
          columns={batColumns}
          loading={stageSessions.isLoading}
          card={true}
        />
        ) : (
        <CustomTable1
          data={queueRows}
          columns={queueColumns}
          loading={inputs.isLoading || (isCrushing && openCrushing && openSessions.isLoading)}
          card={true}
        />
        )}
      </div>
    </PageLayout>
  )
}
