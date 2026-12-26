import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Copy, Download, Lightbulb, Monitor, Server } from 'lucide-react'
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
  if (msg.includes('findall') || msg.includes('findone') || msg.includes('findbypk') || (msg.includes('cannot read properties of undefined') && row.source === 'backend')) {
    return {
      title: 'Missing backend model or undefined object',
      tip: `Check the controller behind ${row.method ? `${row.method} ` : ''}${row.path || 'this endpoint'} — usually a model is not registered in backend/src/models/index.js or a field is undefined.`,
    }
  }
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
      tip: 'Check the stack trace above and run pm2 logs factory-manager on the VPS. If it mentions a missing column or table, restart the backend so schema sync runs.',
    }
  }
  if (row.source === 'ui') {
    return {
      title: 'Screen rendering error in the browser',
      tip: 'Review the last 5 steps below to reproduce the exact page state, and check the stack trace above for the exact line.',
    }
  }
  return {
    title: 'Investigate & mark resolved once fixed',
    tip: 'Review the request details below, reproduce if needed, and mark it resolved after verifying the fix.',
  }
}

function formatIp(ip: string | null) {
  if (!ip) return ''
  if (ip === '::1' || ip === '127.0.0.1') return `localhost (${ip})`
  return ip
}

export function PlatformErrorDetailPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState('')
  const [showAllSteps, setShowAllSteps] = useState(false)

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

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
      setTimeout(() => setCopied(''), 2000)
    } catch {
      setNote('Could not copy to clipboard.')
    }
  }

  const diagnosticSummary = row
    ? [
        `Error #${row.id}: ${row.message}`,
        `Status: ${row.status} | Source: ${row.source}${row.statusCode ? ` | HTTP ${row.statusCode}` : ''}`,
        `Factory: ${row.factoryName || 'Platform / unknown'}`,
        `User: ${[row.actorName, row.actorEmail].filter(Boolean).join(' · ') || 'Not signed in'}`,
        `Endpoint: ${[row.method, row.path].filter(Boolean).join(' ') || '—'}`,
        `Page URL: ${row.pageUrl || '—'}`,
        `Time: ${row.createdAt ? new Date(row.createdAt).toISOString() : '—'}`,
        row.stack ? `\nStack trace:\n${row.stack}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : ''

  const exportDiagnostic = () => {
    if (!row) return
    const blob = new Blob([JSON.stringify(row, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `error-${row.id}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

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
        <div className="space-y-3">
          <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
          </div>
        </div>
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

          {row ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => copyText('id', String(row.id))}>
                <Copy className="mr-1.5 size-3.5" />
                {copied === 'id' ? 'Copied ID' : 'Copy error ID'}
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => copyText('summary', diagnosticSummary)}>
                <Copy className="mr-1.5 size-3.5" />
                {copied === 'summary' ? 'Copied summary' : 'Copy diagnostic summary'}
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={exportDiagnostic}>
                <Download className="mr-1.5 size-3.5" />
                Export JSON
              </Button>
            </div>
          ) : null}

          {row.stack ? (
            <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <span>Stack trace</span>
                <button
                  type="button"
                  onClick={() => copyText('stack', row.stack || '')}
                  className="text-slate-300 hover:text-white"
                >
                  {copied === 'stack' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="max-h-64 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap">
                {row.stack}
              </pre>
            </section>
          ) : null}

          {suggestion ? (
            <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="flex items-start gap-2.5">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <div>
                  <p className="text-xs font-semibold text-amber-950">{suggestion.title}</p>
                  <p className="mt-0.5 text-xs text-amber-900/90">{suggestion.tip}</p>
                </div>
              </div>
            </section>
          ) : null}

          {(() => {
            const isServer = row.source !== 'ui'
            const infoItems: Array<{ label: string; value: string; mono?: boolean }> = []
            if (isServer && (row.method || row.path)) {
              infoItems.push({
                label: 'API Endpoint',
                value: [row.method, row.path].filter(Boolean).join(' '),
                mono: true,
              })
            }
            if (!isServer && row.pageUrl) {
              infoItems.push({ label: 'Page URL', value: row.pageUrl, mono: true })
            }
            if (isServer && row.pageUrl) {
              infoItems.push({ label: 'Triggered from page', value: row.pageUrl, mono: true })
            }
            infoItems.push({ label: 'Factory', value: row.factoryName || 'Platform / unknown' })
            infoItems.push({
              label: 'Affected user',
              value: [row.actorName, row.actorEmail].filter(Boolean).join(' · ') || 'Not signed in',
            })
            if (row.ipAddress) {
              infoItems.push({ label: 'IP address', value: formatIp(row.ipAddress), mono: true })
            }
            if (row.userAgent) {
              infoItems.push({ label: 'Browser / Device', value: row.userAgent.slice(0, 72) })
            }
            return (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {infoItems.map((item) => (
                  <Info key={item.label} label={item.label} value={item.value} mono={item.mono} />
                ))}
              </div>
            )
          })()}

          {(row.source === 'ui' || row.recentActions.length > 0) && (
            <section className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Steps right before the error
              </h2>
              <div className="flex items-center gap-2">
                {row.recentActions.length > 5 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllSteps((v) => !v)}
                    className="text-[11px] font-semibold text-sky-700 hover:underline"
                  >
                    {showAllSteps
                      ? 'Show last 5 only'
                      : `Show ${row.recentActions.length - 5} earlier`}
                  </button>
                ) : null}
                {row.recentActions.length ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {row.recentActions.length} total
                  </span>
                ) : null}
              </div>
            </div>
            {row.recentActions.length ? (() => {
              const hiddenCount = Math.max(0, row.recentActions.length - 5)
              const visibleSteps = showAllSteps ? row.recentActions : row.recentActions.slice(-5)
              const offset = showAllSteps ? 0 : hiddenCount
              return (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <ol className="divide-y divide-slate-100">
                    {visibleSteps.map((item, i) => {
                      const realIndex = offset + i
                      const isLast = realIndex === row.recentActions.length - 1
                      return (
                        <li
                          key={`${item.at || realIndex}-${realIndex}`}
                          className={`flex items-center gap-2 px-2.5 py-1 text-[11px] ${isLast ? 'bg-rose-50/60' : 'hover:bg-slate-50/80'}`}
                        >
                          <span
                            className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${
                              isLast ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {realIndex + 1}
                          </span>
                          <div className="min-w-0 flex-1 flex items-center gap-1.5 truncate">
                            <span className={`truncate font-medium ${isLast ? 'text-rose-900' : 'text-slate-900'}`}>
                              {item.label || item.kind || 'Action'}
                            </span>
                            {item.kind ? (
                              <span className="shrink-0 rounded bg-slate-100 px-1 py-px text-[9px] font-medium uppercase text-slate-500">
                                {item.kind}
                              </span>
                            ) : null}
                            {item.path ? (
                              <span className="hidden truncate font-mono text-[10px] text-slate-400 sm:inline">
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
              )
            })() : (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                No recent actions were captured with this error.
              </p>
            )}
            </section>
          )}
          {note ? <p className="text-sm text-red-600">{note}</p> : null}
        </div>
      )}
    </PageLayout>
  )
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 truncate text-xs font-medium text-slate-900 ${mono ? 'font-mono text-[11px]' : ''}`}>
        {value}
      </p>
    </div>
  )
}
