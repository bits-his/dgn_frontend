import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Database, LogIn, RefreshCw, ChevronDown, ChevronRight, X } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EnterFactoryDialog, type EnterFactoryTarget } from './EnterFactoryDialog'

type DbAuditSummary = {
  version: string
  baseTables: number
  foreignKeys: number
  collations: Array<{ engine: string; collation: string; count: number }>
  duplicateIndexes: Array<{ tableName: string; idxA: string; idxB: string; cols: string }>
  tablesWithNullOrg: Array<{ table: string; nullRows: number }>
  customerAdvanceDrift: Array<{ id: number; organizationId: number; name: string; cached: number; ledger: number }>
  saleBalanceDrift: Array<{ id: number; organizationId: number; saleNumber: string; balanceDue: number; calc: number }>
  negativeInventoryCount: number
}

type FactoryMismatch = {
  area: string
  id: number
  name?: string
  snapshot: number
  ledger: number
}

type FactoryHealthRow = {
  id: number
  name: string
  slug: string
  factoryType: string
  isActive: boolean
  parentId: number | null
  mismatchCount: number
  mismatches: FactoryMismatch[]
  checked: {
    customers: number
    inventory: number
    wallets: number
    employees: number
  } | null
  auditError: string | null
}

type DbHealthResponse = {
  audit: DbAuditSummary
  factories: FactoryHealthRow[]
}

export function PlatformDbHealthPage() {
  const qc = useQueryClient()
  const [expandedOrgId, setExpandedOrgId] = useState<number | null>(null)
  const [reconcilingId, setReconcilingId] = useState<number | null>(null)
  const [reconcileTarget, setReconcileTarget] = useState<FactoryHealthRow | null>(null)
  const [enterTarget, setEnterTarget] = useState<EnterFactoryTarget>(null)
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 6000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const healthQuery = useQuery({
    queryKey: ['platform-db-health'],
    queryFn: async () => {
      const { data } = await api.get('/platform/db-health')
      return data.data as DbHealthResponse
    },
  })

  const reconcileMutation = useMutation({
    mutationFn: async (orgId: number) => {
      setReconcilingId(orgId)
      const { data } = await api.post(`/platform/organizations/${orgId}/reconcile`)
      return data.data as {
        organizationId: number
        name: string
        rebuilt?: { inventoryAdjusted?: number }
        audit: { mismatchCount: number }
      }
    },
    onSuccess: async (res) => {
      setReconcilingId(null)
      setReconcileTarget(null)
      const count = res?.audit?.mismatchCount ?? 0
      const invAdj = res?.rebuilt?.inventoryAdjusted ?? 0
      const msg =
        count === 0
          ? `${res.name}: Reconciled cleanly — 0 mismatches remaining${invAdj > 0 ? ` (${invAdj} inventory ledger line${invAdj === 1 ? '' : 's'} aligned)` : ''}.`
          : `${res.name}: Reconciled snapshots (${count} mismatch${count === 1 ? '' : 'es'} still listed below).`
      setBanner({ tone: 'ok', text: msg })
      setToast({ tone: 'ok', text: msg })
      if (count === 0 && expandedOrgId === res.organizationId) {
        setExpandedOrgId(null)
      }
      await qc.invalidateQueries({ queryKey: ['platform-db-health'] })
    },
    onError: (err: unknown) => {
      setReconcilingId(null)
      setReconcileTarget(null)
      const msg =
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
        'Could not reconcile factory balances.'
      setBanner({ tone: 'err', text: msg })
      setToast({ tone: 'err', text: msg })
    },
  })

  const data = healthQuery.data
  const audit = data?.audit
  const factories = data?.factories || []
  const totalDrift =
    (audit?.customerAdvanceDrift?.length || 0) + (audit?.saleBalanceDrift?.length || 0)
  const totalFactoryMismatches = factories.reduce((s, f) => s + (f.mismatchCount || 0), 0)

  return (
    <PageLayout
      title="DB Health & Reconciliation"
      description="Live schema integrity, ledger drift checks, and per-factory snapshot reconciliation."
      actions={
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          disabled={healthQuery.isFetching}
          onClick={() => {
            setBanner(null)
            healthQuery.refetch()
          }}
        >
          <RefreshCw className={`size-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`} />
          {healthQuery.isFetching ? 'Scanning…' : 'Run audit'}
        </Button>
      }
    >
      <div className="space-y-4">
        {banner ? (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              banner.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {banner.text}
          </div>
        ) : null}

        {healthQuery.isLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-zinc-500">
            Running read-only database audit across all factories…
          </div>
        ) : healthQuery.isError || !audit ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            Could not load database health diagnostics.
          </div>
        ) : (
          <>
            {/* Summary KPI Grid */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">Engine</p>
                <p className="mt-1 truncate text-sm font-semibold text-zinc-900" title={audit.version}>
                  {audit.version.split('-')[0]}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {audit.baseTables} tables · {audit.foreignKeys} FKs
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">Collations</p>
                <p className="mt-1 text-sm font-semibold text-zinc-900">
                  {audit.collations.length === 1 ? audit.collations[0].collation : `${audit.collations.length} mixed`}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {audit.collations.map((c) => `${c.count} ${c.collation}`).join(', ')}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">Duplicate indexes</p>
                <p
                  className={`mt-1 text-lg font-bold tabular-nums ${
                    audit.duplicateIndexes.length > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {audit.duplicateIndexes.length}
                </p>
                <p className="text-xs text-zinc-500">Redundant index pairs</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">Ledger drift</p>
                <p
                  className={`mt-1 text-lg font-bold tabular-nums ${
                    totalDrift > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {totalDrift}
                </p>
                <p className="text-xs text-zinc-500">
                  {audit.customerAdvanceDrift.length} adv · {audit.saleBalanceDrift.length} sales
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">Snapshot mismatches</p>
                <p
                  className={`mt-1 text-lg font-bold tabular-nums ${
                    totalFactoryMismatches > 0 || audit.negativeInventoryCount > 0
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {totalFactoryMismatches}
                </p>
                <p className="text-xs text-zinc-500">
                  Negative stock: {audit.negativeInventoryCount}
                </p>
              </div>
            </div>

            {/* Global Drift / Duplicate Index Notices */}
            {(audit.duplicateIndexes.length > 0 ||
              audit.customerAdvanceDrift.length > 0 ||
              audit.saleBalanceDrift.length > 0) && (
              <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
                  <AlertTriangle className="size-4 text-amber-700" />
                  <span>Schema &amp; Ledger Findings</span>
                </div>

                {audit.customerAdvanceDrift.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-white p-3">
                    <p className="mb-2 text-xs font-semibold text-zinc-800">
                      Customer Advance Drift ({audit.customerAdvanceDrift.length})
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-zinc-500">
                          <tr>
                            <th className="py-1 pr-3">Org</th>
                            <th className="py-1 pr-3">Customer</th>
                            <th className="py-1 pr-3 text-right">Cached</th>
                            <th className="py-1 text-right">Ledger</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {audit.customerAdvanceDrift.map((r) => (
                            <tr key={r.id}>
                              <td className="py-1 pr-3 tabular-nums">#{r.organizationId}</td>
                              <td className="py-1 pr-3 font-medium">{r.name}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{r.cached.toLocaleString()}</td>
                              <td className="py-1 text-right tabular-nums">{r.ledger.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {audit.saleBalanceDrift.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-white p-3">
                    <p className="mb-2 text-xs font-semibold text-zinc-800">
                      Sale Balance Drift ({audit.saleBalanceDrift.length})
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-zinc-500">
                          <tr>
                            <th className="py-1 pr-3">Org</th>
                            <th className="py-1 pr-3">Sale</th>
                            <th className="py-1 pr-3 text-right">Stored Due</th>
                            <th className="py-1 text-right">Calculated</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {audit.saleBalanceDrift.map((r) => (
                            <tr key={r.id}>
                              <td className="py-1 pr-3 tabular-nums">#{r.organizationId}</td>
                              <td className="py-1 pr-3 font-medium">{r.saleNumber}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{r.balanceDue.toLocaleString()}</td>
                              <td className="py-1 text-right tabular-nums">{r.calc.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {audit.duplicateIndexes.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                    <p className="mb-1.5 font-semibold text-zinc-800">
                      Duplicate Indexes ({audit.duplicateIndexes.length})
                    </p>
                    <ul className="space-y-1 text-zinc-600">
                      {audit.duplicateIndexes.map((d, idx) => (
                        <li key={`${d.tableName}-${idx}`}>
                          <span className="font-medium text-zinc-900">{d.tableName}</span>: {d.idxA} / {d.idxB} ({d.cols})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* Per-Factory Balance Truth Table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Database className="size-4 text-zinc-600" />
                  <h2 className="text-sm font-semibold text-zinc-900">Factory Balance Truth</h2>
                </div>
                <span className="text-xs text-zinc-500">{factories.length} factories checked</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th className="px-4 py-2.5">Factory</th>
                      <th className="px-4 py-2.5">Scope checked</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {factories.map((f) => {
                      const isExpanded = expandedOrgId === f.id
                      const hasMismatches = f.mismatchCount > 0
                      return (
                        <Fragment key={f.id}>
                          <tr className="hover:bg-slate-50/60">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {hasMismatches ? (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedOrgId(isExpanded ? null : f.id)}
                                    className="rounded p-0.5 text-zinc-500 hover:bg-slate-200/70"
                                    aria-label="Toggle mismatch details"
                                  >
                                    {isExpanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                                  </button>
                                ) : (
                                  <span className="w-4" />
                                )}
                                <div>
                                  <Link
                                    to={`/platform/factories/${f.id}`}
                                    className="font-semibold text-zinc-900 hover:underline"
                                  >
                                    {f.name}
                                  </Link>
                                  <p className="text-[11px] text-zinc-500">
                                    #{f.id} · {f.slug} · {f.factoryType}
                                    {!f.isActive ? ' · Suspended' : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-zinc-600 tabular-nums">
                              {f.checked
                                ? `${f.checked.customers} cust · ${f.checked.inventory} inv · ${f.checked.wallets} wal · ${f.checked.employees} emp`
                                : f.auditError || '—'}
                            </td>
                            <td className="px-4 py-3">
                              {f.auditError ? (
                                <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                  Error
                                </span>
                              ) : hasMismatches ? (
                                <button
                                  type="button"
                                  onClick={() => setExpandedOrgId(isExpanded ? null : f.id)}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                >
                                  <AlertTriangle className="size-3" />
                                  {f.mismatchCount} mismatch{f.mismatchCount === 1 ? '' : 'es'}
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                  <CheckCircle2 className="size-3" />
                                  Clean
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 gap-1 px-2.5 text-xs"
                                  disabled={reconcilingId === f.id}
                                  onClick={() => setReconcileTarget(f)}
                                >
                                  <RefreshCw className={`size-3 ${reconcilingId === f.id ? 'animate-spin' : ''}`} />
                                  {reconcilingId === f.id ? 'Reconciling…' : 'Reconcile'}
                                </Button>
                                {f.isActive ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 gap-1 px-2.5 text-xs"
                                    onClick={() => setEnterTarget({ id: f.id, name: f.name, slug: f.slug })}
                                  >
                                    <LogIn className="size-3" />
                                    Enter
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && hasMismatches ? (
                            <tr key={`${f.id}-details`} className="bg-amber-50/40">
                              <td colSpan={4} className="px-10 py-2.5">
                                <div className="overflow-x-auto rounded-lg border border-amber-200/80 bg-white">
                                  <table className="w-full text-left text-[11px]">
                                    <thead className="border-b border-slate-100 bg-slate-50 text-zinc-500">
                                      <tr>
                                        <th className="px-3 py-1.5">Area</th>
                                        <th className="px-3 py-1.5">Record</th>
                                        <th className="px-3 py-1.5 text-right">Snapshot</th>
                                        <th className="px-3 py-1.5 text-right">Ledger</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {f.mismatches.map((m, idx) => (
                                        <tr key={`${m.area}-${m.id}-${idx}`}>
                                          <td className="px-3 py-1.5 font-medium">{m.area}</td>
                                          <td className="px-3 py-1.5">
                                            #{m.id}
                                            {m.name ? ` · ${m.name}` : ''}
                                          </td>
                                          <td className="px-3 py-1.5 text-right tabular-nums">{m.snapshot}</td>
                                          <td className="px-3 py-1.5 text-right tabular-nums">{m.ledger}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
      <EnterFactoryDialog factory={enterTarget} onClose={() => setEnterTarget(null)} />

      <Dialog open={Boolean(reconcileTarget)} onOpenChange={(next) => !next && !reconcileMutation.isPending && setReconcileTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reconcile factory balances?</DialogTitle>
            <DialogDescription>
              {reconcileTarget
                ? `Reconcile ${reconcileTarget.name} (${reconcileTarget.mismatchCount} mismatch${reconcileTarget.mismatchCount === 1 ? '' : 'es'} detected).`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs text-zinc-600">
            <p>
              This will rebuild customer, wallet, and employee balances from their ledgers, sync snapshots, and post ledger reconciliation entries so inventory movement totals match on-hand stock.
            </p>
            {reconcileTarget && reconcileTarget.mismatches.length > 0 ? (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50/50 p-2 text-[11px] space-y-1">
                {reconcileTarget.mismatches.slice(0, 8).map((m, idx) => (
                  <div key={`${m.area}-${m.id}-${idx}`} className="flex justify-between gap-2">
                    <span className="font-medium text-amber-900">
                      {m.area} #{m.id}{m.name ? ` · ${m.name}` : ''}
                    </span>
                    <span className="tabular-nums text-amber-800">
                      {m.snapshot} → {m.ledger}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reconcileMutation.isPending}
              onClick={() => setReconcileTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={reconcileMutation.isPending || !reconcileTarget}
              onClick={() => reconcileTarget && reconcileMutation.mutate(reconcileTarget.id)}
              className="gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${reconcileMutation.isPending ? 'animate-spin' : ''}`} />
              {reconcileMutation.isPending ? 'Reconciling…' : 'Confirm reconcile'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {toast ? (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
            toast.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {toast.tone === 'ok' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-60 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}
    </PageLayout>
  )
}
