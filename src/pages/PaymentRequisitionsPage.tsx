import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Search,
  Send,
  Wallet,
  X,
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

type ReqRow = {
  id: number
  requestNumber: string
  pvNumber: string | null
  category: string
  title: string
  description: string | null
  requestedAmount: number
  approvedAmount: number
  status: string
  createdAt: string
  requesterName: string | null
  beneficiaryName: string | null
  assignedAdminName: string | null
  adminDecidedByName: string | null
  adminDecidedAt: string | null
  adminNote: string | null
  pvRaisedByName: string | null
  pvRaisedAt: string | null
  pvNote: string | null
  assignedManagerName: string | null
  managerDecidedByName: string | null
  managerDecidedAt: string | null
  managerNote: string | null
  bankAccountLabel: string | null
  paymentMethod: string | null
  paymentReference: string | null
  paidByName: string | null
  paidAt: string | null
  rejectedByName: string | null
  rejectionReason: string | null
}

type PvOptions = {
  categories: Array<{ code: string; label: string }>
  admins: Array<{ id: number; name: string; roleCode: string }>
  setup?: {
    adminApproverId: number | null
    adminApproverName: string | null
  }
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  PENDING_ADMIN: {
    label: 'Pending Admin',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PENDING_PV: {
    label: 'Admin Approved · Awaiting PV',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  PENDING_MANAGER: {
    label: 'PV Raised · Pending Manager',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  APPROVED_FOR_PAYMENT: {
    label: 'Approved · Awaiting Payment',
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

export function PaymentRequisitionsPage() {
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()

  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [detailRow, setDetailRow] = useState<ReqRow | null>(null)
  const [banner, setBanner] = useState('')

  const [category, setCategory] = useState('SCRAP_PURCHASE')
  const [title, setTitle] = useState('')
  const [requestedAmount, setRequestedAmount] = useState('')
  const [description, setDescription] = useState('')
  const [formError, setFormError] = useState('')

  const optionsQuery = useQuery({
    queryKey: ['pv-options'],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/options')
      return data.data as PvOptions
    },
  })

  const listQuery = useQuery({
    queryKey: ['my-requisitions', statusFilter, search],
    queryFn: async () => {
      const params: Record<string, string> = { scope: 'mine' }
      if (statusFilter !== 'all') params.status = statusFilter
      if (search.trim()) params.search = search.trim()
      const { data } = await api.get('/payment-vouchers', { params })
      return (data.data || []) as ReqRow[]
    },
    refetchInterval: 30_000,
  })

  const opts = optionsQuery.data
  const rows = listQuery.data || []

  const stats = useMemo(() => {
    let pending = 0
    let inProgress = 0
    let paid = 0
    let paidTotal = 0
    for (const r of rows) {
      if (r.status === 'PENDING_ADMIN') pending += 1
      else if (
        r.status === 'PENDING_PV' ||
        r.status === 'PENDING_MANAGER' ||
        r.status === 'APPROVED_FOR_PAYMENT'
      ) {
        inProgress += 1
      } else if (r.status === 'PAID') {
        paid += 1
        paidTotal += Number(r.approvedAmount || r.requestedAmount || 0)
      }
    }
    return { total: rows.length, pending, inProgress, paid, paidTotal }
  }, [rows])

  const createReq = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/payment-vouchers', {
        category,
        title: title.trim(),
        requestedAmount: parseMoneyInput(requestedAmount),
        beneficiaryUserId: user?.id,
        description: description.trim() || undefined,
      })
      return data
    },
    onSuccess: async (data) => {
      setCreateOpen(false)
      setTitle('')
      setRequestedAmount('')
      setDescription('')
      setFormError('')
      setBanner(data.message || 'Payment requisition submitted')
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['my-requisitions'] }),
        qc.invalidateQueries({ queryKey: ['payment-vouchers'] }),
        qc.invalidateQueries({ queryKey: ['pv-summary'] }),
      ])
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { err?: string; errors?: Record<string, string> } } }
      setFormError(
        e.response?.data?.err ||
          (e.response?.data?.errors ? Object.values(e.response.data.errors)[0] : null) ||
          'Could not submit requisition',
      )
    },
  })

  return (
    <PageLayout
      title="My Payment Requisitions"
      description="Raise fund requests for scrap buying or expenses and track approval until paid to your wallet"
      actions={
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs font-semibold" asChild>
            <Link to="/wallet">
              <Wallet className="size-3.5" />
              My Wallet
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 text-xs font-semibold"
            onClick={() => {
              setFormError('')
              setCreateOpen(true)
            }}
          >
            <Plus className="size-3.5" />
            New Requisition
          </Button>
        </div>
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

        {/* Compact 4-column summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 rounded-lg border border-zinc-200 bg-white overflow-hidden">
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              My Requests
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-zinc-900">{stats.total}</p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Pending Admin
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-amber-700">
              {stats.pending}
            </p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              PV Processing
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-indigo-700">
              {stats.inProgress}
            </p>
          </div>
          <div className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Paid to Wallet ({stats.paid})
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700">
              {money(stats.paidTotal)}
            </p>
          </div>
        </div>

        {/* Search & status filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 w-[11rem] text-xs bg-white">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="PENDING_ADMIN">Pending Admin</SelectItem>
                <SelectItem value="PENDING_PV">Awaiting PV</SelectItem>
                <SelectItem value="PENDING_MANAGER">Pending Manager</SelectItem>
                <SelectItem value="APPROVED_FOR_PAYMENT">Awaiting Payment</SelectItem>
                <SelectItem value="PAID">Paid to Wallet</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative w-48 sm:w-60">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search requisition #, purpose…"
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
          <span className="text-[11px] text-zinc-500 tabular-nums">{rows.length} items</span>
        </div>

        {/* My Requisitions list */}
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          {listQuery.isLoading ? (
            <p className="p-6 text-center text-xs text-zinc-500">Loading your requisitions…</p>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <FileText className="size-7 text-zinc-300 mx-auto" />
              <p className="text-xs font-semibold text-zinc-700">No requisitions yet</p>
              <p className="text-[11px] text-zinc-500">
                Click <strong>New Requisition</strong> to request funds for scrap buying or expenses.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {rows.map((r) => {
                const st = STATUS_META[r.status] || {
                  label: r.status,
                  cls: 'bg-zinc-100 text-zinc-700 border-zinc-200',
                }
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setDetailRow(r)}
                    className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-zinc-50/70 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-zinc-900">
                          {r.requestNumber}
                        </span>
                        {r.pvNumber ? (
                          <span className="font-mono text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                            {r.pvNumber}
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
                          {categoryLabel(r.category, opts?.categories)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-zinc-900">{r.title}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {formatDateTime(r.createdAt)}
                        {r.status === 'REJECTED' && r.rejectionReason
                          ? ` · Rejected: ${r.rejectionReason}`
                          : r.status === 'PAID' && r.paymentReference
                            ? ` · Ref: ${r.paymentReference}`
                            : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black tabular-nums text-zinc-900">
                        {money(r.approvedAmount || r.requestedAmount)}
                      </p>
                      <p className="text-[10px] text-zinc-400">Tap to track</p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* New Requisition Dialog */}
      <Dialog open={createOpen} onOpenChange={(o) => !o && setCreateOpen(false)}>
        <DialogContent className="max-h-[92vh] w-[min(92vw,28rem)] overflow-y-auto p-4">
          <DialogHeader className="pb-2 border-b border-zinc-100">
            <DialogTitle className="text-sm font-bold">New Payment Requisition</DialogTitle>
            <DialogDescription className="text-[11px]">
              Submit a fund request. Once approved and processed, the money goes directly into your
              wallet.
            </DialogDescription>
          </DialogHeader>
          <form
            className="mt-2.5 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              setFormError('')
              createReq.mutate()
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
                    {(
                      opts?.categories || [{ code: 'SCRAP_PURCHASE', label: 'Scrap purchase' }]
                    ).map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.label}
                      </SelectItem>
                    ))}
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
                placeholder="e.g. Buy 500kg HDPE scrap"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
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

            {formError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                {formError}
              </p>
            ) : null}

            <DialogFooter className="pt-2 border-t border-zinc-100">
              <Button type="button" variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={createReq.isPending} className="gap-1.5">
                <Send className="size-3.5" />
                {createReq.isPending ? 'Submitting…' : 'Submit Requisition'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Tracking Timeline Dialog */}
      <Dialog open={Boolean(detailRow)} onOpenChange={(o) => !o && setDetailRow(null)}>
        <DialogContent className="max-h-[92vh] w-[min(92vw,30rem)] overflow-y-auto p-4">
          <DialogHeader className="pb-2 border-b border-zinc-100">
            <DialogTitle className="text-sm font-bold">
              {detailRow?.requestNumber}
              {detailRow?.pvNumber ? ` · ${detailRow.pvNumber}` : ''}
            </DialogTitle>
            <DialogDescription className="text-[11px]">{detailRow?.title}</DialogDescription>
          </DialogHeader>
          {detailRow ? (
            <div className="mt-2.5 space-y-3 text-xs">
              <div className="flex items-baseline justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
                <span className="text-zinc-500">Amount</span>
                <span className="text-base font-black tabular-nums text-zinc-900">
                  {money(detailRow.approvedAmount || detailRow.requestedAmount)}
                </span>
              </div>

              {detailRow.status === 'REJECTED' && detailRow.rejectionReason ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
                  <p className="font-bold text-[11px]">
                    Rejected by {detailRow.rejectedByName || 'Approver'}
                  </p>
                  <p className="text-[11px] mt-0.5">{detailRow.rejectionReason}</p>
                </div>
              ) : null}

              <ol className="space-y-2">
                {[
                  {
                    label: '1. Requisition Submitted',
                    done: true,
                    actor: detailRow.requesterName,
                    at: detailRow.createdAt,
                    note: detailRow.description,
                  },
                  {
                    label: '2. Admin Approval',
                    done: Boolean(detailRow.adminDecidedAt),
                    actor:
                      detailRow.adminDecidedByName ||
                      (detailRow.assignedAdminName ? `Assigned: ${detailRow.assignedAdminName}` : null),
                    at: detailRow.adminDecidedAt,
                    note: detailRow.adminNote,
                  },
                  {
                    label: '3. Accountant Raises PV',
                    done: Boolean(detailRow.pvRaisedAt),
                    actor: detailRow.pvRaisedByName,
                    at: detailRow.pvRaisedAt,
                    note: detailRow.pvNumber ? `PV: ${detailRow.pvNumber}` : detailRow.pvNote,
                  },
                  {
                    label: '4. Manager Approval',
                    done: Boolean(detailRow.managerDecidedAt),
                    actor:
                      detailRow.managerDecidedByName ||
                      (detailRow.assignedManagerName
                        ? `Assigned: ${detailRow.assignedManagerName}`
                        : null),
                    at: detailRow.managerDecidedAt,
                    note: detailRow.managerNote,
                  },
                  {
                    label: '5. Credited to Your Wallet',
                    done: Boolean(detailRow.paidAt),
                    actor: detailRow.paidByName,
                    at: detailRow.paidAt,
                    note: detailRow.paymentReference ? `Ref: ${detailRow.paymentReference}` : null,
                  },
                ].map((s) => (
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
    </PageLayout>
  )
}
