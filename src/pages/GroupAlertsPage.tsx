import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDateTime } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type AlertItem = {
  id: number
  organizationId: number
  factoryName: string
  severity: string
  status: string
  category: string | null
  title: string
  message: string
  entityLabel: string | null
  lastSeenAt: string
}

type AlertsData = {
  factories: Array<{ id: number; name: string; factoryType: string }>
  totals: { total: number; critical: number; warning: number; info: number }
  items: AlertItem[]
}

function sevBadge(sev: string) {
  if (sev === 'CRITICAL') return 'bg-red-50 text-red-700 border-red-200'
  if (sev === 'WARNING') return 'bg-amber-50 text-amber-800 border-amber-200'
  return 'bg-sky-50 text-sky-700 border-sky-200'
}

export function GroupAlertsPage() {
  const qc = useQueryClient()
  const [orgId, setOrgId] = useState('all')
  const [severity, setSeverity] = useState('ALL')

  const q = useQuery({
    queryKey: ['group-alerts', orgId, severity],
    queryFn: async () => {
      const { data } = await api.get('/group/alerts', {
        params: {
          organizationId: orgId === 'all' ? undefined : orgId,
          severity: severity === 'ALL' ? undefined : severity,
          status: 'OPEN',
        },
      })
      return data.data as AlertsData
    },
  })

  const ack = useMutation({
    mutationFn: async ({ orgId: oId, id }: { orgId: number; id: number }) => {
      await api.post(`/group/alerts/${oId}/${id}/acknowledge`, {})
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['group-alerts'] })
      await qc.invalidateQueries({ queryKey: ['group-overview'] })
    },
  })

  const d = q.data
  const factories = d?.factories || []
  const items = d?.items || []
  const showFactoryCol = orgId === 'all'

  return (
    <PageLayout
      title="Group alerts"
      description="Open critical and warning alerts across all sub-factories."
    >
      <div className="space-y-3">
        {/* Factory selector buttons */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setOrgId('all')}
            className={cn('rounded-lg border px-3 py-1.5 text-xs font-semibold transition', orgId === 'all' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
          >
            All factories
          </button>
          {factories.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setOrgId(String(f.id))}
              className={cn('rounded-lg border px-3 py-1.5 text-xs font-semibold transition', orgId === String(f.id) ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
            >
              {f.name}
            </button>
          ))}
        </div>

        {/* Compact severity counts */}
        {d && (
          <div className="grid grid-cols-4 gap-1.5">
            {([
              ['ALL', 'Open', d.totals.total, 'text-slate-900'],
              ['CRITICAL', 'Critical', d.totals.critical, 'text-red-700'],
              ['WARNING', 'Warning', d.totals.warning, 'text-amber-700'],
              ['INFO', 'Info', d.totals.info, 'text-sky-700'],
            ] as const).map(([key, label, val, tone]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSeverity(key)}
                className={cn(
                  'rounded-lg border px-2.5 py-1.5 text-left transition',
                  severity === key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white hover:bg-slate-50',
                )}
              >
                <p className={cn('text-[10px] font-semibold uppercase tracking-wide', severity === key ? 'text-slate-300' : 'text-slate-500')}>{label}</p>
                <p className={cn('text-sm font-bold tabular-nums', severity === key ? 'text-white' : tone)}>{val}</p>
              </button>
            ))}
          </div>
        )}

        {q.isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => <div key={n} className="h-14 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />)}
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
            No open alerts right now.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {items.map((a) => (
              <div key={`${a.organizationId}-${a.id}`} className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-semibold', sevBadge(a.severity))}>
                      {a.severity}
                    </span>
                    <span className="font-semibold text-slate-900">{a.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">{a.message}</p>
                  <p className="text-[10px] text-slate-400">
                    {showFactoryCol ? `${a.factoryName} · ` : ''}
                    {a.category ? `${a.category} · ` : ''}
                    {formatDateTime(a.lastSeenAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 px-2 text-[11px] shrink-0"
                  disabled={ack.isPending}
                  onClick={() => ack.mutate({ orgId: a.organizationId, id: a.id })}
                >
                  <Check className="size-3" />
                  Acknowledge
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageLayout>
  )
}
