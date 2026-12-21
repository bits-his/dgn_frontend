import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FileText, Search, Wallet, X } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuthStore } from '@/stores/auth-store'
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
  AdminPvDecisionDialog,
  MarkPaidDialog,
  RaisePvDialog,
} from '@/components/payments/PaymentActionDialogs'

type TabKey = 'action' | 'all'

export function PaymentVouchersPage() {
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<TabKey>('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [banner, setBanner] = useState('')
  const [detailRow, setDetailRow] = useState<PaymentRecord | null>(null)
  const [approveRow, setApproveRow] = useState<PaymentRecord | null>(null)
  const [raiseRow, setRaiseRow] = useState<PaymentRecord | null>(null)
  const [payRow, setPayRow] = useState<PaymentRecord | null>(null)

  const optionsQuery = useQuery({
    queryKey: ['pv-options', user?.id],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/options')
      return data.data as PaymentOptions
    },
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

  const listQuery = useQuery({
    queryKey: ['payment-vouchers', user?.id, tab, statusFilter, search],
    queryFn: async () => {
      const params: Record<string, string> = {
        stage: 'voucher',
        scope: tab === 'action' ? 'action' : 'all',
      }
      if (statusFilter !== 'all') params.status = statusFilter
      if (search.trim()) params.search = search.trim()
      const { data } = await api.get('/payment-vouchers', { params })
      return data as { data: PaymentRecord[]; summary: PaymentSummary }
    },
    enabled: Boolean(user?.id),
    refetchInterval: 15_000,
    ...LIVE_PAYMENT_QUERY,
  })

  const rows = listQuery.data?.data || []
  const summary = listQuery.data?.summary || {
    myActionCount: 0,
    voucherActionCount: 0,
    pendingAdmin: 0,
    pendingPv: 0,
    pendingManager: 0,
    readyToPay: 0,
    paidCount: 0,
    paidTotal: 0,
  }
  const opts = optionsQuery.data
  const actionCount = summaryQuery.data?.voucherActionCount ?? summary.voucherActionCount ?? 0

  const refreshAll = async (msg?: string) => {
    if (msg) setBanner(msg)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['payment-vouchers'] }),
      queryClient.invalidateQueries({ queryKey: ['payment-requisitions'] }),
      queryClient.invalidateQueries({ queryKey: ['payment-requisitions-moved'] }),
      queryClient.invalidateQueries({ queryKey: ['pv-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['processing-wallets'] }),
      queryClient.invalidateQueries({ queryKey: ['alerts-summary'] }),
    ])
  }

  return (
    <PageLayout
      title="Payment vouchers"
      description="Accounts raises the PV, admin approves it, then accounts marks it paid and the money moves to the wallet"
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

        <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-zinc-200 bg-white sm:grid-cols-5 sm:divide-x sm:divide-zinc-200">
          <button
            type="button"
            onClick={() => setTab('action')}
            className={cn('px-3 py-2 text-left hover:bg-zinc-50', actionCount > 0 && 'bg-amber-50/50')}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Needs my action</p>
            <p className={cn('mt-0.5 text-base font-black tabular-nums', actionCount > 0 ? 'text-amber-700' : 'text-zinc-900')}>
              {actionCount}
            </p>
          </button>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Awaiting PV</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-sky-700">{summary.pendingPv}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Pending admin</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-indigo-700">{summary.pendingManager}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Ready to pay</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-violet-700">{summary.readyToPay}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Paid ({summary.paidCount})</p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700">{money(summary.paidTotal)}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'action', label: 'Needs my action', badge: actionCount },
                { id: 'all', label: 'All vouchers' },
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
          <div className="flex flex-wrap items-center gap-1.5">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 w-[11rem] bg-white text-xs">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="PENDING_PV">Awaiting PV</SelectItem>
                <SelectItem value="PENDING_MANAGER">Pending admin</SelectItem>
                <SelectItem value="APPROVED_FOR_PAYMENT">Ready to pay</SelectItem>
                <SelectItem value="PAID">Paid</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative w-48 sm:w-56">
              <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PV #, title, staff…"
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
        </div>

        <VoucherList
          loading={listQuery.isLoading && rows.length === 0}
          rows={rows}
          emptyHint={
            tab === 'action'
              ? 'PV raising, voucher approvals, and payments waiting on you show up here.'
              : 'Approved requisitions come here so accounts can raise the payment voucher.'
          }
          categories={opts?.categories}
          onView={setDetailRow}
          onRaise={setRaiseRow}
          onApprove={setApproveRow}
          onPay={setPayRow}
        />
      </div>

      <RaisePvDialog
        row={raiseRow}
        options={opts}
        onClose={() => setRaiseRow(null)}
        onDone={async (msg) => {
          setRaiseRow(null)
          setDetailRow(null)
          await refreshAll(msg)
        }}
      />
      <AdminPvDecisionDialog
        row={approveRow}
        onClose={() => setApproveRow(null)}
        onDone={async (msg) => {
          setApproveRow(null)
          setDetailRow(null)
          await refreshAll(msg)
        }}
      />
      <MarkPaidDialog
        row={payRow}
        onClose={() => setPayRow(null)}
        onDone={async (msg) => {
          setPayRow(null)
          setDetailRow(null)
          await refreshAll(msg)
        }}
      />
      <PaymentRecordModal
        row={detailRow}
        categories={opts?.categories}
        onClose={() => setDetailRow(null)}
        onRaisePv={(row) => {
          setDetailRow(null)
          setRaiseRow(row)
        }}
        onApprovePv={(row) => {
          setDetailRow(null)
          setApproveRow(row)
        }}
        onMarkPaid={(row) => {
          setDetailRow(null)
          setPayRow(row)
        }}
      />
    </PageLayout>
  )
}

function VoucherActions({
  row,
  onView,
  onRaise,
  onApprove,
  onPay,
}: {
  row: PaymentRecord
  onView: (row: PaymentRecord) => void
  onRaise: (row: PaymentRecord) => void
  onApprove: (row: PaymentRecord) => void
  onPay: (row: PaymentRecord) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {row.actions?.canRaisePv ? (
        <Button
          type="button"
          size="sm"
          className="h-7 bg-sky-600 px-2.5 text-[11px] font-semibold text-white hover:bg-sky-700"
          onClick={() => onRaise(row)}
        >
          Raise PV
        </Button>
      ) : null}
      {row.actions?.canManagerApprove ? (
        <Button
          type="button"
          size="sm"
          className="h-7 bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
          onClick={() => onApprove(row)}
        >
          Approve
        </Button>
      ) : null}
      {row.actions?.canProcessPayment ? (
        <Button
          type="button"
          size="sm"
          className="h-7 gap-1 bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
          onClick={() => onPay(row)}
        >
          <Wallet className="size-3" />
          Mark as paid
        </Button>
      ) : null}
      <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => onView(row)}>
        View
      </Button>
    </div>
  )
}

function VoucherList({
  loading,
  rows,
  emptyHint,
  categories,
  onView,
  onRaise,
  onApprove,
  onPay,
}: {
  loading: boolean
  rows: PaymentRecord[]
  emptyHint: string
  categories?: Array<{ code: string; label: string }>
  onView: (row: PaymentRecord) => void
  onRaise: (row: PaymentRecord) => void
  onApprove: (row: PaymentRecord) => void
  onPay: (row: PaymentRecord) => void
}) {
  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500">
        Loading latest payment vouchers…
      </div>
    )
  }
  if (rows.length === 0) {
    return (
      <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-white p-8 text-center">
        <FileText className="mx-auto size-7 text-zinc-300" />
        <p className="text-xs font-semibold text-zinc-700">No payment vouchers here</p>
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
                  <span className="font-mono text-xs font-bold text-zinc-900">{row.pvNumber || row.requestNumber}</span>
                  {row.pvNumber ? <span className="font-mono text-[10px] text-zinc-400">{row.requestNumber}</span> : null}
                  <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold', st.cls)}>
                    {st.label}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-zinc-900">{row.title}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {recordCategoryLabel(row, categories)} · Wallet: {row.beneficiaryName} · {formatDateTime(row.createdAt)}
                </p>
              </button>
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-sm font-black tabular-nums text-zinc-900">{money(paymentAmount(row))}</p>
                <VoucherActions row={row} onView={onView} onRaise={onRaise} onApprove={onApprove} onPay={onPay} />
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
                <th className="px-3 py-2">Voucher</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Purpose</th>
                <th className="px-3 py-2">Wallet</th>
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
                        <span className="block font-mono text-xs font-bold text-zinc-900">{row.pvNumber || row.requestNumber}</span>
                        {row.pvNumber ? <span className="font-mono text-[10px] text-zinc-400">{row.requestNumber}</span> : null}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold', st.cls)}>
                        {st.label}
                      </span>
                    </td>
                    <td className="max-w-[14rem] px-3 py-2.5">
                      <p className="truncate font-semibold text-zinc-900">{row.title}</p>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-700">{row.beneficiaryName}</td>
                    <td className="hidden px-3 py-2.5 text-zinc-600 lg:table-cell">{recordCategoryLabel(row, categories)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-black tabular-nums text-zinc-900">{money(paymentAmount(row))}</td>
                    <td className="hidden whitespace-nowrap px-3 py-2.5 text-zinc-500 xl:table-cell">{formatDateTime(row.createdAt)}</td>
                    <td className="sticky right-0 bg-white px-3 py-2.5">
                      <VoucherActions row={row} onView={onView} onRaise={onRaise} onApprove={onApprove} onPay={onPay} />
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
