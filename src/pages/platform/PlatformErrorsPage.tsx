import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import CustomTable1 from '@/components/CustomTable1'

type ErrorRow = {
  id: number
  source: string
  status: string
  message: string
  path: string | null
  pageUrl: string | null
  method: string | null
  statusCode: number | null
  factoryName: string | null
  actorName: string | null
  actorEmail: string | null
  createdAt: string
}

const RANGE_OPTIONS = [
  { id: '1', label: 'Today' },
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
] as const

function countBy<T>(rows: T[], keyFn: (r: T) => string): Array<[string, number]> {
  const map = new Map<string, number>()
  for (const r of rows) {
    const k = keyFn(r) || 'Unknown'
    map.set(k, (map.get(k) || 0) + 1)
  }
  return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5)
}

export function PlatformErrorsPage() {
  const [search, setSearch] = useState('')
  const [source, setSource] = useState('all')
  const [status, setStatus] = useState('all')
  const [factoryFilter, setFactoryFilter] = useState('all')
  const [range, setRange] = useState<string>('30')

  const errors = useQuery({
    queryKey: ['platform-errors', status, source],
    queryFn: async () => {
      const { data } = await api.get('/platform/errors', { params: { status, source, limit: 300 } })
      return data.data as ErrorRow[]
    },
  })

  const factoryNames = useMemo(() => {
    const set = new Set<string>()
    for (const r of errors.data || []) {
      if (r.factoryName) set.add(r.factoryName)
    }
    return Array.from(set).sort()
  }, [errors.data])

  const rows = useMemo(() => {
    const now = Date.now()
    const cutoff =
      range === '1'
        ? now - 24 * 60 * 60 * 1000
        : range === '7'
          ? now - 7 * 24 * 60 * 60 * 1000
          : range === '30'
            ? now - 30 * 24 * 60 * 60 * 1000
            : 0
    const term = search.trim().toLowerCase()
    return (errors.data || []).filter((row) => {
      if (cutoff && row.createdAt && new Date(row.createdAt).getTime() < cutoff) return false
      if (factoryFilter !== 'all' && (row.factoryName || '') !== factoryFilter) return false
      if (!term) return true
      return `${row.message} ${row.path || ''} ${row.pageUrl || ''} ${row.factoryName || ''} ${row.actorEmail || ''}`
        .toLowerCase()
        .includes(term)
    })
  }, [errors.data, search, factoryFilter, range])

  const stats = useMemo(() => {
    const open = rows.filter((r) => r.status === 'OPEN').length
    const resolved = rows.filter((r) => r.status === 'RESOLVED').length
    const server500 = rows.filter((r) => (r.statusCode || 0) >= 500 || r.source === 'backend').length
    const affectedFactories = new Set(rows.map((r) => r.factoryName).filter(Boolean)).size
    const affectedUsers = new Set(rows.map((r) => r.actorEmail || r.actorName).filter(Boolean)).size
    return {
      total: rows.length,
      open,
      resolved,
      server500,
      affectedFactories,
      affectedUsers,
      byFactory: countBy(rows, (r) => r.factoryName || 'Platform / unknown'),
      byEndpoint: countBy(rows, (r) => r.path || r.pageUrl || 'unknown'),
      byGroup: countBy(rows, (r) => r.message || 'Unknown error'),
    }
  }, [rows])

  const columns = useMemo<ColumnDef<ErrorRow>[]>(
    () => [
      {
        accessorKey: 'message',
        header: 'Error',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900">{row.original.message}</p>
            <p className="text-xs font-mono text-zinc-500">
              {row.original.method ? `${row.original.method} ` : ''}
              {row.original.path || row.original.pageUrl || 'Unknown place'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'source',
        header: 'From',
        cell: ({ row }) => (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
            {row.original.source === 'ui' ? 'Screen' : 'Server'}
            {row.original.statusCode ? ` · ${row.original.statusCode}` : ''}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              row.original.status === 'OPEN' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {row.original.status}
          </span>
        ),
      },
      {
        id: 'who',
        header: 'Who',
        cell: ({ row }) => row.original.actorName || row.original.actorEmail || 'Unknown',
      },
      { accessorKey: 'factoryName', header: 'Factory', cell: ({ row }) => row.original.factoryName || '—' },
      {
        accessorKey: 'createdAt',
        header: 'When',
        cell: ({ row }) => (row.original.createdAt ? new Date(row.original.createdAt).toLocaleString() : '—'),
      },
      {
        id: 'open',
        header: '',
        cell: ({ row }) => (
          <Button size="sm" variant="outline" asChild>
            <Link to={`/platform/errors/${row.original.id}`}>Open</Link>
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <PageLayout
      title="Errors"
      description="Grouped application errors from stored diagnostics so you can spot where issues come from and fix them quickly."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                range === opt.id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="OPEN">Open</SelectItem>
              <SelectItem value="RESOLVED">Resolved</SelectItem>
            </SelectContent>
          </Select>
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Screen and server</SelectItem>
              <SelectItem value="ui">Screen (UI)</SelectItem>
              <SelectItem value="backend">Server (API)</SelectItem>
            </SelectContent>
          </Select>
          <Select value={factoryFilter} onValueChange={setFactoryFilter}>
            <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Factory" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All factories</SelectItem>
              {factoryNames.map((name) => (
                <SelectItem key={name} value={name}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            className="h-9 text-xs"
            placeholder="Search error, route, factory, or user"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          <KpiCard label="Errors" value={stats.total} />
          <KpiCard label="Open" value={stats.open} tone={stats.open > 0 ? 'rose' : undefined} />
          <KpiCard label="Resolved" value={stats.resolved} tone="emerald" />
          <KpiCard label="Server / 5xx" value={stats.server500} />
          <KpiCard label="Affected users" value={stats.affectedUsers} />
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <BreakdownCard title="Errors by factory" items={stats.byFactory} />
          <BreakdownCard title="Errors by endpoint" items={stats.byEndpoint} mono />
          <BreakdownCard title="Most frequent errors" items={stats.byGroup} />
        </div>

        {errors.isError ? (
          <p className="py-6 text-sm text-red-600">Could not load errors.</p>
        ) : rows.length === 0 && !errors.isLoading ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 py-8 text-center text-xs text-zinc-500">
            No errors match these filters.
          </p>
        ) : (
          <>
            <div className="hidden md:block">
              <CustomTable1 data={rows} columns={columns} loading={errors.isLoading} />
            </div>
            <div className="grid gap-2 md:hidden">
              {rows.map((row) => (
                <article key={row.id} className="rounded-lg border border-slate-200 bg-white px-3 py-3">
                  <p className="text-sm font-semibold">{row.message}</p>
                  <p className="mt-1 font-mono text-xs text-zinc-500">{row.path || row.pageUrl || 'Unknown place'}</p>
                  <p className="mt-1 text-xs text-zinc-600">
                    {row.actorName || row.actorEmail || 'Unknown'} · {row.factoryName || 'No factory'}
                  </p>
                  <Button size="sm" variant="outline" className="mt-3" asChild>
                    <Link to={`/platform/errors/${row.id}`}>Open</Link>
                  </Button>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </PageLayout>
  )
}

function KpiCard({ label, value, tone }: { label: string; value: number; tone?: 'rose' | 'emerald' }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p
        className={`mt-1 text-2xl font-bold tabular-nums ${
          tone === 'rose' ? 'text-rose-700' : tone === 'emerald' ? 'text-emerald-700' : 'text-slate-900'
        }`}
      >
        {value}
      </p>
    </div>
  )
}

function BreakdownCard({
  title,
  items,
  mono,
}: {
  title: string
  items: Array<[string, number]>
  mono?: boolean
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <h3 className="mb-2 text-xs font-semibold text-slate-900">{title}</h3>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">No data</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map(([label, count]) => (
            <li key={label} className="flex items-center justify-between gap-2 text-xs">
              <span className={`truncate text-slate-700 ${mono ? 'font-mono text-[11px]' : ''}`}>{label}</span>
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-700">
                {count}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
