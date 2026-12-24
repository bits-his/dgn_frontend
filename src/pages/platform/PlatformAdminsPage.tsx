import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import CustomTable1 from '@/components/CustomTable1'
import { StatusPill } from './status'
import type { AdminRow } from './types'

export function PlatformAdminsPage() {
  const qc = useQueryClient()
  const [error, setError] = useState('')

  const admins = useQuery({
    queryKey: ['platform-admins'],
    queryFn: async () => {
      const { data } = await api.get('/platform/admins')
      return data.data as AdminRow[]
    },
  })

  const setStatus = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      await api.patch(`/platform/admins/${id}/status`, { isActive })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platform-admins'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not update admin.')
    },
  })

  const columns = useMemo<ColumnDef<AdminRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Admin',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">{row.original.name}</p>
            <p className="text-xs text-zinc-500">{row.original.email}</p>
          </div>
        ),
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => <StatusPill active={row.original.isActive} inactiveLabel="Inactive" />,
      },
      {
        accessorKey: 'createdAt',
        header: 'Added',
        cell: ({ row }) => (row.original.createdAt ? new Date(row.original.createdAt).toLocaleDateString() : '—'),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="outline"
              disabled={setStatus.isPending}
              onClick={() => {
                setError('')
                setStatus.mutate({ id: row.original.id, isActive: !row.original.isActive })
              }}
            >
              {row.original.isActive ? 'Deactivate' : 'Reactivate'}
            </Button>
          </div>
        ),
      },
    ],
    [setStatus],
  )

  const activeCount = (admins.data || []).filter((admin) => admin.isActive).length

  return (
    <PageLayout
      title="Admins"
      actions={
        <Button size="sm" asChild>
          <Link to="/platform/admins/new">Add admin</Link>
        </Button>
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-2">
          <p className="text-xs font-medium text-sky-800">Admins</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-sky-950">{admins.data?.length ?? 0}</p>
        </div>
        <div className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-2">
          <p className="text-xs font-medium text-teal-800">Active</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-teal-950">{activeCount}</p>
        </div>
      </div>
      {error && <p className="mb-3 text-xs text-red-600">{error}</p>}
      <CustomTable1 data={admins.data || []} columns={columns} loading={admins.isLoading} pagination={false} />
    </PageLayout>
  )
}
