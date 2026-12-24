import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import CustomTable1 from '@/components/CustomTable1'

type FailedLoginRow = {
  id: number
  email: string | null
  slug: string | null
  reason: string | null
  ipAddress: string | null
  createdAt: string
}

type OpenErrorRow = {
  id: number
  source: string
  message: string
  path: string | null
  factoryName: string | null
  actorEmail: string | null
  createdAt: string
}

type Analytics = {
  loginsToday: number
  failedToday: number
  loginsWeek: number
  failedWeek: number
  errorsToday: number
  openErrors: number
  factories: number
  activeFactories: number
  activeUsers: number
  recentFailed: FailedLoginRow[]
  recentErrors: OpenErrorRow[]
}

export function PlatformAnalyticsPage() {
  const analytics = useQuery({
    queryKey: ['platform-analytics'],
    queryFn: async () => {
      const { data } = await api.get('/platform/analytics')
      return data.data as Analytics
    },
  })

  const data = analytics.data

  const failedColumns = useMemo<ColumnDef<FailedLoginRow>[]>(
    () => [
      {
        accessorKey: 'email',
        header: 'Email',
        cell: ({ row }) => (
          <span className="font-semibold text-slate-900">{row.original.email || 'Unknown email'}</span>
        ),
      },
      {
        accessorKey: 'reason',
        header: 'Reason',
        cell: ({ row }) => (
          <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">
            {row.original.reason || 'Failed'}
          </span>
        ),
      },
      {
        accessorKey: 'slug',
        header: 'Factory',
        cell: ({ row }) => row.original.slug || '—',
      },
      {
        accessorKey: 'ipAddress',
        header: 'IP address',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.ipAddress || '—'}</span>,
      },
      {
        accessorKey: 'createdAt',
        header: 'Time',
        cell: ({ row }) =>
          row.original.createdAt ? new Date(row.original.createdAt).toLocaleString() : '—',
      },
    ],
    [],
  )

  const errorColumns = useMemo<ColumnDef<OpenErrorRow>[]>(
    () => [
      {
        accessorKey: 'message',
        header: 'Error',
        cell: ({ row }) => (
          <Link to={`/platform/errors/${row.original.id}`} className="font-semibold hover:underline">
            {row.original.message}
          </Link>
        ),
      },
      {
        accessorKey: 'source',
        header: 'Source',
        cell: ({ row }) => (
          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
            {row.original.source || 'app'}
          </span>
        ),
      },
      {
        accessorKey: 'path',
        header: 'Path',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">{row.original.path || '—'}</span>
        ),
      },
      {
        accessorKey: 'factoryName',
        header: 'Factory',
        cell: ({ row }) => row.original.factoryName || '—',
      },
      {
        accessorKey: 'actorEmail',
        header: 'User',
        cell: ({ row }) => row.original.actorEmail || '—',
      },
      {
        accessorKey: 'createdAt',
        header: 'Time',
        cell: ({ row }) =>
          row.original.createdAt ? new Date(row.original.createdAt).toLocaleString() : '—',
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/errors/${row.original.id}`}>Open</Link>
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <PageLayout title="Analytics" description="Sign-ins, failed sign-ins, and open errors.">
      {analytics.isError ? (
        <p className="py-6 text-sm text-red-600">Could not load analytics.</p>
      ) : analytics.isLoading || !data ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
            <Stat label="Logins today" value={data.loginsToday} note={`${data.loginsWeek} this week`} tone="teal" />
            <Stat label="Failed logins today" value={data.failedToday} note={`${data.failedWeek} this week`} tone="rose" />
            <Stat label="Active users" value={data.activeUsers} note="Signed in this week" tone="sky" />
            <Stat label="Errors today" value={data.errorsToday} note={`${data.openErrors} still open`} tone="amber" />
            <Stat label="Factories" value={data.factories} note={`${data.activeFactories} active`} tone="navy" />
            <Stat label="Open errors" value={data.openErrors} note="Need a look" tone="amber" />
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Failed sign-ins</h2>
            {data.recentFailed.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">None</p>
            ) : (
              <CustomTable1
                data={data.recentFailed}
                columns={failedColumns}
                loading={false}
                pagination={false}
              />
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Open errors</h2>
              <Button size="sm" variant="outline" asChild>
                <Link to="/platform/errors">View all</Link>
              </Button>
            </div>
            {data.recentErrors.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">None</p>
            ) : (
              <CustomTable1
                data={data.recentErrors}
                columns={errorColumns}
                loading={false}
                pagination={false}
              />
            )}
          </section>
        </div>
      )}
    </PageLayout>
  )
}

function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: number
  note: string
  tone: 'navy' | 'teal' | 'amber' | 'rose' | 'sky'
}) {
  const tones = {
    navy: 'border-slate-200 bg-slate-50 text-slate-900',
    teal: 'border-teal-100 bg-teal-50 text-teal-950',
    amber: 'border-amber-100 bg-amber-50 text-amber-950',
    rose: 'border-rose-100 bg-rose-50 text-rose-950',
    sky: 'border-sky-100 bg-sky-50 text-sky-950',
  }
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${tones[tone]}`}>
      <p className="text-xs font-medium">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-[11px] opacity-80">{note}</p>
    </div>
  )
}
