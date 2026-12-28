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
      description="Stored frontend & backend errors with exact response payloads."
    >
      <div className="space-y-3">
        {/* Compact stat strip */}
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-5 sm:divide-y-0">
          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</p>
            <p className="text-base font-bold tabular-nums text-slate-900">{stats.total}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Open</p>
            <p className={`text-base font-bold tabular-nums ${stats.open > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
              {stats.open}
            </p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Resolved</p>
            <p className="text-base font-bold tabular-nums text-emerald-700">{stats.resolved}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Server 5xx</p>
            <p className="text-base font-bold tabular-nums text-slate-900">{stats.server500}</p>
          </div>
          <div className="col-span-2 px-3 py-2 sm:col-span-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Users</p>
            <p className="text-base font-bold tabular-nums text-slate-900">{stats.affectedUsers}</p>
          </div>
        </div>

        {/* Single compact filter bar */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_130px_125px_145px_165px]">
          <Input
            className="h-8 bg-white text-xs"
            placeholder="Search error, endpoint, factory, or user…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger className="h-8 bg-white text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {RANGE_OPTIONS.map((opt) => (
                <SelectItem key={opt.id} value={opt.id} className="text-xs">{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 bg-white text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All statuses</SelectItem>
              <SelectItem value="OPEN" className="text-xs">Open</SelectItem>
              <SelectItem value="RESOLVED" className="text-xs">Resolved</SelectItem>
            </SelectContent>
          </Select>
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger className="h-8 bg-white text-xs"><SelectValue placeholder="Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All sources</SelectItem>
              <SelectItem value="ui" className="text-xs">Frontend (UI)</SelectItem>
              <SelectItem value="backend" className="text-xs">Backend (API)</SelectItem>
            </SelectContent>
          </Select>
          <Select value={factoryFilter} onValueChange={setFactoryFilter}>
            <SelectTrigger className="h-8 bg-white text-xs"><SelectValue placeholder="Factory" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All factories</SelectItem>
              {factoryNames.map((name) => (
                <SelectItem key={name} value={name} className="text-xs">{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {errors.isError ? (
          <p className="py-6 text-sm text-red-600">Could not load errors.</p>
        ) : rows.length === 0 && !errors.isLoading ? (
          <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-8 text-center text-xs text-zinc-500">
            No errors match these filters.
          </p>
        ) : (
          <>
            <div className="hidden md:block">
              <CustomTable1 data={rows} columns={columns} loading={errors.isLoading} />
            </div>
            <div className="grid gap-1.5 md:hidden">
              {rows.map((row) => (
                <Link
                  key={row.id}
                  to={`/platform/errors/${row.id}`}
                  className="block rounded-lg border border-slate-200 bg-white px-3 py-2 hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-1 text-xs font-semibold text-slate-900">{row.message}</p>
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                        row.status === 'OPEN' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {row.status}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
                    {row.method ? `${row.method} ` : ''}{row.path || row.pageUrl || '—'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-500">
                    {row.factoryName || 'Platform'} · {row.actorName || row.actorEmail || 'Unknown'}
                  </p>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </PageLayout>
  )
}
