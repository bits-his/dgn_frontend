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
  firstApprovers?: UserOpt[]
  admins: UserOpt[]
  accountants: UserOpt[]
  managers: UserOpt[]
  staff: UserOpt[]
  bankAccounts: BankOpt[]
  setup: PvSetup
}

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Admin',
  FACTORY_MANAGER: 'Manager',
  MANAGEMENT: 'Management',
  CEO: 'CEO',
  FINANCE_OFFICER: 'Accountant',
}

function roleLabel(code: string) {
  return ROLE_LABEL[code] || code.replace(/_/g, ' ')
}

export function PvApprovalSetupCard() {
  const qc = useQueryClient()
  const [adminApproverId, setAdminApproverId] = useState('')
  const [defaultBankAccountId, setDefaultBankAccountId] = useState('')
  const [savedMsg, setSavedMsg] = useState('')
  const [errMsg, setErrMsg] = useState('')

  const query = useQuery({
    queryKey: ['pv-options'],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/options')
      return data.data as PvOptionsResponse
    },
    staleTime: 0,
    refetchOnMount: 'always',
  })

  useEffect(() => {
    const s = query.data?.setup
    if (!s) return
    setAdminApproverId(s.adminApproverId ? String(s.adminApproverId) : '')
    setDefaultBankAccountId(s.defaultBankAccountId ? String(s.defaultBankAccountId) : '')
  }, [query.data?.setup])

  const save = useMutation({
    mutationFn: async () => {
      const { data } = await api.put('/payment-vouchers/setup', {
        adminApproverId: adminApproverId ? Number(adminApproverId) : null,
        accountantUserId: null,
        managerApproverId: null,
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
  const firstApprovers = opts?.firstApprovers?.length ? opts.firstApprovers : opts?.managers || []
  const allUsers = opts?.staff || []
  const nameOf = (idStr: string, fallback: string) =>
    allUsers.find((u) => String(u.id) === idStr)?.name || fallback

  return (
    <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
          <ShieldCheck className="size-4 text-emerald-600" />
          Payment approval setup
        </h3>
        <p className="mt-0.5 text-xs text-zinc-500">
          First approval can be any Manager, or one named Manager. Raising and paying a voucher is
          for the Accountant role. Admin approval is for the Admin role.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] text-zinc-700">
        <span className="font-semibold text-zinc-900">Staff requisition</span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-900">
          1. Manager: {nameOf(adminApproverId, 'Any manager')}
        </span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-900">
          2. Accountant
        </span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-900">
          3. Admin
        </span>
        <ArrowRight className="size-3 text-zinc-400" />
        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-900">
          4. Pay to wallet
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-amber-100 bg-amber-50/40 p-3">
          <Label className="text-xs font-semibold text-zinc-800">1. Manager — first approval</Label>
          <p className="mb-2 mt-1 text-[11px] text-zinc-500">
            Users with the Manager role approve or reject payment requisitions. They will see these
            requests under Needs my action.
          </p>
          <Select
            value={adminApproverId || 'any'}
            onValueChange={(v) => setAdminApproverId(v === 'any' ? '' : v)}
          >
            <SelectTrigger className="h-9 bg-white text-xs">
              <SelectValue placeholder="Any manager" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any manager (role-based)</SelectItem>
              {firstApprovers.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.name} · {roleLabel(u.roleCode)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {firstApprovers.filter((u) => u.roleCode === 'FACTORY_MANAGER').length === 0 ? (
            <p className="mt-2 text-[11px] text-amber-800">
              No Manager role user yet. Set a staff member’s role to Manager so they can approve.
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-sky-100 bg-sky-50/40 p-3">
          <Label className="text-xs font-semibold text-zinc-800">2. Accountant — raise PV and pay</Label>
          <p className="mt-1 text-[11px] text-zinc-500">
            After manager approval, every Accountant sees the request and can raise the payment
            voucher. The accountant marks it paid into the wallet.
          </p>
        </div>

        <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3">
          <Label className="text-xs font-semibold text-zinc-800">3. Admin — payment voucher approval</Label>
          <p className="mt-1 text-[11px] text-zinc-500">
            After the voucher is raised, every user with the Admin role sees it and can approve it.
            There is no named admin approver.
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
          <Label className="text-xs font-semibold text-zinc-800">Default bank / cash account</Label>
          <p className="mb-2 mt-1 text-[11px] text-zinc-500">
            Pre-selected when accounts raises a payment voucher.
          </p>
          <Select
            value={defaultBankAccountId || 'none'}
            onValueChange={(v) => setDefaultBankAccountId(v === 'none' ? '' : v)}
          >
            <SelectTrigger className="h-9 bg-white text-xs">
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

      <div className="flex justify-end border-t border-zinc-100 pt-3">
        <Button type="button" size="sm" disabled={save.isPending || query.isLoading} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : 'Save approval setup'}
        </Button>
      </div>
    </div>
  )
}
