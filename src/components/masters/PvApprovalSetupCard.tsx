import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type UserOpt = { id: number; name: string; username: string; roleCode: string }
type BankOpt = { id: number; label: string }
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
type PvOptionsResponse = {
  admins: UserOpt[]
  accountants: UserOpt[]
  managers: UserOpt[]
  staff: UserOpt[]
  bankAccounts: BankOpt[]
  setup: PvSetup
}

export function PvApprovalSetupCard() {
  const qc = useQueryClient()
  const [adminApproverId, setAdminApproverId] = useState('')
  const [accountantUserId, setAccountantUserId] = useState('')
  const [managerApproverId, setManagerApproverId] = useState('')
  const [defaultBankAccountId, setDefaultBankAccountId] = useState('')
  const [savedMsg, setSavedMsg] = useState('')
  const [errMsg, setErrMsg] = useState('')

  const query = useQuery({
    queryKey: ['pv-options'],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/options')
      return data.data as PvOptionsResponse
    },
  })

  useEffect(() => {
    const s = query.data?.setup
    if (!s) return
    setAdminApproverId(s.adminApproverId ? String(s.adminApproverId) : '')
    setAccountantUserId(s.accountantUserId ? String(s.accountantUserId) : '')
    setManagerApproverId(s.managerApproverId ? String(s.managerApproverId) : '')
    setDefaultBankAccountId(s.defaultBankAccountId ? String(s.defaultBankAccountId) : '')
  }, [query.data?.setup])

  const save = useMutation({
    mutationFn: async () => {
      const { data } = await api.put('/payment-vouchers/setup', {
        adminApproverId: adminApproverId ? Number(adminApproverId) : null,
        accountantUserId: accountantUserId ? Number(accountantUserId) : null,
        managerApproverId: managerApproverId ? Number(managerApproverId) : null,
        defaultBankAccountId: defaultBankAccountId ? Number(defaultBankAccountId) : null,
      })
      return data
    },
    onSuccess: async (data) => {
      setErrMsg('')
      setSavedMsg(data.message || 'Payment approval setup saved')
      await qc.invalidateQueries({ queryKey: ['pv-options'] })
    },
    onError: (err: unknown) => {
      setSavedMsg('')
      const e = err as { response?: { data?: { err?: string } } }
      setErrMsg(e.response?.data?.err || 'Could not save setup')
    },
  })

  const opts = query.data
  const allUsers = opts?.staff || []
  const nameOf = (idStr: string) =>
    allUsers.find((u) => String(u.id) === idStr)?.name || 'Not assigned'

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
            <ShieldCheck className="size-4 text-emerald-600" />
            Payment Requisition &amp; PV Approval Chain
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Configure who approves Payment Requisitions, who raises Payment Vouchers (PV), who gives
            final Manager approval, and which bank account is pre-selected.
          </p>
        </div>
      </div>

      {/* Visual workflow preview */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] text-zinc-700">
        <span className="font-semibold text-zinc-900">Staff Requisition</span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 font-semibold text-amber-900">
          1. Admin: {nameOf(adminApproverId)}
        </span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 font-semibold text-sky-900">
          2. Accountant (PV): {nameOf(accountantUserId)}
        </span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 font-semibold text-indigo-900">
          3. Manager: {nameOf(managerApproverId)}
        </span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-semibold text-emerald-900">
          4. Pay → Wallet
        </span>
      </div>

      {savedMsg ? (
        <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="size-3.5 shrink-0" />
          {savedMsg}
        </div>
      ) : null}
      {errMsg ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {errMsg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs font-semibold text-zinc-700">
            1st Approver — Requisition Admin
          </Label>
          <p className="text-[11px] text-zinc-500 mb-1">
            Approves or rejects Payment Requisitions raised by staff.
          </p>
          <Select
            value={adminApproverId || 'none'}
            onValueChange={(v) => setAdminApproverId(v === 'none' ? '' : v)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Select Admin approver" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Not assigned</SelectItem>
              {(opts?.admins?.length ? opts.admins : allUsers).map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.name} ({u.roleCode})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs font-semibold text-zinc-700">
            Accountant — Raises PV &amp; Processes Payment
          </Label>
          <p className="text-[11px] text-zinc-500 mb-1">
            Raises PV from approved requisitions and credits wallets after Manager approval.
          </p>
          <Select
            value={accountantUserId || 'none'}
            onValueChange={(v) => setAccountantUserId(v === 'none' ? '' : v)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Any Accountant / Finance Officer" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Any Accountant (role-based)</SelectItem>
              {(opts?.accountants?.length ? opts.accountants : allUsers).map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.name} ({u.roleCode})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs font-semibold text-zinc-700">
            2nd Approver — Manager (Final PV Approval)
          </Label>
          <p className="text-[11px] text-zinc-500 mb-1">
            Approves raised PVs before the Accountant is notified to pay.
          </p>
          <Select
            value={managerApproverId || 'none'}
            onValueChange={(v) => setManagerApproverId(v === 'none' ? '' : v)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Select Manager approver" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Not assigned</SelectItem>
              {(opts?.managers?.length ? opts.managers : allUsers).map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.name} ({u.roleCode})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs font-semibold text-zinc-700">
            Default Bank / Cash Account (optional)
          </Label>
          <p className="text-[11px] text-zinc-500 mb-1">
            Pre-selected when the Accountant raises a PV.
          </p>
          <Select
            value={defaultBankAccountId || 'none'}
            onValueChange={(v) => setDefaultBankAccountId(v === 'none' ? '' : v)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="No default account" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No default</SelectItem>
              {(opts?.bankAccounts || []).map((b) => (
                <SelectItem key={b.id} value={String(b.id)}>
                  {b.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-zinc-100">
        <Button
          type="button"
          size="sm"
          disabled={save.isPending || query.isLoading}
          onClick={() => save.mutate()}
        >
          {save.isPending ? 'Saving…' : 'Save Approval Setup'}
        </Button>
      </div>
    </div>
  )
}
