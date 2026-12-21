import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Plus,
  Printer,
  Search,
  Send,
  Wallet,
  X,
  XCircle,
} from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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

type PvRow = {
  id: number
  requestNumber: string
  pvNumber: string | null
  category: string
  title: string
  description: string | null
  requestedAmount: number
  approvedAmount: number
  status: string
  businessDate: string | null
  createdAt: string
  requesterUserId: number
  requesterName: string | null
  beneficiaryUserId: number
  beneficiaryName: string | null
  assignedAdminId: number | null
  assignedAdminName: string | null
  adminDecidedByName: string | null
  adminDecidedAt: string | null
  adminNote: string | null
  accountantUserId: number | null
  accountantName: string | null
  pvRaisedByName: string | null
  pvRaisedAt: string | null
  pvNote: string | null
  assignedManagerId: number | null
  assignedManagerName: string | null
  managerDecidedByName: string | null
  managerDecidedAt: string | null
  managerNote: string | null
  bankAccountId: number | null
  bankAccountLabel: string | null
  paymentMethod: string | null
  paymentReference: string | null
  paidByName: string | null
  paidAt: string | null
  walletTxnId: number | null
  rejectedByName: string | null
  rejectedAt: string | null
  rejectionReason: string | null
  actions: {
    canAdminApprove: boolean
    canRaisePv: boolean
    canManagerApprove: boolean
    canProcessPayment: boolean
    needsMyAction: boolean
  }
}

type PvSummary = {
  myActionCount: number
  pendingAdmin: number
  pendingPv: number
  pendingManager: number
  readyToPay: number
  paidCount: number
  paidTotal: number
}

type UserOpt = { id: number; name: string; username: string; roleCode: string }
type BankOpt = { id: number; bankName: string; accountName: string; accountNumber: string; label: string }
type PvSetup = {
  adminApproverId: number | null
  accountantUserId: number | null
  managerApproverId: number | null
  defaultBankAccountId: number | null
  adminApproverName: string | null
  accountantUserName: string | null
  managerApproverName: string | null
  defaultBankAccountLabel: string | null
}
type PvOptions = {
  categories: Array<{ code: string; label: string }>
  paymentMethods: string[]
  admins: UserOpt[]
  accountants: UserOpt[]
  managers: UserOpt[]
  staff: UserOpt[]
  bankAccounts: BankOpt[]
  setup?: PvSetup
}

type TabKey = 'action' | 'requisitions' | 'vouchers' | 'mine' | 'all'

const STATUS_META: Record<string, { label: string; cls: string }> = {
  PENDING_ADMIN: {
    label: 'Pending Admin',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PENDING_PV: {
    label: 'Pending PV (Accountant)',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  PENDING_MANAGER: {
    label: 'Pending Manager',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  APPROVED_FOR_PAYMENT: {
    label: 'Ready to Pay',
    cls: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  PAID: {
    label: 'Paid to Wallet',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
}

function money(n: number | null | undefined) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function formatMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '')
  if (!cleaned) return ''
  const [intPart, ...decParts] = cleaned.split('.')
  const intFormatted = intPart ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''
  return decParts.length > 0 ? `${intFormatted}.${decParts.join('').slice(0, 2)}` : intFormatted
}

function parseMoneyInput(val: string): number {
  const n = Number(String(val || '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

function categoryLabel(code: string, categories?: Array<{ code: string; label: string }>) {
  return categories?.find((c) => c.code === code)?.label || code.replace(/_/g, ' ')
}

function printVoucherSlip(pv: PvRow, categories?: Array<{ code: string; label: string }>) {
  const win = window.open('', '_blank', 'width=820,height=720')
  if (!win) return
  const esc = (s: unknown) =>
    String(s ?? '—')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

  win.document.write(`<!doctype html>
<html>
<head>
  <title>Payment Voucher ${esc(pv.pvNumber || pv.requestNumber)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; padding: 28px; max-width: 740px; margin: 0 auto; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #18181b; padding-bottom: 12px; margin-bottom: 18px; }
    .title { font-size: 20px; font-weight: 800; margin: 0; }
    .sub { font-size: 12px; color: #52525b; margin: 4px 0 0; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; border: 1px solid #d4d4d8; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 20px; margin-bottom: 18px; font-size: 13px; }
    .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a; font-weight: 700; }
    .val { font-weight: 600; margin-top: 2px; }
    .amt { background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 8px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 18px; }
    .amt-num { font-size: 22px; font-weight: 800; }
    .steps { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
    .steps th, .steps td { border: 1px solid #e4e4e7; padding: 8px 10px; text-align: left; }
    .steps th { background: #fafafa; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #52525b; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1 class="title">DGN Factory — Payment Voucher</h1>
      <p class="sub">PV No: <strong>${esc(pv.pvNumber || 'Pending')}</strong> · Request No: <strong>${esc(pv.requestNumber)}</strong></p>
    </div>
    <span class="badge">${esc(STATUS_META[pv.status]?.label || pv.status)}</span>
  </div>
  <div class="amt">
    <div>
      <div class="lbl">Approved Amount</div>
      <div class="val">${esc(pv.title)}</div>
    </div>
    <div class="amt-num">${esc(money(pv.approvedAmount || pv.requestedAmount))}</div>
  </div>
  <div class="grid">
    <div><div class="lbl">Category</div><div class="val">${esc(categoryLabel(pv.category, categories))}</div></div>
    <div><div class="lbl">Beneficiary Wallet</div><div class="val">${esc(pv.beneficiaryName)}</div></div>
    <div><div class="lbl">Requested By</div><div class="val">${esc(pv.requesterName)}</div></div>
    <div><div class="lbl">Payment Method</div><div class="val">${esc(pv.paymentMethod || '—')}</div></div>
    <div><div class="lbl">Bank / Cash Account</div><div class="val">${esc(pv.bankAccountLabel || '—')}</div></div>
    <div><div class="lbl">Payment Reference</div><div class="val">${esc(pv.paymentReference || '—')}</div></div>
  </div>
  ${pv.description ? `<div style="margin-bottom:16px;font-size:12px;"><div class="lbl">Details</div><div style="margin-top:4px;">${esc(pv.description)}</div></div>` : ''}
  <table class="steps">
    <thead><tr><th>Stage</th><th>Actor</th><th>Date</th><th>Note</th></tr></thead>
    <tbody>
      <tr><td>1. Request Raised</td><td>${esc(pv.requesterName)}</td><td>${esc(formatDateTime(pv.createdAt))}</td><td>${esc(pv.description || '—')}</td></tr>
      <tr><td>2. Admin Approval</td><td>${esc(pv.adminDecidedByName || pv.assignedAdminName || '—')}</td><td>${esc(pv.adminDecidedAt ? formatDateTime(pv.adminDecidedAt) : 'Pending')}</td><td>${esc(pv.adminNote || '—')}</td></tr>
      <tr><td>3. PV Raised (Accountant)</td><td>${esc(pv.pvRaisedByName || '—')}</td><td>${esc(pv.pvRaisedAt ? formatDateTime(pv.pvRaisedAt) : 'Pending')}</td><td>${esc(pv.pvNote || '—')}</td></tr>
      <tr><td>4. Manager Approval</td><td>${esc(pv.managerDecidedByName || pv.assignedManagerName || '—')}</td><td>${esc(pv.managerDecidedAt ? formatDateTime(pv.managerDecidedAt) : 'Pending')}</td><td>${esc(pv.managerNote || '—')}</td></tr>
      <tr><td>5. Paid to Wallet</td><td>${esc(pv.paidByName || '—')}</td><td>${esc(pv.paidAt ? formatDateTime(pv.paidAt) : 'Pending')}</td><td>${esc(pv.paymentReference || '—')}</td></tr>
    </tbody>
  </table>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`)
  win.document.close()
}

export function PaymentVouchersPage() {
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<TabKey>('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [banner, setBanner] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [detailPv, setDetailPv] = useState<PvRow | null>(null)
  const [adminModalPv, setAdminModalPv] = useState<PvRow | null>(null)
  const [raiseModalPv, setRaiseModalPv] = useState<PvRow | null>(null)
  const [managerModalPv, setManagerModalPv] = useState<PvRow | null>(null)
  const [payModalPv, setPayModalPv] = useState<PvRow | null>(null)

  const optionsQuery = useQuery({
    queryKey: ['pv-options'],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/options')
      return data.data as PvOptions
    },
  })

  const listQuery = useQuery({
    queryKey: ['payment-vouchers', tab, statusFilter, search],
    queryFn: async () => {
      const params: Record<string, string> = {}
      if (tab === 'action') params.scope = 'action'
      else if (tab === 'requisitions') params.scope = 'requisitions'
      else if (tab === 'vouchers') params.scope = 'vouchers'
      else if (tab === 'mine') params.scope = 'mine'
      if (statusFilter !== 'all') params.status = statusFilter
      if (search.trim()) params.search = search.trim()
      const { data } = await api.get('/payment-vouchers', { params })
      return data as { data: PvRow[]; summary: PvSummary }
    },
    refetchInterval: 30_000,
  })

  const rows = listQuery.data?.data || []
  const summary = listQuery.data?.summary || {
    myActionCount: 0,
    pendingAdmin: 0,
    pendingPv: 0,
    pendingManager: 0,
    readyToPay: 0,
    paidCount: 0,
    paidTotal: 0,
  }
  const opts = optionsQuery.data

  const refreshAll = async (msg?: string) => {
    if (msg) setBanner(msg)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['payment-vouchers'] }),
      queryClient.invalidateQueries({ queryKey: ['pv-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['alerts-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['processing-wallets'] }),
    ])
  }

  return (
    <PageLayout
      title="Payment Requisitions & Vouchers"
      description="Requisition → Admin Approval → Accountant raises PV → Manager Approval → Direct Wallet Credit"
      actions={
        <Button
          type="button"
          size="sm"
          className="h-8 gap-1.5 text-xs font-semibold"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="size-3.5" />
          New requisition
        </Button>
      }
    >
      <div className="space-y-3">
        {banner ? (
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
              <span>{banner}</span>
            </div>
            <button
              type="button"
              className="cursor-pointer pl-2 text-emerald-700 hover:text-emerald-950"
              onClick={() => setBanner('')}
            >
              ×
            </button>
          </div>
        ) : null}

        {/* Compact pipeline summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 rounded-lg border border-zinc-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setTab('action')}
            className={cn(
              'px-3 py-2 text-left transition-colors cursor-pointer hover:bg-zinc-50',
              summary.myActionCount > 0 && 'bg-amber-50/50',
            )}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Needs my action
            </p>
            <p
              className={cn(
                'mt-0.5 text-base font-black tabular-nums',
                summary.myActionCount > 0 ? 'text-amber-700' : 'text-zinc-900',
              )}
            >
              {summary.myActionCount}
            </p>
          </button>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Pending Admin
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-zinc-900">
              {summary.pendingAdmin}
            </p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Pending PV
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-sky-700">
              {summary.pendingPv}
            </p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Pending Manager
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-indigo-700">
              {summary.pendingManager}
            </p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Ready to Pay
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-violet-700">
              {summary.readyToPay}
            </p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Paid ({summary.paidCount})
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700">
              {money(summary.paidTotal)}
            </p>
          </div>
        </div>

        {/* Tabs + Search + Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                { id: 'action', label: 'Needs my action', badge: summary.myActionCount },
                { id: 'requisitions', label: 'Requisitions' },
                { id: 'vouchers', label: 'Payment Vouchers' },
                { id: 'mine', label: 'My requests' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  tab === t.id
                    ? 'bg-zinc-900 text-white'
                    : 'bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-50',
                )}
              >
                {t.label}
                {'badge' in t && t.badge > 0 ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                      tab === t.id ? 'bg-amber-400 text-amber-950' : 'bg-red-500 text-white',
                    )}
                  >
                    {t.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {tab === 'all' || tab === 'requisitions' || tab === 'vouchers' ? (
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-[10.5rem] text-xs bg-white">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="PENDING_ADMIN">Pending Admin</SelectItem>
                  <SelectItem value="PENDING_PV">Pending PV</SelectItem>
                  <SelectItem value="PENDING_MANAGER">Pending Manager</SelectItem>
                  <SelectItem value="APPROVED_FOR_PAYMENT">Ready to Pay</SelectItem>
                  <SelectItem value="PAID">Paid</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                </SelectContent>
              </Select>
            ) : null}
            <div className="relative w-48 sm:w-56">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PV #, title, staff…"
                className="h-8 pl-8 pr-7 text-xs bg-white"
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

        {/* Vouchers list */}
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          {listQuery.isLoading ? (
            <p className="p-6 text-center text-xs text-zinc-500">Loading payment vouchers…</p>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <FileText className="size-7 text-zinc-300 mx-auto" />
              <p className="text-xs font-semibold text-zinc-700">No payment vouchers here</p>
              <p className="text-[11px] text-zinc-500">
                {tab === 'action'
                  ? 'You have no pending approvals or payments right now.'
                  : 'Click "New request" to raise a fund request for scrap buying or expenses.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {rows.map((pv) => {
                const st = STATUS_META[pv.status] || {
                  label: pv.status,
                  cls: 'bg-zinc-100 text-zinc-700 border-zinc-200',
                }
                return (
                  <div
                    key={pv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 hover:bg-zinc-50/70 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setDetailPv(pv)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-zinc-900">
                          {pv.pvNumber || pv.requestNumber}
                        </span>
                        {pv.pvNumber ? (
                          <span className="font-mono text-[10px] text-zinc-400">
                            ({pv.requestNumber})
                          </span>
                        ) : null}
                        <span
                          className={cn(
                            'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
                            st.cls,
                          )}
                        >
                          {st.label}
                        </span>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                          {categoryLabel(pv.category, opts?.categories)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-zinc-900">{pv.title}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500 flex flex-wrap gap-x-2 gap-y-0.5">
                        <span>
                          Wallet: <strong className="text-zinc-700">{pv.beneficiaryName}</strong>
                        </span>
                        {pv.status === 'PENDING_ADMIN' && pv.assignedAdminName ? (
                          <span>· Admin: {pv.assignedAdminName}</span>
                        ) : null}
                        {pv.status === 'PENDING_MANAGER' && pv.assignedManagerName ? (
                          <span>· Manager: {pv.assignedManagerName}</span>
                        ) : null}
                        {pv.bankAccountLabel ? <span>· {pv.bankAccountLabel}</span> : null}
                        <span>· {formatDateTime(pv.createdAt)}</span>
                      </p>
                    </button>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-black tabular-nums text-zinc-900">
                          {money(pv.approvedAmount || pv.requestedAmount)}
                        </p>
                        {pv.approvedAmount !== pv.requestedAmount ? (
                          <p className="text-[10px] text-zinc-400 line-through tabular-nums">
                            {money(pv.requestedAmount)}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {pv.actions.canAdminApprove ? (
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2.5 text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white"
                            onClick={() => setAdminModalPv(pv)}
                          >
                            Review
                          </Button>
                        ) : null}
                        {pv.actions.canRaisePv ? (
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2.5 text-[11px] font-semibold bg-sky-600 hover:bg-sky-700 text-white"
                            onClick={() => setRaiseModalPv(pv)}
                          >
                            Raise PV from Requisition
                          </Button>
                        ) : null}
                        {pv.actions.canManagerApprove ? (
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2.5 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                            onClick={() => setManagerModalPv(pv)}
                          >
                            Approve PV
                          </Button>
                        ) : null}
                        {pv.actions.canProcessPayment ? (
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                            onClick={() => setPayModalPv(pv)}
                          >
                            <Wallet className="size-3" />
                            Pay to Wallet
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => setDetailPv(pv)}
                        >
                          View
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Stage 1: New Request Dialog */}
      <CreateRequestDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        options={opts}
        currentUserId={user?.id}
        onDone={async (msg) => {
          setCreateOpen(false)
          await refreshAll(msg)
        }}
      />

      {/* Stage 2: Admin Decision Dialog */}
      <AdminDecisionDialog
        pv={adminModalPv}
        options={opts}
        onClose={() => setAdminModalPv(null)}
        onDone={async (msg) => {
          setAdminModalPv(null)
          await refreshAll(msg)
        }}
      />

      {/* Stage 3: Accountant Raise PV Dialog */}
      <RaisePvDialog
        pv={raiseModalPv}
        options={opts}
        onClose={() => setRaiseModalPv(null)}
        onDone={async (msg) => {
          setRaiseModalPv(null)
          await refreshAll(msg)
        }}
      />

      {/* Stage 4: Manager Decision Dialog */}
      <ManagerDecisionDialog
        pv={managerModalPv}
        onClose={() => setManagerModalPv(null)}
        onDone={async (msg) => {
          setManagerModalPv(null)
          await refreshAll(msg)
        }}
      />

      {/* Stage 5: Accountant Process Payment Dialog */}
      <ProcessPaymentDialog
        pv={payModalPv}
        options={opts}
        onClose={() => setPayModalPv(null)}
        onDone={async (msg) => {
          setPayModalPv(null)
          await refreshAll(msg)
        }}
      />

      {/* Detail & Print Timeline Dialog */}
      <DetailDialog
        pv={detailPv}
        categories={opts?.categories}
        onClose={() => setDetailPv(null)}
      />
    </PageLayout>
  )
}

function CreateRequestDialog({
  open,
  onClose,
  options,
  currentUserId,
  onDone,
}: {
  open: boolean
  onClose: () => void
  options?: PvOptions
  currentUserId?: number
  onDone: (msg: string) => void
}) {
  const [category, setCategory] = useState('SCRAP_PURCHASE')
  const [title, setTitle] = useState('')
  const [requestedAmount, setRequestedAmount] = useState('')
  const [beneficiaryUserId, setBeneficiaryUserId] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')

  const effectiveBeneficiary = beneficiaryUserId || String(currentUserId || '')

  const save = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/payment-vouchers', {
        category,
        title: title.trim(),
        requestedAmount: parseMoneyInput(requestedAmount),
        beneficiaryUserId: Number(effectiveBeneficiary),
        description: description.trim() || undefined,
      })
      return data
    },
    onSuccess: (data) => {
      setTitle('')
      setRequestedAmount('')
      setDescription('')
      setError('')
      onDone(data.message || 'Request submitted')
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { err?: string; errors?: Record<string, string> } } }
      setError(
        e.response?.data?.err ||
          (e.response?.data?.errors ? Object.values(e.response.data.errors)[0] : null) ||
          'Could not submit request',
      )
    },
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[min(92vw,28rem)] overflow-y-auto p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">New Payment Requisition</DialogTitle>
          <DialogDescription className="text-[11px]">
            Raise a payment requisition for scrap buying or expenses. Once approved by Admin, the
            Accountant raises a PV from this requisition, Manager approves, and payment goes
            directly into your wallet.
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-2.5 space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            save.mutate()
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-[11px]">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(options?.categories || [{ code: 'SCRAP_PURCHASE', label: 'Scrap purchase' }]).map(
                    (c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Amount (₦)</Label>
              <Input
                type="text"
                inputMode="decimal"
                required
                className="mt-1 h-9 text-xs font-bold tabular-nums"
                placeholder="e.g. 250,000"
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(formatMoneyInput(e.target.value))}
              />
            </div>
          </div>

          <div>
            <Label className="text-[11px]">Purpose / Title</Label>
            <Input
              required
              className="mt-1 h-9 text-xs"
              placeholder="e.g. Buy 500kg HDPE scrap from Alhaji Musa"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <Label className="text-[11px]">Credit Wallet Of</Label>
            <Select value={effectiveBeneficiary} onValueChange={setBeneficiaryUserId}>
              <SelectTrigger className="mt-1 h-9 text-xs">
                <SelectValue placeholder="Select user" />
              </SelectTrigger>
              <SelectContent>
                {(options?.staff || []).map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-[11px]">Details / Notes (optional)</Label>
            <Input
              className="mt-1 h-9 text-xs"
              placeholder="Supplier, weight estimate, or extra details…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
              {error}
            </p>
          ) : null}

          <DialogFooter className="pt-2 border-t border-zinc-100">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={save.isPending} className="gap-1.5">
              <Send className="size-3.5" />
              {save.isPending ? 'Sending…' : 'Submit request'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AdminDecisionDialog({
  pv,
  options,
  onClose,
  onDone,
}: {
  pv: PvRow | null
  options?: PvOptions
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [note, setNote] = useState('')
  const [accountantUserId, setAccountantUserId] = useState('')
  const [error, setError] = useState('')

  const decide = useMutation({
    mutationFn: async (decision: 'APPROVE' | 'REJECT') => {
      const { data } = await api.post(`/payment-vouchers/${pv?.id}/admin-decision`, {
        decision,
        note: note.trim() || undefined,
        accountantUserId: accountantUserId ? Number(accountantUserId) : undefined,
      })
      return data
    },
    onSuccess: (data) => {
      setNote('')
      setError('')
      onDone(data.message || 'Updated')
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { err?: string } } }
      setError(e.response?.data?.err || 'Could not save decision')
    },
  })

  return (
    <Dialog open={Boolean(pv)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[min(92vw,26rem)] p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">
            Admin Review · {pv?.requestNumber}
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            Approve to forward to Accountant to raise a Payment Voucher, or reject with a reason.
          </DialogDescription>
        </DialogHeader>
        {pv ? (
          <div className="mt-2.5 space-y-2.5">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-500">Purpose</span>
                <span className="font-semibold text-zinc-900">{pv.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Requested by / Wallet</span>
                <span className="font-semibold text-zinc-900">{pv.beneficiaryName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Amount</span>
                <span className="font-black text-zinc-900 tabular-nums">
                  {money(pv.requestedAmount)}
                </span>
              </div>
              {pv.description ? (
                <p className="text-[11px] text-zinc-600 pt-1 border-t border-zinc-200">
                  {pv.description}
                </p>
              ) : null}
            </div>

            {options?.accountants?.length ? (
              <div>
                <Label className="text-[11px]">Assign Accountant (optional)</Label>
                <Select
                  value={accountantUserId || 'any'}
                  onValueChange={(v) => setAccountantUserId(v === 'any' ? '' : v)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue placeholder="Any Accountant" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any Accountant</SelectItem>
                    {options.accountants.map((a) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div>
              <Label className="text-[11px]">Note (required if rejecting)</Label>
              <Input
                className="mt-1 h-9 text-xs"
                placeholder="Approval note or rejection reason…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-rose-700 border-rose-200 hover:bg-rose-50"
                disabled={decide.isPending}
                onClick={() => decide.mutate('REJECT')}
              >
                <XCircle className="size-3.5 mr-1" />
                Reject
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={decide.isPending}
                onClick={() => decide.mutate('APPROVE')}
              >
                <CheckCircle2 className="size-3.5 mr-1" />
                Approve → Accountant
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function RaisePvDialog({
  pv,
  options,
  onClose,
  onDone,
}: {
  pv: PvRow | null
  options?: PvOptions
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [approvedAmount, setApprovedAmount] = useState('')
  const [bankAccountId, setBankAccountId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('TRANSFER')
  const [assignedManagerId, setAssignedManagerId] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const effectiveAmount =
    approvedAmount ||
    formatMoneyInput(String(pv?.approvedAmount ?? pv?.requestedAmount ?? ''))
  const effectiveBank =
    bankAccountId ||
    String(pv?.bankAccountId || options?.setup?.defaultBankAccountId || options?.bankAccounts?.[0]?.id || '')
  const effectiveManager =
    assignedManagerId ||
    String(
      pv?.assignedManagerId ||
        options?.setup?.managerApproverId ||
        options?.managers?.find((m) => m.id !== pv?.assignedAdminId)?.id ||
        options?.managers?.[0]?.id ||
        '',
    )

  const submit = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/payment-vouchers/${pv?.id}/raise-pv`, {
        approvedAmount: parseMoneyInput(effectiveAmount),
        bankAccountId: Number(effectiveBank),
        paymentMethod,
        assignedManagerId: Number(effectiveManager),
        note: note.trim() || undefined,
      })
      return data
    },
    onSuccess: (data) => {
      setApprovedAmount('')
      setNote('')
      setError('')
      onDone(data.message || 'PV raised')
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { err?: string; errors?: Record<string, string> } } }
      setError(
        e.response?.data?.err ||
          (e.response?.data?.errors ? Object.values(e.response.data.errors)[0] : null) ||
          'Could not raise PV',
      )
    },
  })

  return (
    <Dialog open={Boolean(pv)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[min(92vw,28rem)] p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">
            Raise Payment Voucher · {pv?.requestNumber}
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            Verify amount, pick payment account, and send to Manager for final approval.
          </DialogDescription>
        </DialogHeader>
        {pv ? (
          <form
            className="mt-2.5 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              setError('')
              submit.mutate()
            }}
          >
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs space-y-1">
              <p className="font-semibold text-zinc-900">{pv.title}</p>
              <p className="text-[11px] text-zinc-500">
                Beneficiary wallet: <strong>{pv.beneficiaryName}</strong> · Admin approved by{' '}
                <strong>{pv.adminDecidedByName || '—'}</strong>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px]">PV Amount (₦)</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  required
                  className="mt-1 h-9 text-xs font-bold tabular-nums"
                  value={effectiveAmount}
                  onChange={(e) => setApprovedAmount(formatMoneyInput(e.target.value))}
                />
              </div>
              <div>
                <Label className="text-[11px]">Payment Method</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(options?.paymentMethods || ['TRANSFER', 'CASH', 'CHEQUE']).map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-[11px]">Bank / Cash Account</Label>
              <Select value={effectiveBank} onValueChange={setBankAccountId}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue placeholder="Select bank account" />
                </SelectTrigger>
                <SelectContent>
                  {(options?.bankAccounts || []).map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-[11px]">Manager Approver (2nd Admin)</Label>
              <Select value={effectiveManager} onValueChange={setAssignedManagerId}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue placeholder="Select manager" />
                </SelectTrigger>
                <SelectContent>
                  {(options?.managers || []).map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-[11px]">Accountant Note (optional)</Label>
              <Input
                className="mt-1 h-9 text-xs"
                placeholder="Voucher notes…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                {error}
              </p>
            ) : null}

            <DialogFooter className="pt-2 border-t border-zinc-100">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submit.isPending} className="gap-1.5">
                <FileCheck2 className="size-3.5" />
                {submit.isPending ? 'Raising…' : 'Raise PV → Manager'}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function ManagerDecisionDialog({
  pv,
  onClose,
  onDone,
}: {
  pv: PvRow | null
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const decide = useMutation({
    mutationFn: async (decision: 'APPROVE' | 'RETURN' | 'REJECT') => {
      const { data } = await api.post(`/payment-vouchers/${pv?.id}/manager-decision`, {
        decision,
        note: note.trim() || undefined,
      })
      return data
    },
    onSuccess: (data) => {
      setNote('')
      setError('')
      onDone(data.message || 'Updated')
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { err?: string } } }
      setError(e.response?.data?.err || 'Could not save decision')
    },
  })

  return (
    <Dialog open={Boolean(pv)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[min(92vw,26rem)] p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">
            Manager Approval · {pv?.pvNumber}
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            Approving notifies the Accountant to process payment into the beneficiary&apos;s wallet.
          </DialogDescription>
        </DialogHeader>
        {pv ? (
          <div className="mt-2.5 space-y-2.5">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-500">Purpose</span>
                <span className="font-semibold text-zinc-900">{pv.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Wallet Beneficiary</span>
                <span className="font-semibold text-zinc-900">{pv.beneficiaryName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Account</span>
                <span className="font-medium text-zinc-800">{pv.bankAccountLabel || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Approved Amount</span>
                <span className="font-black text-zinc-900 tabular-nums">
                  {money(pv.approvedAmount)}
                </span>
              </div>
            </div>

            <div>
              <Label className="text-[11px]">Note (required if returning or rejecting)</Label>
              <Input
                className="mt-1 h-9 text-xs"
                placeholder="Approval note or reason…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-1.5 pt-2 border-t border-zinc-100 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-rose-700 border-rose-200 hover:bg-rose-50"
                disabled={decide.isPending}
                onClick={() => decide.mutate('REJECT')}
              >
                Reject
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={decide.isPending}
                onClick={() => decide.mutate('RETURN')}
              >
                Return to Accountant
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                disabled={decide.isPending}
                onClick={() => decide.mutate('APPROVE')}
              >
                Approve PV
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function ProcessPaymentDialog({
  pv,
  options,
  onClose,
  onDone,
}: {
  pv: PvRow | null
  options?: PvOptions
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [bankAccountId, setBankAccountId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const effectiveBank = bankAccountId || String(pv?.bankAccountId || options?.bankAccounts?.[0]?.id || '')
  const effectiveMethod = paymentMethod || pv?.paymentMethod || 'TRANSFER'
  const effectiveRef = paymentReference || pv?.pvNumber || pv?.requestNumber || ''

  const pay = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/payment-vouchers/${pv?.id}/process-payment`, {
        bankAccountId: Number(effectiveBank),
        paymentMethod: effectiveMethod,
        paymentReference: effectiveRef.trim(),
        note: note.trim() || undefined,
      })
      return data
    },
    onSuccess: (data) => {
      setPaymentReference('')
      setNote('')
      setError('')
      onDone(data.message || 'Paid to wallet')
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { err?: string } } }
      setError(e.response?.data?.err || 'Could not process payment')
    },
  })

  return (
    <Dialog open={Boolean(pv)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[min(92vw,26rem)] p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">
            Process Payment · {pv?.pvNumber}
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            Confirm disbursement. This immediately credits{' '}
            <strong>{pv?.beneficiaryName}&apos;s</strong> wallet with{' '}
            <strong>{money(pv?.approvedAmount)}</strong>.
          </DialogDescription>
        </DialogHeader>
        {pv ? (
          <form
            className="mt-2.5 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              setError('')
              pay.mutate()
            }}
          >
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs flex items-baseline justify-between">
              <span className="text-emerald-900 font-medium">Credit to {pv.beneficiaryName}</span>
              <span className="text-base font-black text-emerald-800 tabular-nums">
                {money(pv.approvedAmount)}
              </span>
            </div>

            <div>
              <Label className="text-[11px]">Bank / Cash Account</Label>
              <Select value={effectiveBank} onValueChange={setBankAccountId}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {(options?.bankAccounts || []).map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px]">Method</Label>
                <Select value={effectiveMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(options?.paymentMethods || ['TRANSFER', 'CASH', 'CHEQUE']).map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[11px]">Payment / PV Reference</Label>
                <Input
                  required
                  className="mt-1 h-9 text-xs font-mono"
                  value={effectiveRef}
                  onChange={(e) => setPaymentReference(e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label className="text-[11px]">Payment Note (optional)</Label>
              <Input
                className="mt-1 h-9 text-xs"
                placeholder="e.g. GTBank transfer ref…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                {error}
              </p>
            ) : null}

            <DialogFooter className="pt-2 border-t border-zinc-100">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                disabled={pay.isPending}
              >
                <Wallet className="size-3.5" />
                {pay.isPending ? 'Processing…' : 'Confirm & Credit Wallet'}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function DetailDialog({
  pv,
  categories,
  onClose,
}: {
  pv: PvRow | null
  categories?: Array<{ code: string; label: string }>
  onClose: () => void
}) {
  const steps = useMemo(() => {
    if (!pv) return []
    return [
      {
        label: '1. Request Raised',
        done: true,
        actor: pv.requesterName,
        at: pv.createdAt,
        note: pv.description,
      },
      {
        label: '2. Admin Approval',
        done: Boolean(pv.adminDecidedAt),
        actor: pv.adminDecidedByName || (pv.assignedAdminName ? `Assigned: ${pv.assignedAdminName}` : null),
        at: pv.adminDecidedAt,
        note: pv.adminNote,
      },
      {
        label: '3. PV Raised (Accountant)',
        done: Boolean(pv.pvRaisedAt),
        actor: pv.pvRaisedByName || pv.accountantName,
        at: pv.pvRaisedAt,
        note: pv.pvNote,
      },
      {
        label: '4. Manager Approval',
        done: Boolean(pv.managerDecidedAt),
        actor:
          pv.managerDecidedByName ||
          (pv.assignedManagerName ? `Assigned: ${pv.assignedManagerName}` : null),
        at: pv.managerDecidedAt,
        note: pv.managerNote,
      },
      {
        label: '5. Paid Directly to Wallet',
        done: Boolean(pv.paidAt),
        actor: pv.paidByName,
        at: pv.paidAt,
        note: pv.paymentReference ? `Ref: ${pv.paymentReference}` : null,
      },
    ]
  }, [pv])

  return (
    <Dialog open={Boolean(pv)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[min(92vw,32rem)] overflow-y-auto p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <div className="flex items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="text-sm font-bold">
                {pv?.pvNumber || pv?.requestNumber}
              </DialogTitle>
              <DialogDescription className="text-[11px]">
                {pv?.title} · {pv ? categoryLabel(pv.category, categories) : ''}
              </DialogDescription>
            </div>
            {pv ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-[11px] gap-1"
                onClick={() => printVoucherSlip(pv, categories)}
              >
                <Printer className="size-3" />
                Print PV
              </Button>
            ) : null}
          </div>
        </DialogHeader>

        {pv ? (
          <div className="mt-2.5 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2.5">
              <div>
                <p className="text-[10px] uppercase text-zinc-500">Amount</p>
                <p className="text-sm font-black tabular-nums text-zinc-900">
                  {money(pv.approvedAmount || pv.requestedAmount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-zinc-500">Beneficiary Wallet</p>
                <p className="text-xs font-bold text-zinc-900">{pv.beneficiaryName}</p>
              </div>
              {pv.bankAccountLabel ? (
                <div className="col-span-2">
                  <p className="text-[10px] uppercase text-zinc-500">Bank / Cash Account</p>
                  <p className="text-xs font-medium text-zinc-800">
                    {pv.bankAccountLabel} ({pv.paymentMethod || 'TRANSFER'})
                  </p>
                </div>
              ) : null}
            </div>

            {pv.status === 'REJECTED' && pv.rejectionReason ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
                <p className="font-bold text-[11px]">
                  Rejected by {pv.rejectedByName || 'Approver'}
                </p>
                <p className="text-[11px] mt-0.5">{pv.rejectionReason}</p>
              </div>
            ) : null}

            <ol className="space-y-2">
              {steps.map((s) => (
                <li
                  key={s.label}
                  className="flex items-start gap-2 rounded-lg border border-zinc-100 bg-white px-2.5 py-2"
                >
                  {s.done ? (
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="size-4 text-zinc-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold text-zinc-900">{s.label}</p>
                      <span className="text-[10px] text-zinc-400 tabular-nums">
                        {s.at ? formatDateTime(s.at) : 'Pending'}
                      </span>
                    </div>
                    {s.actor ? <p className="text-[11px] text-zinc-600">{s.actor}</p> : null}
                    {s.note ? <p className="text-[11px] text-zinc-500 mt-0.5">{s.note}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
