import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type StockCategory =
  | 'ALL'
  | 'SCRAP'
  | 'CRUSHED'
  | 'WASHED'
  | 'PELLET'
  | 'MIXED'
  | 'MASTERBATCH'
  | 'VIRGIN'
  | 'FINISHED'
  | 'OTHER'

type StockItem = {
  id: string
  organizationId: number
  factoryName: string
  factoryType: string
  name: string
  code: string | null
  kind: string
  category: Exclude<StockCategory, 'ALL'>
  categoryLabel: string
  colors: string[]
  isMixed: boolean
  location: string
  batchNumber: string | null
  qty: number
  uom: string
}

type StockData = {
  factories: Array<{ id: number; name: string; factoryType: string; mergeRecycleStoreByColor?: boolean }>
  items: StockItem[]
}

const CAT_BADGE: Record<string, string> = {
  SCRAP: 'bg-zinc-100 text-zinc-800 border-zinc-200',
  CRUSHED: 'bg-amber-50 text-amber-800 border-amber-200',
  WASHED: 'bg-sky-50 text-sky-800 border-sky-200',
  PELLET: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  MIXED: 'bg-purple-50 text-purple-800 border-purple-200',
  MASTERBATCH: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
  VIRGIN: 'bg-teal-50 text-teal-800 border-teal-200',
  FINISHED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  OTHER: 'bg-slate-100 text-slate-700 border-slate-200',
}

const RAW_TYPES: Array<[StockCategory, string]> = [
  ['ALL', 'All raw types'],
  ['SCRAP', 'Scrap / Unprocessed'],
  ['CRUSHED', 'Crushed'],
  ['WASHED', 'Washed flakes'],
  ['PELLET', 'Pellets'],
  ['MIXED', 'Mixed material'],
  ['MASTERBATCH', 'Masterbatch'],
  ['VIRGIN', 'Virgin'],
  ['OTHER', 'Other material'],
]

export function GroupInventoryPage() {
  const [orgId, setOrgId] = useState<string>('all')
  const [stockTab, setStockTab] = useState<'raw' | 'finished'>('raw')
  const [typeFilter, setTypeFilter] = useState<StockCategory>('ALL')
  const [search, setSearch] = useState('')

  const q = useQuery({
    queryKey: ['group-inventory', orgId],
    queryFn: async () => {
      const { data } = await api.get('/group/inventory', {
        params: orgId === 'all' ? undefined : { organizationId: orgId },
      })
      return data.data as StockData
    },
  })

  const factories = q.data?.factories || []
  const mergeOrgIds = useMemo(
    () => new Set(factories.filter((f) => f.mergeRecycleStoreByColor).map((f) => f.id)),
    [factories],
  )
  const rawItems = q.data?.items || []
  const allItems = useMemo(() => {
    if (!mergeOrgIds.size) return rawItems
    const out: StockItem[] = []
    const grouped = new Map<string, StockItem & { _batches: Set<string> }>()
    for (const item of rawItems) {
      if (item.category === 'FINISHED' || !mergeOrgIds.has(item.organizationId)) {
        out.push(item)
        continue
      }
      const colorKey = item.colors.length ? [...item.colors].sort().join(',').toUpperCase() : item.name.toUpperCase()
      const key = `${item.organizationId}::${item.location}::${item.category}::${colorKey}`
      const existing = grouped.get(key)
      if (!existing) {
        grouped.set(key, {
          ...item,
          _batches: new Set(item.batchNumber ? [item.batchNumber] : []),
        })
      } else {
        existing.qty = +(existing.qty + item.qty).toFixed(3)
        if (item.batchNumber) existing._batches.add(item.batchNumber)
        if (existing._batches.size > 1) {
          existing.batchNumber = `${existing._batches.size} lots · FIFO`
        }
      }
    }
    return [...out, ...Array.from(grouped.values()).map(({ _batches, ...item }) => item)]
  }, [rawItems, mergeOrgIds])
  const showFactoryCol = orgId === 'all'

  const rawCount = useMemo(() => allItems.filter((i) => i.category !== 'FINISHED').length, [allItems])
  const fgCount = useMemo(() => allItems.filter((i) => i.category === 'FINISHED').length, [allItems])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return allItems.filter((item) => {
      if (stockTab === 'finished') {
        if (item.category !== 'FINISHED') return false
      } else {
        if (item.category === 'FINISHED') return false
        if (typeFilter !== 'ALL' && item.category !== typeFilter) return false
      }
      if (term) {
        const hay = `${item.name} ${item.factoryName} ${item.location} ${item.batchNumber || ''} ${item.categoryLabel} ${item.colors.join(' ')}`.toLowerCase()
        if (!hay.includes(term)) return false
      }
      return true
    })
  }, [allItems, stockTab, typeFilter, search])

  return (
    <PageLayout
      title="Factory stock"
      description="Live raw materials and finished goods across all sub-factories."
      actions={
        <Select value={orgId} onValueChange={setOrgId}>
          <SelectTrigger className="h-8 w-[180px] sm:w-[210px] bg-white text-xs font-medium">
            <SelectValue placeholder="All factories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All factories</SelectItem>
            {factories.map((f) => (
              <SelectItem key={f.id} value={String(f.id)} className="text-xs">
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <div className="space-y-3">
        {/* Raw vs Finished goods tabs + Type Select + Search */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={stockTab}
            onValueChange={(v) => {
              setStockTab(v as 'raw' | 'finished')
              setTypeFilter('ALL')
            }}
          >
            <TabsList className="grid h-9 w-full grid-cols-2 sm:w-72">
              <TabsTrigger value="raw" className="text-xs">Raw / Materials ({rawCount})</TabsTrigger>
              <TabsTrigger value="finished" className="text-xs">Finished goods ({fgCount})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {stockTab === 'raw' && (
              <div className="w-full sm:w-44">
                <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as StockCategory)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    {RAW_TYPES.map(([val, label]) => (
                      <SelectItem key={val} value={val}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={stockTab === 'raw' ? 'Search color, batch, location…' : 'Search product, location…'}
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Table / Mobile list */}
        {q.isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
            No {stockTab === 'finished' ? 'finished goods' : 'raw materials'} match this filter.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* Mobile */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filtered.map((item) => (
                <div key={item.id} className="space-y-1.5 px-3.5 py-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {stockTab === 'finished' ? (
                        <p className="truncate font-semibold text-slate-900">{item.name}</p>
                      ) : (
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${CAT_BADGE[item.category] || CAT_BADGE.OTHER}`}>
                          {item.categoryLabel}
                        </span>
                      )}
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {showFactoryCol ? `${item.factoryName} · ` : ''}{item.location}
                        {item.batchNumber ? ` · ${item.batchNumber}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-slate-900">
                      {item.qty.toLocaleString(undefined, { maximumFractionDigits: 1 })} {item.uom}
                    </span>
                  </div>
                  {stockTab === 'raw' && (item.colors.length > 0 || item.isMixed) && (
                    <div className="flex flex-wrap gap-1">
                      {item.isMixed && (
                        <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-800">
                          Mixed
                        </span>
                      )}
                      {item.colors.map((c) => (
                        <span key={c} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop */}
            <table className="hidden w-full text-left text-xs md:table">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  {showFactoryCol && <th className="px-4 py-2.5">Factory</th>}
                  {stockTab === 'finished' ? (
                    <th className={showFactoryCol ? 'px-3 py-2.5' : 'px-4 py-2.5'}>Product</th>
                  ) : (
                    <>
                      <th className={showFactoryCol ? 'px-3 py-2.5' : 'px-4 py-2.5'}>Type</th>
                      <th className="px-3 py-2.5">Color</th>
                    </>
                  )}
                  <th className="px-3 py-2.5">Location</th>
                  <th className="px-3 py-2.5">Batch</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    {showFactoryCol && (
                      <td className="px-4 py-2.5 text-[11px] font-medium text-slate-700">{item.factoryName}</td>
                    )}
                    {stockTab === 'finished' ? (
                      <td className={cn('py-2.5 font-semibold text-slate-900', showFactoryCol ? 'px-3' : 'px-4')}>{item.name}</td>
                    ) : (
                      <>
                        <td className={cn('py-2.5', showFactoryCol ? 'px-3' : 'px-4')}>
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${CAT_BADGE[item.category] || CAT_BADGE.OTHER}`}>
                            {item.categoryLabel}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {item.isMixed && (
                              <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-800">
                                Mixed
                              </span>
                            )}
                            {item.colors.map((c) => (
                              <span key={c} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                                {c}
                              </span>
                            ))}
                            {!item.isMixed && item.colors.length === 0 && (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                        </td>
                      </>
                    )}
                    <td className="px-3 py-2.5 text-slate-600">{item.location}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">{item.batchNumber || '—'}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900 whitespace-nowrap">
                      {item.qty.toLocaleString(undefined, { maximumFractionDigits: 1 })} {item.uom}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageLayout>
  )
}
