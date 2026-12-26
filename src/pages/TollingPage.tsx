import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Eye, Plus, Recycle } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAuthStore } from '@/stores/auth-store'

type OrgRef = { id: number; name: string; slug: string; factoryType: string }

type TollingJob = {
  id: number
  jobNumber: string
  status: string
  ownerOrgId: number
  processorOrgId: number
  ownerOrg?: OrgRef
  processorOrg?: OrgRef
  materialLabel?: string | null
  colorCode?: string | null
  inputSentKg: number | string
  inputReceivedKg?: number | string | null
  outputPelletKg?: number | string | null
  wasteKg?: number | string | null
  feeBasis: 'PER_OUTPUT_KG' | 'PER_INPUT_KG' | string
  feeRatePerKg: number | string
  extraFlatFee: number | string
  totalFee: number | string
  paidAmount: number | string
  paymentStatus: string
}

function money(val: number | string) {
  return `₦${Number(val || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

export function TollingPage() {
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const activeOrgId = user?.organization?.id

  const [showNew, setShowNew] = useState(false)
  const [viewing, setViewing] = useState<TollingJob | null>(null)
  const [completing, setCompleting] = useState<TollingJob | null>(null)
  const [outKg, setOutKg] = useState('')
  const [feeBasis, setFeeBasis] = useState<'PER_OUTPUT_KG' | 'PER_INPUT_KG'>('PER_OUTPUT_KG')
  const [feeRate, setFeeRate] = useState('')
  const [extraFee, setExtraFee] = useState('0')
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    processorOrgId: '',
    materialLabel: 'Washed / sieved scrap',
    colorCode: '',
    inputSentKg: '',
    feeBasis: 'PER_OUTPUT_KG',
    feeRatePerKg: '',
    extraFlatFee: '0',
    notes: '',
  })

  const sisters = useQuery({
    queryKey: ['ic-sisters'],
    queryFn: async () => {
      const { data } = await api.get('/inter-company/sisters')
      return (data.data || []) as OrgRef[]
    },
  })

  const jobs = useQuery({
    queryKey: ['tolling-jobs'],
    queryFn: async () => {
      const { data } = await api.get('/tolling/jobs')
      return (data.data || []) as TollingJob[]
    },
  })

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['tolling-jobs'] }),
      qc.invalidateQueries({ queryKey: ['ic-ledger'] }),
    ])
  }

  const createJob = useMutation({
    mutationFn: async () => {
      await api.post('/tolling/jobs', {
        ...form,
        processorOrgId: Number(form.processorOrgId),
        inputSentKg: Number(form.inputSentKg),
        feeRatePerKg: Number(form.feeRatePerKg || 0),
        extraFlatFee: Number(form.extraFlatFee || 0),
      })
    },
    onSuccess: async () => {
      setShowNew(false)
      setError('')
      setForm({ processorOrgId: '', materialLabel: 'Washed / sieved scrap', colorCode: '', inputSentKg: '', feeBasis: 'PER_OUTPUT_KG', feeRatePerKg: '', extraFlatFee: '0', notes: '' })
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not create tolling job.')
    },
  })

  const receiveJob = useMutation({
    mutationFn: async (job: TollingJob) => {
      await api.post(`/tolling/jobs/${job.id}/receive`, { inputReceivedKg: Number(job.inputSentKg) })
    },
    onSuccess: refresh,
  })

  const completeJob = useMutation({
    mutationFn: async () => {
      if (!completing) return
      await api.post(`/tolling/jobs/${completing.id}/complete`, {
        outputPelletKg: Number(outKg),
        feeBasis,
        feeRatePerKg: Number(feeRate || 0),
        extraFlatFee: Number(extraFee || 0),
      })
    },
    onSuccess: async () => {
      setCompleting(null)
      setOutKg('')
      setError('')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not complete job.')
    },
  })

  const confirmReturn = useMutation({
    mutationFn: async (id: number) => {
      await api.post(`/tolling/jobs/${id}/confirm-return`)
    },
    onSuccess: refresh,
  })

  const processorOptions = (sisters.data || []).filter((s) => s.id !== activeOrgId)

  return (
    <PageLayout
      title="Recycling jobs"
      description={
        (sisters.data || []).length > 0
          ? 'Recycle material for sub-factories or outside customers — track input, output, waste, fees, and handover.'
          : 'Recycle material for outside customers — track input, output, waste, fees, and handover.'
      }
      actions={
        user?.organization?.factoryType !== 'GROUP' ? (
          <Button size="sm" onClick={() => { setError(''); setShowNew((v) => !v) }}>
            <Plus className="mr-1.5 size-3.5" />
            New recycling job
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        {showNew && (
          <form
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
            onSubmit={(e) => {
              e.preventDefault()
              createJob.mutate()
            }}
          >
            <h2 className="text-sm font-semibold">Send washed/sieved scrap for pelletizing</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Recycling factory</Label>
                <Select value={form.processorOrgId} onValueChange={(v) => setForm((s) => ({ ...s, processorOrgId: v }))}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose factory" /></SelectTrigger>
                  <SelectContent>
                    {processorOptions.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sent weight (kg)</Label>
                <Input type="number" step="any" required value={form.inputSentKg} onChange={(e) => setForm((s) => ({ ...s, inputSentKg: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fee basis</Label>
                <Select value={form.feeBasis} onValueChange={(v) => setForm((s) => ({ ...s, feeBasis: v }))}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PER_OUTPUT_KG">Per output pellet kg</SelectItem>
                    <SelectItem value="PER_INPUT_KG">Per input washed kg</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fee rate / kg (₦)</Label>
                <Input type="number" step="any" value={form.feeRatePerKg} onChange={(e) => setForm((s) => ({ ...s, feeRatePerKg: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Extra flat fee (₦)</Label>
                <Input type="number" step="any" value={form.extraFlatFee} onChange={(e) => setForm((s) => ({ ...s, extraFlatFee: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Color (optional)</Label>
                <Input value={form.colorCode} onChange={(e) => setForm((s) => ({ ...s, colorCode: e.target.value }))} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Material label</Label>
                <Input value={form.materialLabel} onChange={(e) => setForm((s) => ({ ...s, materialLabel: e.target.value }))} />
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={createJob.isPending}>
                {createJob.isPending ? 'Sending…' : 'Send tolling job'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowNew(false)}>Cancel</Button>
            </div>
          </form>
        )}

        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Job</th>
                <th className="px-3 py-2.5">Owner → Processor</th>
                <th className="px-3 py-2.5">Input kg</th>
                <th className="px-3 py-2.5">Output pellets</th>
                <th className="px-3 py-2.5">Service fee</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(jobs.data || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                    <Recycle className="mx-auto mb-1 size-6 text-slate-300" />
                    No tolling jobs yet.
                  </td>
                </tr>
              ) : (
                (jobs.data || []).map((j) => {
                  const isProcessor = j.processorOrgId === activeOrgId || user?.isPlatformAdmin
                  const isOwner = j.ownerOrgId === activeOrgId || user?.isPlatformAdmin
                  return (
                    <tr key={j.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{j.jobNumber}</td>
                      <td className="px-3 py-2.5">
                        {j.ownerOrg?.name || `#${j.ownerOrgId}`} → {j.processorOrg?.name || `#${j.processorOrgId}`}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{Number(j.inputSentKg).toLocaleString()} kg</td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {j.outputPelletKg != null ? `${Number(j.outputPelletKg).toLocaleString()} kg` : '—'}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        <div className="font-semibold">{money(j.totalFee)}</div>
                        <div className="text-[10px] text-slate-500">{j.feeBasis === 'PER_INPUT_KG' ? 'per input kg' : 'per output kg'}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          j.status === 'RETURNED' ? 'bg-emerald-50 text-emerald-700'
                            : j.status === 'COMPLETED' ? 'bg-sky-50 text-sky-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}>
                          {j.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={() => setViewing(j)}>
                            <Eye className="size-3" /> View
                          </Button>
                          {j.status === 'SENT' && isProcessor && (
                            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => receiveJob.mutate(j)}>
                              Receive
                            </Button>
                          )}
                          {(j.status === 'SENT' || j.status === 'RECEIVED') && isProcessor && (
                            <Button
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setCompleting(j)
                                setOutKg('')
                                setFeeBasis(j.feeBasis === 'PER_INPUT_KG' ? 'PER_INPUT_KG' : 'PER_OUTPUT_KG')
                                setFeeRate(String(j.feeRatePerKg || 0))
                                setExtraFee(String(j.extraFlatFee || 0))
                              }}
                            >
                              Complete
                            </Button>
                          )}
                          {j.status === 'COMPLETED' && isOwner && (
                            <Button size="sm" className="h-7 px-2 text-xs" onClick={() => confirmReturn.mutate(j.id)}>
                              <CheckCircle2 className="mr-1 size-3" /> Confirm return
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </section>

        {/* View job invoice / receipt modal */}
        <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
          <DialogContent className="sm:max-w-md">
            {viewing ? (() => {
              const total = Number(viewing.totalFee || 0)
              const paid = Number(viewing.paidAmount || 0)
              const due = Math.max(0, +(total - paid).toFixed(2))
              const payLabel =
                viewing.paymentStatus === 'PAID'
                  ? 'Paid'
                  : viewing.paymentStatus === 'PARTIAL'
                    ? 'Partial'
                    : 'Credit'
              return (
                <>
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 font-mono text-base">
                      {viewing.jobNumber}
                      <span
                        className={`rounded-full border px-2 py-0.5 font-sans text-[10px] font-semibold ${
                          viewing.paymentStatus === 'PAID'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : viewing.paymentStatus === 'PARTIAL'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {payLabel}
                      </span>
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      {viewing.ownerOrg?.name || `#${viewing.ownerOrgId}`} →{' '}
                      {viewing.processorOrg?.name || `#${viewing.processorOrgId}`}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-3 gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-center">
                      <div>
                        <p className="text-[10px] text-zinc-500">Input</p>
                        <p className="font-mono font-bold text-zinc-900">
                          {Number(viewing.inputReceivedKg ?? viewing.inputSentKg ?? 0).toLocaleString()} kg
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500">Output</p>
                        <p className="font-mono font-bold text-emerald-700">
                          {viewing.outputPelletKg != null ? `${Number(viewing.outputPelletKg).toLocaleString()} kg` : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500">Waste</p>
                        <p className="font-mono font-bold text-zinc-700">
                          {viewing.wasteKg != null ? `${Number(viewing.wasteKg).toLocaleString()} kg` : '—'}
                        </p>
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-200 px-3 py-2.5 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Fee rate ({viewing.feeBasis === 'PER_INPUT_KG' ? 'per input kg' : 'per output kg'})</span>
                        <span className="font-mono">{money(viewing.feeRatePerKg)}/kg</span>
                      </div>
                      {Number(viewing.extraFlatFee || 0) > 0 && (
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Flat extra fee</span>
                          <span className="font-mono">{money(viewing.extraFlatFee)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-zinc-100 pt-1 font-semibold">
                        <span>Total service fee</span>
                        <span className="font-mono">{money(total)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Paid</span>
                        <span className="font-mono text-emerald-700">{money(paid)}</span>
                      </div>
                      {due > 0.01 && (
                        <div className="flex justify-between border-t border-zinc-100 pt-1 font-semibold">
                          <span>Balance due</span>
                          <span className="font-mono text-rose-700">{money(due)}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setViewing(null)}>Close</Button>
                    </div>
                  </div>
                </>
              )
            })() : null}
          </DialogContent>
        </Dialog>

        {completing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-sm space-y-3 rounded-xl bg-white p-5 shadow-xl">
              <h3 className="text-sm font-semibold">Complete tolling job · {completing.jobNumber}</h3>
              <div className="space-y-1">
                <Label className="text-xs">Output pellets produced (kg)</Label>
                <Input type="number" step="any" value={outKg} onChange={(e) => setOutKg(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fee basis</Label>
                <Select value={feeBasis} onValueChange={(v) => setFeeBasis(v as 'PER_OUTPUT_KG' | 'PER_INPUT_KG')}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PER_OUTPUT_KG">Per output pellet kg</SelectItem>
                    <SelectItem value="PER_INPUT_KG">Per input washed kg</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Rate / kg (₦)</Label>
                  <Input type="number" step="any" value={feeRate} onChange={(e) => setFeeRate(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Extra flat fee (₦)</Label>
                  <Input type="number" step="any" value={extraFee} onChange={(e) => setExtraFee(e.target.value)} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setCompleting(null)}>Cancel</Button>
                <Button size="sm" disabled={completeJob.isPending} onClick={() => completeJob.mutate()}>
                  {completeJob.isPending ? 'Saving…' : 'Complete job'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageLayout>
  )
}
