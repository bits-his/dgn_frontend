import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FileText, Plus, Search, Wallet, X } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuthStore } from '@/stores/auth-store'
import { hasPermission } from '@/lib/auth'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import {
  LIVE_PAYMENT_QUERY,
  PAYMENT_STATUS_META,
  recordCategoryLabel,
  money,
  paymentAmount,
  type PaymentOptions,
  type PaymentRecord,
  type PaymentSummary,
} from '@/lib/paymentFlow'
import { PaymentRecordModal } from '@/components/payments/PaymentRecordModal'
import {
  AdminDecisionDialog,
  CreateRequisitionDialog,
} from '@/components/payments/PaymentActionDialogs'

type TabKey = 'mine' | 'action'

export function PaymentRequisitionsPage() {
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const canOpenVouchers =
    user?.roleCode === 'ADMIN' ||
    Boolean(user?.permissions?.includes('*')) ||
    hasPermission(user, 'pv.request') ||
    hasPermission(user, 'pv.raise') ||
    hasPermission(user, 'pv.pay')

  const opensOnAction = user?.roleCode === 'ADMIN' || user?.roleCode === 'FACTORY_MANAGER'
  const [tab, setTab] = useState<TabKey>('mine')
  const [tabReadyFor, setTabReadyFor] = useState<number | null>(null)

  useEffect(() => {
    if (!user?.id || tabReadyFor === user.id) return
    setTab(opensOnAction ? 'action' : 'mine')
    setTabReadyFor(user.id)
  }, [user?.id, opensOnAction, tabReadyFor])
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [detailRow, setDetailRow] = useState<PaymentRecord | null>(null)
  const [adminRow, setAdminRow] = useState<PaymentRecord | null>(null)
  const [banner, setBanner] = useState('')

  const optionsQuery = useQuery({
    queryKey: ['pv-options', user?.id],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/options')
      return data.data as PaymentOptions
    },
    ...LIVE_PAYMENT_QUERY,
  })

  const listQuery = useQuery({
    queryKey: ['payment-requisitions', user?.id, tab, search],
    queryFn: async () => {
      const params: Record<string, string> = {
        stage: 'requisition',
        scope: tab === 'action' ? 'action' : 'mine',
      }
      if (search.trim()) params.search = search.trim()
      const { data } = await api.get('/payment-vouchers', { params })
      return data as { data: PaymentRecord[]; summary: PaymentSummary }
    },
    enabled: Boolean(user?.id),
    refetchInterval: 15_000,
    ...LIVE_PAYMENT_QUERY,
  })

  const summaryQuery = useQuery({
    queryKey: ['pv-summary', user?.id],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/summary')
      return data.data as PaymentSummary
    },
    enabled: Boolean(user?.id),
    refetchInterval: 15_000,
    ...LIVE_PAYMENT_QUERY,
  })

  const movedQuery = useQuery({
    queryKey: ['payment-requisitions-moved', user?.id],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers', {
        params: { scope: 'mine', stage: 'voucher' },
      })
      return (data.data || []) as PaymentRecord[]
    },
    enabled: Boolean(user?.id) && tab === 'mine',
    ...LIVE_PAYMENT_QUERY,
  })

  const rows = listQuery.data?.data || []
  const moved = movedQuery.data || []
  const summary = listQuery.data?.summary
  const opts = optionsQuery.data
  const actionCount = summaryQuery.data?.requisitionActionCount ?? summary?.requisitionActionCount ?? 0

  const stats = useMemo(() => {
    let pending = 0
    let rejected = 0
    for (const row of rows) {
      if (row.status === 'PENDING_ADMIN') pending += 1
      if (row.status === 'REJECTED') rejected += 1
    }
    return { total: rows.length, pending, rejected }
  }, [rows])

  const refreshAll = async (msg?: string) => {
    if (msg) setBanner(msg)
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['payment-requisitions'] }),
      qc.invalidateQueries({ queryKey: ['payment-requisitions-moved'] }),
      qc.invalidateQueries({ queryKey: ['payment-vouchers'] }),
      qc.invalidateQueries({ queryKey: ['pv-summary'] }),
    ])
  }

  return (
    <PageLayout
      title="Payment requisitions"
      description="See your own requests and the ones waiting on you. Managers approve here, then the request moves to payment vouchers"
      actions={
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs font-semibold" asChild>
            <Link to="/wallet">
              <Wallet className="size-3.5" />
              My wallet
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 text-xs font-semibold"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-3.5" />
            New requisition
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {banner ? (
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
              <span>{banner}</span>
            </div>
            <button type="button" className="cursor-pointer pl-2 text-emerald-700" onClick={() => setBanner('')}>
              ×
            </button>
          </div>
        ) : null}

        <div className="grid grid-cols-3 divide-x divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white">
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Open requests</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-zinc-900">{stats.total}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Pending manager</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-amber-700">{stats.pending}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Rejected</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-rose-700">{stats.rejected}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'mine', label: 'My requests' },
                { id: 'action', label: 'Needs my action', badge: actionCount },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  tab === item.id
                    ? 'bg-zinc-900 text-white'
                    : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                )}
              >
                {item.label}
                {'badge' in item && item.badge > 0 ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                      tab === item.id ? 'bg-amber-400 text-amber-950' : 'bg-red-500 text-white',
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          <div className="relative w-48 sm:w-60">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search requisition #, purpose…"
              className="h-8 bg-white pl-8 pr-7 text-xs"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        </div>

        <RecordList
          loading={listQuery.isLoading || listQuery.isFetching}
          rows={rows}
          emptyTitle={tab === 'action' ? 'Nothing needs your action' : 'No open requisitions'}
          emptyHint={
            tab === 'action'
              ? 'Manager approvals waiting on you show up here.'
              : 'Create a requisition to request funds. After manager approval it moves to payment vouchers.'
          }
          categories={opts?.categories}
          onView={setDetailRow}
          onReview={setAdminRow}
        />

        {tab === 'mine' && moved.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Moved to payment vouchers
              </p>
              {canOpenVouchers ? (
                <Link to="/payment-vouchers" className="text-[11px] font-semibold text-zinc-600 hover:underline">
                  Open payment vouchers
                </Link>
              ) : null}
            </div>
            <RecordList
              loading={movedQuery.isLoading}
              rows={moved}
              emptyTitle=""
              emptyHint=""
              categories={opts?.categories}
              onView={setDetailRow}
            />
          </div>
        ) : null}
      </div>

      <CreateRequisitionDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        options={opts}
        currentUserId={user?.id}
        onDone={async (msg) => {
          setCreateOpen(false)
          await refreshAll(msg)
        }}
      />
      <AdminDecisionDialog
        row={adminRow}
        options={opts}
        onClose={() => setAdminRow(null)}
        onDone={async (msg) => {
          setAdminRow(null)
          setDetailRow(null)
          await refreshAll(msg)
        }}
      />
      <PaymentRecordModal
        row={detailRow}
        categories={opts?.categories}
        onClose={() => setDetailRow(null)}
        onReview={(row) => {
          setDetailRow(null)
          setAdminRow(row)
        }}
      />
    </PageLayout>
  )
}

function RecordList({
  loading,
  rows,
  emptyTitle,
  emptyHint,
  categories,
  onView,
  onReview,
}: {
  loading: boolean
  rows: PaymentRecord[]
  emptyTitle: string
  emptyHint: string
  categories?: Array<{ code: string; label: string }>
  onView: (row: PaymentRecord) => void
  onReview?: (row: PaymentRecord) => void
}) {
  if (loading && rows.length === 0) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500">
        Loading latest requisitions…
      </div>
    )
  }
  if (rows.length === 0) {
    return (
      <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-white p-8 text-center">
        <FileText className="mx-auto size-7 text-zinc-300" />
        <p className="text-xs font-semibold text-zinc-700">{emptyTitle}</p>
        <p className="text-[11px] text-zinc-500">{emptyHint}</p>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-2 md:hidden">
        {rows.map((row) => {
          const st = PAYMENT_STATUS_META[row.status] || {
            label: row.status,
            cls: 'border-zinc-200 bg-zinc-100 text-zinc-700',
          }
          return (
            <div key={row.id} className="rounded-xl border border-zinc-200 bg-white p-3 shadow-xs">
              <button type="button" onClick={() => onView(row)} className="w-full cursor-pointer text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-zinc-900">
                    {row.pvNumber || row.requestNumber}
                  </span>
                  <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold', st.cls)}>
                    {row.pvNumber ? 'Payment voucher' : st.label}
                  </span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                    {recordCategoryLabel(row, categories)}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-zinc-900">{row.title}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {row.requesterName || 'Staff'} · {formatDateTime(row.createdAt)}
                </p>
              </button>
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-sm font-black tabular-nums text-zinc-900">{money(paymentAmount(row))}</p>
                <RequisitionActions row={row} onView={onView} onReview={onReview} />
              </div>
            </div>
          )
        })}
      </div>

      <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2">Request</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Purpose</th>
                <th className="px-3 py-2">Requested by</th>
                <th className="hidden px-3 py-2 lg:table-cell">Category</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="hidden px-3 py-2 xl:table-cell">Date</th>
                <th className="sticky right-0 bg-zinc-50 px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((row) => {
                const st = PAYMENT_STATUS_META[row.status] || {
                  label: row.status,
                  cls: 'border-zinc-200 bg-zinc-100 text-zinc-700',
                }
                return (
                  <tr key={row.id} className="hover:bg-zinc-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <button type="button" onClick={() => onView(row)} className="cursor-pointer text-left">
                        <span className="block font-mono text-xs font-bold text-zinc-900">
                          {row.pvNumber || row.requestNumber}
                        </span>
                        {row.pvNumber ? (
                          <span className="font-mono text-[10px] text-zinc-400">{row.requestNumber}</span>
                        ) : null}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold', st.cls)}>
                        {row.pvNumber ? 'Payment voucher' : st.label}
                      </span>
                    </td>
                    <td className="max-w-[16rem] px-3 py-2.5">
                      <p className="truncate font-semibold text-zinc-900">{row.title}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-zinc-700">{row.requesterName || 'Staff'}</td>
                    <td className="hidden max-w-[12rem] px-3 py-2.5 text-zinc-600 lg:table-cell">
                      <p className="truncate">{recordCategoryLabel(row, categories)}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-black tabular-nums text-zinc-900">
                      {money(paymentAmount(row))}
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2.5 text-zinc-500 xl:table-cell">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="sticky right-0 bg-white px-3 py-2.5">
                      <RequisitionActions row={row} onView={onView} onReview={onReview} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function RequisitionActions({
  row,
  onView,
  onReview,
}: {
  row: PaymentRecord
  onView: (row: PaymentRecord) => void
  onReview?: (row: PaymentRecord) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {row.actions?.canAdminApprove && onReview ? (
        <Button
          type="button"
          size="sm"
          className="h-7 bg-amber-600 px-2.5 text-[11px] font-semibold text-white hover:bg-amber-700"
          onClick={() => onReview(row)}
        >
          Review
        </Button>
      ) : null}
      <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => onView(row)}>
        View
      </Button>
    </div>
  )
}
