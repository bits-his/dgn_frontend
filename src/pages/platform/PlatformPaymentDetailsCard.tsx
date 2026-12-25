import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { BillingProfile } from './types'

const EMPTY: BillingProfile = {
  companyName: 'Factory Manager',
  tagline: 'Factory Operations & Management Platform',
  email: '',
  phone: '',
  address: '',
  bankName: '',
  accountName: '',
  accountNumber: '',
  paymentNote: 'Please use the invoice number as your transfer reference.',
}

export function PlatformPaymentDetailsCard() {
  const qc = useQueryClient()
  const [form, setForm] = useState<BillingProfile>(EMPTY)
  const [savedMsg, setSavedMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const profileQuery = useQuery({
    queryKey: ['platform-billing-profile'],
    queryFn: async () => {
      const { data } = await api.get('/platform/billing-profile')
      return (data.data || EMPTY) as BillingProfile
    },
  })

  useEffect(() => {
    if (profileQuery.data) {
      setForm({ ...EMPTY, ...profileQuery.data })
    }
  }, [profileQuery.data])

  const save = useMutation({
    mutationFn: async () => {
      const { data } = await api.put('/platform/billing-profile', form)
      return data.data as BillingProfile
    },
    onSuccess: async () => {
      setErrorMsg('')
      setSavedMsg('Saved — invoices now show these details.')
      await qc.invalidateQueries({ queryKey: ['platform-billing-profile'] })
      await qc.invalidateQueries({ queryKey: ['platform-invoice'] })
    },
    onError: (err: unknown) => {
      setSavedMsg('')
      setErrorMsg(
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
          'Could not save payment details.',
      )
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSavedMsg('')
    setErrorMsg('')
    save.mutate()
  }

  return (
    <form
      onSubmit={onSubmit}
      className="max-w-2xl space-y-4 rounded-xl border border-[var(--line)] bg-white p-4 sm:p-5"
    >
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">Invoice &amp; bank details</h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          Shown on every platform invoice (view, print, and inside each factory&apos;s Billing page).
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <Label className="text-xs font-medium">Business / brand name</Label>
          <Input
            value={form.companyName}
            onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
            placeholder="Factory Manager"
          />
        </label>
        <label className="space-y-1">
          <Label className="text-xs font-medium">Tagline</Label>
          <Input
            value={form.tagline || ''}
            onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
            placeholder="Factory Operations & Management Platform"
          />
        </label>
        <label className="space-y-1">
          <Label className="text-xs font-medium">Email</Label>
          <Input
            type="email"
            value={form.email || ''}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="billing@company.com"
          />
        </label>
        <label className="space-y-1">
          <Label className="text-xs font-medium">Phone</Label>
          <Input
            value={form.phone || ''}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            placeholder="+234 ..."
          />
        </label>
        <label className="space-y-1 sm:col-span-2">
          <Label className="text-xs font-medium">Address</Label>
          <Input
            value={form.address || ''}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            placeholder="Office address"
          />
        </label>
      </div>

      <div className="border-t border-zinc-100 pt-4">
        <p className="text-xs font-semibold text-zinc-900 mb-3">Bank account for transfers</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <Label className="text-xs font-medium">Bank name</Label>
            <Input
              value={form.bankName || ''}
              onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
              placeholder="e.g. GTBank / Access"
            />
          </label>
          <label className="space-y-1">
            <Label className="text-xs font-medium">Account name</Label>
            <Input
              value={form.accountName || ''}
              onChange={(e) => setForm((f) => ({ ...f, accountName: e.target.value }))}
              placeholder="Company Ltd"
            />
          </label>
          <label className="space-y-1">
            <Label className="text-xs font-medium">Account number</Label>
            <Input
              value={form.accountNumber || ''}
              onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))}
              placeholder="0123456789"
              className="font-mono"
            />
          </label>
          <label className="space-y-1 sm:col-span-3">
            <Label className="text-xs font-medium">Payment note</Label>
            <Input
              value={form.paymentNote || ''}
              onChange={(e) => setForm((f) => ({ ...f, paymentNote: e.target.value }))}
              placeholder="Please use the invoice number as your transfer reference."
            />
          </label>
        </div>
      </div>

      {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
      {savedMsg && <p className="text-xs font-medium text-emerald-700">{savedMsg}</p>}

      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={save.isPending || profileQuery.isLoading}>
          {save.isPending ? 'Saving…' : 'Save payment details'}
        </Button>
      </div>
    </form>
  )
}
