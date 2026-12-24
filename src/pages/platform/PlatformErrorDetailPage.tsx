import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'

type ErrorDetail = {
  id: number
  source: string
  status: string
  message: string
  stack: string | null
  path: string | null
  pageUrl: string | null
  method: string | null
  statusCode: number | null
  factoryName: string | null
  actorName: string | null
  actorEmail: string | null
  userAgent: string | null
  ipAddress: string | null
  recentActions: { at?: string; kind?: string; label?: string; path?: string }[]
  createdAt: string
}

export function PlatformErrorDetailPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const [note, setNote] = useState('')

  const errorQuery = useQuery({
    queryKey: ['platform-error', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/errors/${id}`)
      return data.data as ErrorDetail
    },
  })

  const resolve = useMutation({
    mutationFn: async (status: string) => {
      await api.patch(`/platform/errors/${id}`, { status })
    },
    onSuccess: async () => {
      setNote('')
      await qc.invalidateQueries({ queryKey: ['platform-error', id] })
      await qc.invalidateQueries({ queryKey: ['platform-errors'] })
    },
    onError: () => setNote('Could not update this error.'),
  })

  const row = errorQuery.data

  return (
    <PageLayout
      back
      backTo="/platform/errors"
      backLabel="Errors"
      title={row?.message || 'Error'}
      actions={
        row ? (
          <Button
            size="sm"
            variant="outline"
            disabled={resolve.isPending}
            onClick={() => resolve.mutate(row.status === 'OPEN' ? 'RESOLVED' : 'OPEN')}
          >
            {row.status === 'OPEN' ? 'Mark resolved' : 'Reopen'}
          </Button>
        ) : null
      }
    >
      {errorQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : errorQuery.isError || !row ? (
        <p className="py-6 text-sm text-red-600">Could not load this error.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <Info label="Where" value={row.path || row.pageUrl || 'Unknown'} />
            <Info label="Page" value={row.pageUrl || '—'} />
            <Info label="Who" value={[row.actorName, row.actorEmail].filter(Boolean).join(' · ') || 'Unknown'} />
            <Info label="Factory" value={row.factoryName || '—'} />
            <Info label="From" value={row.source === 'ui' ? 'Screen' : 'Server'} />
            <Info label="When" value={row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'} />
            <Info label="Request" value={[row.method, row.statusCode].filter(Boolean).join(' · ') || '—'} />
            <Info label="Status" value={row.status === 'OPEN' ? 'Open' : 'Resolved'} />
          </div>

          <section>
            <h2 className="text-sm font-semibold">What they did</h2>
            {row.recentActions.length ? (
              <ol className="mt-2 space-y-2">
                {row.recentActions.map((item, index) => (
                  <li key={`${item.at || index}-${index}`} className="rounded-lg border border-slate-200 px-3 py-2">
                    <p className="text-sm">{item.label || item.kind || 'Action'}</p>
                    <p className="text-xs text-zinc-500">
                      {item.path || '—'}
                      {item.at ? ` · ${new Date(item.at).toLocaleString()}` : ''}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-zinc-500">No recent actions were saved with this error.</p>
            )}
          </section>

          {row.stack ? (
            <section>
              <h2 className="text-sm font-semibold">Details</h2>
              <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 whitespace-pre-wrap">
                {row.stack}
              </pre>
            </section>
          ) : null}
          {note ? <p className="text-sm text-red-600">{note}</p> : null}
        </div>
      )}
    </PageLayout>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 break-words text-sm font-medium">{value}</p>
    </div>
  )
}
