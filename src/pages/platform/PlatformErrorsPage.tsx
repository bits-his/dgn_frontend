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
  factoryName: string | null
  actorName: string | null
  actorEmail: string | null
  createdAt: string
}

export function PlatformErrorsPage() {
  const [search, setSearch] = useState('')
  const [source, setSource] = useState('all')
  const [status, setStatus] = useState('OPEN')

  const errors = useQuery({
    queryKey: ['platform-errors', status, source],
    queryFn: async () => {
      const { data } = await api.get('/platform/errors', { params: { status, source } })
      return data.data as ErrorRow[]
    },
  })

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (errors.data || []).filter((row) => {
      if (!term) return true
      return `${row.message} ${row.path || ''} ${row.pageUrl || ''} ${row.factoryName || ''} ${row.actorEmail || ''}`.toLowerCase().includes(term)
    })
  }, [errors.data, search])

  const columns = useMemo<ColumnDef<ErrorRow>[]>(
    () => [
      {
        accessorKey: 'message',
        header: 'Error',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">{row.original.message}</p>
            <p className="text-xs text-zinc-500">{row.original.path || row.original.pageUrl || 'Unknown place'}</p>
          </div>
        ),
      },
      { accessorKey: 'source', header: 'From', cell: ({ row }) => (row.original.source === 'ui' ? 'Screen' : 'Server') },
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
    <PageLayout title="Errors" description="Screen and server errors, with the page and the person who hit them.">
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        <Input placeholder="Search error, page, factory, or person" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="OPEN">Open</SelectItem>
            <SelectItem value="RESOLVED">Resolved</SelectItem>
            <SelectItem value="all">All statuses</SelectItem>
          </SelectContent>
        </Select>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Screen and server</SelectItem>
            <SelectItem value="ui">Screen</SelectItem>
            <SelectItem value="backend">Server</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {errors.isError ? (
        <p className="py-6 text-sm text-red-600">Could not load errors.</p>
      ) : rows.length === 0 && !errors.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">No errors in this list.</p>
      ) : (
        <>
          <div className="hidden md:block">
            <CustomTable1 data={rows} columns={columns} loading={errors.isLoading} />
          </div>
          <div className="grid gap-2 md:hidden">
            {rows.map((row) => (
              <article key={row.id} className="rounded-lg border border-slate-200 px-3 py-3">
                <p className="text-sm font-semibold">{row.message}</p>
                <p className="mt-1 text-xs text-zinc-500">{row.path || row.pageUrl || 'Unknown place'}</p>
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
    </PageLayout>
  )
}
