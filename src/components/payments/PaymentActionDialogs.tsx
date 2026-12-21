import { useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, FileCheck2, Plus, Send, Trash2, Wallet, XCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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
import {
  categoryLabel,
  formatMoneyInput,
  money,
  parseMoneyInput,
  type PaymentOptions,
  type PaymentRecord,
} from '@/lib/paymentFlow'

function apiError(err: unknown, fallback: string) {
  const e = err as { response?: { data?: { err?: string; errors?: Record<string, string> } } }
  return (
    e.response?.data?.err ||
    (e.response?.data?.errors ? Object.values(e.response.data.errors)[0] : null) ||
    fallback
  )
}

export function CreateRequisitionDialog({
  open,
  onClose,
  options,
  currentUserId,
  onDone,
}: {
  open: boolean
  onClose: () => void
  options?: PaymentOptions
  currentUserId?: number
  onDone: (msg: string) => void
}) {
  const categories = options?.categories?.length
    ? options.categories
    : [{ code: 'SCRAP_PURCHASE', label: 'Scrap purchase' }]
  const [category, setCategory] = useState(categories[0].code)
  const [amount, setAmount] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [items, setItems] = useState<RequisitionItemDraft[]>([])
  const [error, setError] = useState('')

  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.amount, 0),
    [items],
  )

  const save = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/payment-vouchers', {
        category: items[0]?.category,
        title: title.trim(),
        requestedAmount: total,
        beneficiaryUserId: currentUserId,
        description: description.trim() || undefined,
        items: items.map((item) => ({ category: item.category, amount: item.amount })),
      })
      return data
    },
    onSuccess: (data) => {
      setAmount('')
      setTitle('')
      setDescription('')
      setItems([])
      setError('')
      onDone(data.message || 'Requisition submitted')
    },
    onError: (err: unknown) => setError(apiError(err, 'Could not submit requisition')),
  })

  const addItem = () => {
    const value = parseMoneyInput(amount)
    if (!category) {
      setError('Select a category')
      return
    }
    if (!(value > 0)) {
      setError('Enter an amount greater than zero')
      return
    }
    setItems((current) => [...current, { category, amount: value }])
    setAmount('')
    setError('')
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[min(96vw,56rem)] max-w-[min(96vw,56rem)] overflow-y-auto p-4 sm:p-5">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-base font-bold">New payment requisition</DialogTitle>
          <DialogDescription className="text-xs">
            Choose a category, enter the amount, and add it to the list. After manager approval, accounts raises a payment voucher.
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            if (title.trim().length < 3) {
              setError('Enter the purpose')
              return
            }
            if (items.length === 0) {
              setError('Add at least one category and amount')
              return
            }
            save.mutate()
          }}
        >
          <div>
            <Label className="text-[11px]">Items</Label>
            <div className="mt-1 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                inputMode="decimal"
                className="h-9 text-xs font-semibold tabular-nums"
                placeholder="Amount (₦)"
                value={amount}
                onChange={(e) => setAmount(formatMoneyInput(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addItem()
                  }
                }}
              />
              <Button type="button" variant="outline" size="sm" className="h-9 gap-1 px-3 text-xs" onClick={addItem}>
                <Plus className="size-3.5" />
                Add
              </Button>
            </div>
            {items.length > 0 ? (
              <div className="mt-2 overflow-x-auto rounded-lg border border-zinc-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="w-10 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {items.map((item, index) => (
                      <tr key={`${item.category}-${index}`}>
                        <td className="px-3 py-2 font-medium text-zinc-900">
                          {categoryLabel(item.category, categories)}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-zinc-900">
                          {money(item.amount)}
                        </td>
                        <td className="px-1 py-1.5">
                          <button
                            type="button"
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-rose-600"
                            onClick={() => setItems((current) => current.filter((_, i) => i !== index))}
                            aria-label="Remove item"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-zinc-200 bg-zinc-50">
                      <td className="px-3 py-2 text-[11px] font-semibold text-zinc-600">Total</td>
                      <td className="px-3 py-2 text-right text-sm font-black tabular-nums text-zinc-950">
                        {money(total)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : null}
          </div>

          <div>
            <Label className="text-[11px]">Purpose</Label>
            <Textarea
              required
              className="mt-1 min-h-[4.5rem] text-xs"
              placeholder="Why these funds are needed…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <Label className="text-[11px]">Details / notes (optional)</Label>
            <Textarea
              className="mt-1 min-h-[3.5rem] text-xs"
              placeholder="Supplier, delivery, or any extra notes…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>
          ) : null}
          <DialogFooter className="pt-2 border-t border-zinc-100">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={save.isPending || total <= 0} className="gap-1.5">
              <Send className="size-3.5" />
              {save.isPending ? 'Submitting…' : 'Submit requisition'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

type RequisitionItemDraft = {
  category: string
  amount: number
}

export function AdminDecisionDialog({
  row,
  options,
  onClose,
  onDone,
}: {
  row: PaymentRecord | null
  options?: PaymentOptions
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const decide = useMutation({
    mutationFn: async (decision: 'APPROVE' | 'REJECT') => {
      const { data } = await api.post(`/payment-vouchers/${row?.id}/admin-decision`, {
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
    onError: (err: unknown) => setError(apiError(err, 'Could not save decision')),
  })

  return (
    <Dialog open={Boolean(row)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[min(96vw,44rem)] max-w-[min(96vw,44rem)] overflow-y-auto p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">Manager review · {row?.requestNumber}</DialogTitle>
          <DialogDescription className="text-[11px]">
            Approve so accounts can raise a payment voucher, or reject with a reason.
          </DialogDescription>
        </DialogHeader>
        {row ? (
          <div className="mt-2.5 space-y-2.5">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs space-y-2">
              <div>
                <p className="text-zinc-500">Purpose</p>
                <p className="mt-0.5 whitespace-pre-wrap font-semibold text-zinc-900">{row.title}</p>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Wallet</span>
                <span className="font-semibold text-zinc-900">{row.beneficiaryName}</span>
              </div>
              {row.description ? (
                <div>
                  <p className="text-zinc-500">Notes</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-zinc-800">{row.description}</p>
                </div>
              ) : null}
              {(row.items && row.items.length > 0 ? row.items : []).length > 0 ? (
                <div className="overflow-x-auto rounded-md border border-zinc-200 bg-white">
                  <table className="w-full min-w-[28rem] text-left text-[11px]">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-2 py-1.5">Category</th>
                        <th className="px-2 py-1.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {row.items.map((item, index) => (
                        <tr key={item.id ?? index}>
                          <td className="px-2 py-1.5 font-medium text-zinc-900">
                            {item.category
                              ? categoryLabel(item.category, options?.categories)
                              : item.description}
                          </td>
                          <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                            {money(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Amount</span>
                <span className="font-black tabular-nums text-zinc-900">{money(row.requestedAmount)}</span>
              </div>
            </div>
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
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>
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
                Approve
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function RaisePvDialog({
  row,
  options,
  onClose,
  onDone,
}: {
  row: PaymentRecord | null
  options?: PaymentOptions
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [approvedAmount, setApprovedAmount] = useState('')
  const [bankAccountId, setBankAccountId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('TRANSFER')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const effectiveAmount =
    approvedAmount || formatMoneyInput(String(row?.approvedAmount ?? row?.requestedAmount ?? ''))
  const effectiveBank =
    bankAccountId ||
    String(row?.bankAccountId || options?.setup?.defaultBankAccountId || options?.bankAccounts?.[0]?.id || '')
  const submit = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/payment-vouchers/${row?.id}/raise-pv`, {
        approvedAmount: parseMoneyInput(effectiveAmount),
        bankAccountId: Number(effectiveBank),
        paymentMethod,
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
    onError: (err: unknown) => setError(apiError(err, 'Could not raise PV')),
  })

  return (
    <Dialog open={Boolean(row)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[min(92vw,28rem)] p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">
            Raise payment voucher · {row?.requestNumber}
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            Confirm the amount and send the voucher to admin for approval.
          </DialogDescription>
        </DialogHeader>
        {row ? (
          <form
            className="mt-2.5 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              setError('')
              submit.mutate()
            }}
          >
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs">
              <p className="font-semibold text-zinc-900">{row.title}</p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Wallet: <strong>{row.beneficiaryName}</strong>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px]">PV amount (₦)</Label>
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
                <Label className="text-[11px]">Payment method</Label>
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
              <Label className="text-[11px]">Bank / cash account</Label>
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
              <Label className="text-[11px]">Accountant note (optional)</Label>
              <Input
                className="mt-1 h-9 text-xs"
                placeholder="Voucher notes…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            {!options?.bankAccounts?.length ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                Add a bank or cash account before raising a payment voucher.
              </p>
            ) : null}
            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>
            ) : null}
            <DialogFooter className="pt-2 border-t border-zinc-100">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submit.isPending || !options?.bankAccounts?.length}
                className="gap-1.5"
              >
                <FileCheck2 className="size-3.5" />
                {submit.isPending ? 'Raising…' : 'Raise PV'}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function AdminPvDecisionDialog({
  row,
  onClose,
  onDone,
}: {
  row: PaymentRecord | null
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const decide = useMutation({
    mutationFn: async (decision: 'APPROVE' | 'RETURN' | 'REJECT') => {
      const { data } = await api.post(`/payment-vouchers/${row?.id}/manager-decision`, {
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
    onError: (err: unknown) => setError(apiError(err, 'Could not save decision')),
  })

  return (
    <Dialog open={Boolean(row)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[min(92vw,26rem)] p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">Admin approval · {row?.pvNumber}</DialogTitle>
          <DialogDescription className="text-[11px]">
            Approving lets the accountant mark this voucher as paid and credit the wallet.
          </DialogDescription>
        </DialogHeader>
        {row ? (
          <div className="mt-2.5 space-y-2.5">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs space-y-1">
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Purpose</span>
                <span className="font-semibold text-zinc-900">{row.title}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Wallet</span>
                <span className="font-semibold text-zinc-900">{row.beneficiaryName}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Amount</span>
                <span className="font-black tabular-nums text-zinc-900">{money(row.approvedAmount)}</span>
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
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>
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
                Return to accountant
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                disabled={decide.isPending}
                onClick={() => decide.mutate('APPROVE')}
              >
                Approve
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function MarkPaidDialog({
  row,
  onClose,
  onDone,
}: {
  row: PaymentRecord | null
  options?: PaymentOptions
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [paymentReference, setPaymentReference] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const effectiveRef = paymentReference || row?.pvNumber || row?.requestNumber || ''

  const pay = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/payment-vouchers/${row?.id}/process-payment`, {
        paymentMethod: row?.paymentMethod || 'TRANSFER',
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
    onError: (err: unknown) => setError(apiError(err, 'Could not mark as paid')),
  })

  return (
    <Dialog open={Boolean(row)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[min(92vw,26rem)] p-4">
        <DialogHeader className="pb-2 border-b border-zinc-100">
          <DialogTitle className="text-sm font-bold">Mark as paid · {row?.pvNumber}</DialogTitle>
          <DialogDescription className="text-[11px]">
            This credits <strong>{row?.beneficiaryName}</strong>&apos;s wallet with{' '}
            <strong>{money(row?.approvedAmount)}</strong>.
          </DialogDescription>
        </DialogHeader>
        {row ? (
          <form
            className="mt-2.5 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              setError('')
              pay.mutate()
            }}
          >
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs flex items-baseline justify-between">
              <span className="font-medium text-emerald-900">Credit {row.beneficiaryName}</span>
              <span className="text-base font-black tabular-nums text-emerald-800">
                {money(row.approvedAmount)}
              </span>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs">
              <p className="text-[11px] text-zinc-500">Bank / cash account</p>
              <p className="mt-0.5 font-semibold text-zinc-900">{row.bankAccountLabel || 'Selected when the PV was raised'}</p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Method: <strong className="text-zinc-700">{row.paymentMethod || 'TRANSFER'}</strong>
              </p>
            </div>
            <div>
              <Label className="text-[11px]">Payment reference</Label>
              <Input
                required
                className="mt-1 h-9 text-xs font-mono"
                value={effectiveRef}
                onChange={(e) => setPaymentReference(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-[11px]">Note (optional)</Label>
              <Input
                className="mt-1 h-9 text-xs"
                placeholder="Transfer reference or note…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>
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
                {pay.isPending ? 'Saving…' : 'Mark as paid'}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
