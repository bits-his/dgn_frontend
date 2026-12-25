import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Lightbulb, Monitor, Server } from 'lucide-react'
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

function getSuggestedAction(row: ErrorDetail): { title: string; tip: string } {
  const msg = String(row.message || '').toLowerCase()
  const code = row.statusCode || 0
  if (code === 401 || msg.includes('unauthorized') || msg.includes('token')) {
    return {
      title: 'Session expired or invalid sign-in',
      tip: 'Ask the user to sign out and sign back in. If it keeps happening, check JWT_SECRET consistency across restarts.',
    }
  }
  if (code === 403 || msg.includes('forbidden') || msg.includes('access')) {
    return {
      title: 'Permission or factory rule blocked this action',
      tip: 'Check the factory’s Sidebar access / rules in Platform Admin and the user’s assigned role permissions.',
    }
  }
  if (code === 404 || msg.includes('not found')) {
    return {
      title: 'Missing route or deleted record',
      tip: 'Verify the backend server is up to date (pm2 restart) and that the requested record still exists in this factory.',
    }
  }
  if (msg.includes('network') || msg.includes('failed to fetch') || msg.includes('offline')) {
    return {
      title: 'Connection dropped between browser and server',
      tip: 'Usually temporary Wi-Fi/mobile data loss or a backend restart. Check pm2 status if multiple users see this.',
    }
  }
  if (code >= 500 || msg.includes('sequelize') || msg.includes('database') || msg.includes('column')) {
    return {
      title: 'Server or database error',
      tip: 'Expand Technical Details below and check pm2 logs on the VPS. If it mentions a missing column or table, restart the backend so schema sync runs.',
    }
  }
  if (row.source === 'ui') {
    return {
      title: 'Screen rendering error in the browser',
      tip: 'Review the user’s recent actions below to reproduce the exact page state, then expand Technical Details for the exact line.',
    }
  }
  return {
    title: 'Investigate & mark resolved once fixed',
    tip: 'Review where and who hit this error below, reproduce it if needed, and mark it resolved after verifying the fix.',
  }
}

export function PlatformErrorDetailPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const [showTech, setShowTech] = useState(false)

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
  const suggestion = row ? getSuggestedAction(row) : null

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
            variant={row.status === 'OPEN' ? 'default' : 'outline'}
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
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                row.status === 'OPEN' ? 'bg-rose-50 text-rose-800' : 'bg-teal-50 text-teal-800'
              }`}
            >
              {row.status === 'OPEN' ? <AlertCircle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
              {row.status === 'OPEN' ? 'Open issue' : 'Resolved'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              {row.source === 'ui' ? <Monitor className="size-3.5" /> : <Server className="size-3.5" />}
              {row.source === 'ui' ? 'Browser screen' : 'Backend server'}
            </span>
            {row.statusCode ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                HTTP {row.statusCode}
              </span>
            ) : null}
            <span className="text-xs text-slate-500">
              {row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'}
            </span>
          </div>

          {suggestion ? (
            <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div className="flex items-start gap-2.5">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <div>
                  <p className="text-xs font-semibold text-amber-950">{suggestion.title}</p>
                  <p className="mt-0.5 text-xs text-amber-900/90">{suggestion.tip}</p>
                </div>
              </div>
            </section>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Info label="Factory" value={row.factoryName || 'Platform / unknown'} />
            <Info label="Affected user" value={[row.actorName, row.actorEmail].filter(Boolean).join(' · ') || 'Not signed in'} />
            <Info label="API / Location" value={[row.method, row.path].filter(Boolean).join(' ') || row.pageUrl || 'Unknown'} />
            <Info label="Page URL" value={row.pageUrl || '—'} />
            <Info label="IP address" value={row.ipAddress || '—'} />
            <Info label="Browser / Device" value={row.userAgent ? row.userAgent.slice(0, 64) : '—'} />
          </div>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Steps right before the error</h2>
              {row.recentActions.length ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {row.recentActions.length} {row.recentActions.length === 1 ? 'step' : 'steps'}
                </span>
              ) : null}
            </div>
            {row.recentActions.length ? (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <ol className="divide-y divide-slate-100">
                  {row.recentActions.map((item, index) => {
                    const isLast = index === row.recentActions.length - 1
                    return (
                      <li
                        key={`${item.at || index}-${index}`}
                        className={`flex items-center gap-2.5 px-3 py-1.5 text-xs ${isLast ? 'bg-rose-50/50' : 'hover:bg-slate-50/80'}`}
                      >
                        <span
                          className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${
                            isLast ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className={`font-medium ${isLast ? 'text-rose-900' : 'text-slate-900'}`}>
                            {item.label || item.kind || 'Action'}
                          </span>
                          {item.kind ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">
                              {item.kind}
                            </span>
                          ) : null}
                          {item.path ? (
                            <span className="truncate font-mono text-[10px] text-slate-500">
                              {item.path}
                            </span>
                          ) : null}
                        </div>
                        {item.at ? (
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {new Date(item.at).toLocaleTimeString()}
                          </span>
                        ) : null}
                      </li>
                    )
                  })}
                </ol>
              </div>
            ) : (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                No recent actions were captured with this error.
              </p>
            )}
          </section>

          {row.stack ? (
            <section className="rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setShowTech((prev) => !prev)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <span>Technical details (stack trace)</span>
                {showTech ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
              </button>
              {showTech ? (
                <pre className="overflow-x-auto border-t border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-800 whitespace-pre-wrap">
                  {row.stack}
                </pre>
              ) : null}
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
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 truncate text-xs font-medium text-slate-900">{value}</p>
    </div>
  )
}
