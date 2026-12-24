import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import CustomTable1 from '@/components/CustomTable1'

type AuditRow = {
  id: number
  factoryName: string
  action: string
  entityType: string
  entityId: string | null
  actor: string | null
  createdAt: string
}

export function PlatformAuditPage() {
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('all')

  const audit = useQuery({
    queryKey: ['platform-audit'],
    queryFn: async () => {
      const { data } = await api.get('/platform/audit')
      return data.data as AuditRow[]
    },
  })

  const actions = Array.from(new Set((audit.data || []).map((row) => row.action)))

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (audit.data || []).filter((row) => {
      if (action !== 'all' && row.action !== action) return false
      if (!term) return true
      return `${row.action} ${row.entityType} ${row.factoryName} ${row.actor || ''} ${row.entityId || ''}`.toLowerCase().includes(term)
    })
  }, [audit.data, search, action])

  const columns = useMemo<ColumnDef<AuditRow>[]>(
    () => [
      {
        accessorKey: 'action',
        header: 'Action',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">{row.original.action}</p>
            <p className="text-xs text-zinc-500">
              {row.original.entityType}
              {row.original.entityId ? ` #${row.original.entityId}` : ''}
            </p>
          </div>
        ),
      },
      { accessorKey: 'factoryName', header: 'Where' },
      { accessorKey: 'actor', header: 'Actor', cell: ({ row }) => row.original.actor || 'System' },
      {
        accessorKey: 'createdAt',
        header: 'When',
        cell: ({ row }) => (row.original.createdAt ? new Date(row.original.createdAt).toLocaleString() : '—'),
      },
    ],
    [],
  )

  return (
    <PageLayout title="Audit" description="Platform changes to factories, billing, and admins.">
      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <Input placeholder="Search action, factory, or person" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actions</SelectItem>
            {actions.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {audit.isError ? (
        <p className="py-6 text-sm text-red-600">Could not load the audit log.</p>
      ) : (
        <CustomTable1 data={rows} columns={columns} loading={audit.isLoading} />
      )}
    </PageLayout>
  )
}
