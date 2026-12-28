import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Eye, Plus, Printer, Recycle, Send, Trash2 } from 'lucide-react'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { SORT_COLORS } from '@/lib/sortColors'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ColorCombobox } from '@/components/ui/color-combobox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAuthStore } from '@/stores/auth-store'
import { cn } from '@/lib/utils'

type OrgRef = { id: number; name: string; slug: string; factoryType: string }
type CustomerRef = { id: number; name: string; phone?: string | null; code?: string | null }
type ColorLine = { color: string; inputKg: number; outputKg?: number | null; wasteKg?: number | null }

type TollingJob = {
  id: number
  jobNumber: string
  status: string
  clientType?: 'CUSTOMER' | 'SISTER_FACTORY' | string
  ownerOrgId?: number | null
  customerId?: number | null
  clientName?: string | null
  clientPhone?: string | null
  processorOrgId: number
  ownerOrg?: OrgRef | null
  processorOrg?: OrgRef | null
  customer?: CustomerRef | null
  materialLabel?: string | null
  colorCode?: string | null
  colorLines?: ColorLine[]
  inputSentKg: number | string
  inputReceivedKg?: number | string | null
  outputPelletKg?: number | string | null
  wasteKg?: number | string | null
  wasteDisposition?: 'RETURNED' | 'RETAINED' | string | null
  machineName?: string | null
  operatorName?: string | null
  teamName?: string | null
  handoverTo?: string | null
  handoverOrderId?: number | null
  completedAt?: string | null
  createdAt?: string | null
  feeBasis: 'PER_OUTPUT_KG' | 'PER_INPUT_KG' | string
  feeRatePerKg: number | string
  extraFlatFee: number | string
  totalFee: number | string
  paidAmount: number | string
  paymentStatus: string
  notes?: string | null
}

type DraftColorLine = { color: string; inputKg: string }
type CompleteColorLine = { color: string; inputKg: number; outputKg: string; wasteKg: string }

function colorLabel(code: string) {
  return SORT_COLORS.find((c) => c.code === code)?.name || code
}

function clientDisplay(job: TollingJob) {
  if (job.clientName) return job.clientName
  if (job.customer?.name) return job.customer.name
  if (job.ownerOrg?.name) return job.ownerOrg.name
  return 'Client'
}

export function TollingPage() {
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const activeOrgId = user?.organization?.id

  const [tab, setTab] = useState<'ALL' | 'RECEIVED' | 'COMPLETED' | 'RETURNED' | 'UNPAID'>('ALL')
  const [showNew, setShowNew] = useState(false)
  const [viewing, setViewing] = useState<TollingJob | null>(null)
  const [completing, setCompleting] = useState<TollingJob | null>(null)
  const [error, setError] = useState('')

  // New job state (outside customers only)
  const [customerId, setCustomerId] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [materialLabel, setMaterialLabel] = useState('Washed / scrap plastic')
  const [feeBasis, setFeeBasis] = useState<'PER_OUTPUT_KG' | 'PER_INPUT_KG'>('PER_OUTPUT_KG')
  const [feeRatePerKg, setFeeRatePerKg] = useState('')
  const [extraFlatFee, setExtraFlatFee] = useState('0')
  const [notes, setNotes] = useState('')
  const [newLines, setNewLines] = useState<DraftColorLine[]>([
    { color: '', inputKg: '' },
  ])

  // Complete modal state
  const [completeLines, setCompleteLines] = useState<CompleteColorLine[]>([])
  const [cFeeBasis, setCFeeBasis] = useState<'PER_OUTPUT_KG' | 'PER_INPUT_KG'>('PER_OUTPUT_KG')
  const [cFeeRate, setCFeeRate] = useState('')
  const [cExtraFee, setCExtraFee] = useState('0')
  const [cWasteDisp, setCWasteDisp] = useState<'RETAINED' | 'RETURNED'>('RETAINED')
  const [cMachine, setCMachine] = useState('')
  const [cOperator, setCOperator] = useState('')
  const [cPaidAmount, setCPaidAmount] = useState('')

  // View modal payment & handover state
  const [payAmount, setPayAmount] = useState('')
  const [payError, setPayError] = useState('')
  const [handoverTo, setHandoverTo] = useState('')
  const [handoverWasteDisp, setHandoverWasteDisp] = useState<'RETAINED' | 'RETURNED'>('RETAINED')

  const customers = useQuery({
    queryKey: ['tolling-customers'],
    queryFn: async () => {
      const { data } = await api.get('/distributors')
      return (data.data || []) as CustomerRef[]
    },
  })

  const jobs = useQuery({
    queryKey: ['tolling-jobs'],
    queryFn: async () => {
      const { data } = await api.get('/tolling/jobs')
      return (data.data || []) as TollingJob[]
    },
  })

  const machinesQuery = useQuery({
    queryKey: ['tolling-machines'],
    queryFn: async () => {
      const { data } = await api.get('/machines')
      return (data.data || []) as Array<{
        id: number
        name: string
        code?: string | null
        machineType?: string | null
      }>
    },
  })

  const recycleMachines = (() => {
    const all = machinesQuery.data || []
    const filtered = all.filter((m) =>
      /recycl|pellet|extru|granul/i.test(String(m.machineType || m.name || '')),
    )
    return filtered.length > 0 ? filtered : all
  })()

  const labourQuery = useQuery({
    queryKey: ['tolling-labour'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      const ops = (Array.isArray(data?.data) ? data.data : []) as Array<{
        id: number
        name?: string
        firstname?: string
        lastname?: string
      }>
      const teams = (Array.isArray(data?.teams) ? data.teams : []) as Array<{
        id: number
        name: string
      }>
      return {
        operators: ops
          .map((o) => (o.name || `${o.firstname || ''} ${o.lastname || ''}`.trim()))
          .filter(Boolean),
        teams: teams.map((t) => t.name).filter(Boolean),
      }
    },
  })

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['tolling-jobs'] }),
      qc.invalidateQueries({ queryKey: ['ic-ledger'] }),
      qc.invalidateQueries({ queryKey: ['group-orders'] }),
    ])
  }

  const receiveSisterJob = useMutation({
    mutationFn: async (job: TollingJob) => {
      await api.post(`/tolling/jobs/${job.id}/receive`, {
        inputReceivedKg: Number(job.inputSentKg || 0),
      })
    },
    onSuccess: refresh,
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not receive job.')
    },
  })

  const createJob = useMutation({
    mutationFn: async () => {
      const colorLines = newLines
        .map((l) => ({ color: l.color || 'MIXED', inputKg: Number(l.inputKg || 0) }))
        .filter((l) => l.inputKg > 0)
      await api.post('/tolling/jobs', {
        clientType: 'CUSTOMER',
        customerId: customerId && customerId !== 'walkin' ? Number(customerId) : undefined,
        clientName: clientName.trim() || undefined,
        clientPhone: clientPhone.trim() || undefined,
        materialLabel,
        feeBasis,
        feeRatePerKg: Number(feeRatePerKg || 0),
        extraFlatFee: Number(extraFlatFee || 0),
        notes,
        colorLines,
      })
    },
    onSuccess: async () => {
      setShowNew(false)
      setError('')
      setCustomerId('')
      setClientName('')
      setClientPhone('')
      setFeeRatePerKg('')
      setExtraFlatFee('0')
      setNotes('')
      setNewLines([{ color: '', inputKg: '' }])
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not receive recycling job.')
    },
  })

  const completeJob = useMutation({
    mutationFn: async () => {
      if (!completing) return
      const payloadLines = completeLines.map((l) => ({
        color: l.color,
        inputKg: l.inputKg,
        outputKg: Number(l.outputKg || 0),
        wasteKg: Number(l.wasteKg || 0),
      }))
      const { data } = await api.post(`/tolling/jobs/${completing.id}/complete`, {
        colorLines: payloadLines,
        feeBasis: cFeeBasis,
        feeRatePerKg: Number(cFeeRate || 0),
        extraFlatFee: Number(cExtraFee || 0),
        wasteDisposition: cWasteDisp,
        machineName: cMachine && cMachine !== '__none__' ? cMachine.trim() : undefined,
        operatorName: cOperator.trim() || undefined,
        paidAmount: cPaidAmount !== '' ? Number(cPaidAmount || 0) : undefined,
      })
      return data.data as TollingJob
    },
    onSuccess: async (updated) => {
      setCompleting(null)
      setError('')
      if (updated) setViewing(updated)
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not complete job.')
    },
  })

  const recordPayment = useMutation({
    mutationFn: async ({ id, amount }: { id: number; amount: number }) => {
      const { data } = await api.post(`/tolling/jobs/${id}/pay`, { amount })
      return data.data as TollingJob
    },
    onSuccess: async (updated) => {
      setPayAmount('')
      setPayError('')
      setViewing(updated)
      await refresh()
    },
    onError: (err: unknown) => {
      setPayError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not record payment.')
    },
  })

  const handoverJob = useMutation({
    mutationFn: async ({
      id,
      sendToFactoryOrder,
    }: {
      id: number
      sendToFactoryOrder: boolean
    }) => {
      const { data } = await api.post(`/tolling/jobs/${id}/handover`, {
        sendToFactoryOrder,
        handoverTo: handoverTo.trim() || undefined,
        wasteDisposition: handoverWasteDisp,
      })
      return data.data as TollingJob
    },
    onSuccess: async (updated) => {
      setError('')
      setViewing(updated)
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not hand over job.')
    },
  })

  const openComplete = (job: TollingJob) => {
    const existing = Array.isArray(job.colorLines) && job.colorLines.length
      ? job.colorLines
      : [{ color: job.colorCode || 'MIXED', inputKg: Number(job.inputReceivedKg ?? job.inputSentKg ?? 0) }]
    setCompleteLines(
      existing.map((l) => ({
        color: l.color,
        inputKg: Number(l.inputKg || 0),
        outputKg: l.outputKg != null ? String(l.outputKg) : '',
        wasteKg: l.wasteKg != null ? String(l.wasteKg) : '0',
      })),
    )
    setCFeeBasis(job.feeBasis === 'PER_INPUT_KG' ? 'PER_INPUT_KG' : 'PER_OUTPUT_KG')
    setCFeeRate(String(job.feeRatePerKg || 0))
    setCExtraFee(String(job.extraFlatFee || 0))
    setCWasteDisp(job.wasteDisposition === 'RETURNED' ? 'RETURNED' : 'RETAINED')
    setCMachine(job.machineName || '')
    setCOperator(job.operatorName || '')
    setCPaidAmount(Number(job.paidAmount || 0) > 0 ? String(job.paidAmount) : '')
    setError('')
    setCompleting(job)
  }

  const allJobs = jobs.data || []
  const filteredJobs = useMemo(() => {
    if (tab === 'ALL') return allJobs
    if (tab === 'UNPAID') return allJobs.filter((j) => Number(j.totalFee || 0) > 0 && j.paymentStatus !== 'PAID')
    return allJobs.filter((j) => j.status === tab)
  }, [allJobs, tab])

  const totalNewInputKg = newLines.reduce((s, l) => s + Number(l.inputKg || 0), 0)
  const completeTotalIn = completeLines.reduce((s, l) => s + l.inputKg, 0)
  const completeTotalOut = completeLines.reduce((s, l) => s + Number(l.outputKg || 0), 0)
  const completeTotalWaste = completeLines.reduce((s, l) => s + Number(l.wasteKg || 0), 0)
  const completeBasisKg = cFeeBasis === 'PER_INPUT_KG' ? completeTotalIn : completeTotalOut
  const completeEstFee = completeBasisKg * Number(cFeeRate || 0) + Number(cExtraFee || 0)

  return (
    <PageLayout
      title="Recycling jobs"
      description="Receive client or sister-factory material by color, recycle to pellets, track waste, invoice, and hand over."
      actions={
        user?.organization?.factoryType !== 'GROUP' ? (
          <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => { setError(''); setShowNew(true) }}>
            <Plus className="size-3.5" />
            New recycling job
          </Button>
        ) : null
      }
    >
      <div className="space-y-4">
        {error && !showNew && !completing && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        <div className="overflow-x-auto">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList className="inline-flex h-9 w-max min-w-full sm:grid sm:w-full sm:max-w-lg sm:grid-cols-5">
              <TabsTrigger value="ALL" className="text-xs">All ({allJobs.length})</TabsTrigger>
              <TabsTrigger value="RECEIVED" className="text-xs">Received</TabsTrigger>
              <TabsTrigger value="COMPLETED" className="text-xs">Completed</TabsTrigger>
              <TabsTrigger value="RETURNED" className="text-xs">Handed over</TabsTrigger>
              <TabsTrigger value="UNPAID" className="text-xs">Unpaid</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Jobs table / mobile cards */}
        {jobs.isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => <div key={n} className="h-14 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />)}
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
            <Recycle className="mx-auto size-7 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-800">No recycling jobs yet</p>
            <p className="mt-0.5 text-xs text-slate-500">Click “New recycling job” when a customer or sister factory brings material.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* Mobile */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredJobs.map((j) => {
                const isProcessor = j.processorOrgId === activeOrgId || user?.isPlatformAdmin
                return (
                  <div key={j.id} className="space-y-2 px-3.5 py-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-slate-900">{j.jobNumber}</p>
                        <p className="truncate font-medium text-slate-700">
                          {clientDisplay(j)}
                          {j.clientType === 'SISTER_FACTORY' && (
                            <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-indigo-700">Sister</span>
                          )}
                        </p>
                      </div>
                      <span className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        j.status === 'RETURNED' ? 'bg-emerald-50 text-emerald-700'
                          : j.status === 'COMPLETED' ? 'bg-sky-50 text-sky-700'
                          : 'bg-amber-50 text-amber-800',
                      )}>
                        {j.status === 'RETURNED' ? 'HANDED OVER' : j.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                      <span>
                        In: <strong>{Number(j.inputReceivedKg ?? j.inputSentKg ?? 0).toLocaleString()} kg</strong>
                        {j.outputPelletKg != null && ` → Out: ${Number(j.outputPelletKg).toLocaleString()} kg`}
                        {j.wasteKg != null && ` · Waste: ${Number(j.wasteKg).toLocaleString()} kg`}
                      </span>
                      <span className="font-bold text-slate-900">{formatMoney(j.totalFee, 'NGN', { maximumFractionDigits: 0 })}</span>
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" onClick={() => { setPayAmount(''); setPayError(''); setHandoverTo(clientDisplay(j)); setHandoverWasteDisp(j.wasteDisposition === 'RETURNED' ? 'RETURNED' : 'RETAINED'); setViewing(j) }}>
                        <Eye className="size-3" /> View
                      </Button>
                      {j.status === 'SENT' && isProcessor && (
                        <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" disabled={receiveSisterJob.isPending} onClick={() => receiveSisterJob.mutate(j)}>
                          Receive
                        </Button>
                      )}
                      {j.status === 'RECEIVED' && isProcessor && (
                        <Button size="sm" className="h-7 px-2.5 text-[11px]" onClick={() => openComplete(j)}>
                          Process / Complete
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Desktop */}
            <table className="hidden w-full text-left text-xs md:table">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Job</th>
                  <th className="px-3 py-2.5">Client</th>
                  <th className="px-3 py-2.5">Colors</th>
                  <th className="px-3 py-2.5 text-right">In / Out / Waste</th>
                  <th className="px-3 py-2.5 text-right">Fee</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJobs.map((j) => {
                  const isProcessor = j.processorOrgId === activeOrgId || user?.isPlatformAdmin
                  const colors = Array.isArray(j.colorLines) && j.colorLines.length
                    ? j.colorLines.map((c) => c.color)
                    : j.colorCode ? [j.colorCode] : []
                  return (
                    <tr key={j.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <p className="font-mono font-bold text-slate-900">{j.jobNumber}</p>
                        <p className="text-[10px] text-slate-500">{j.materialLabel || 'Scrap'}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{clientDisplay(j)}</p>
                        {j.clientType === 'SISTER_FACTORY' ? (
                          <span className="inline-flex rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-indigo-700">Sister factory</span>
                        ) : j.clientPhone ? (
                          <span className="text-[10px] text-slate-500">{j.clientPhone}</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {colors.length > 0 ? colors.map((c) => (
                            <span key={c} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                              {colorLabel(c)}
                            </span>
                          )) : <span className="text-slate-400">—</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <span className="font-semibold text-slate-900">{Number(j.inputReceivedKg ?? j.inputSentKg ?? 0).toLocaleString()} kg</span>
                        {j.outputPelletKg != null && (
                          <p className="text-[10px] text-slate-500">
                            Out {Number(j.outputPelletKg).toLocaleString()} kg · Waste {Number(j.wasteKg || 0).toLocaleString()} kg
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <p className="font-bold text-slate-900">{formatMoney(j.totalFee, 'NGN', { maximumFractionDigits: 0 })}</p>
                        {Number(j.totalFee || 0) > 0 && (
                          <span className={cn(
                            'rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase',
                            j.paymentStatus === 'PAID' ? 'bg-emerald-50 text-emerald-700'
                              : j.paymentStatus === 'PARTIAL' ? 'bg-amber-50 text-amber-800'
                              : 'bg-rose-50 text-rose-700',
                          )}>
                            {j.paymentStatus}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                          j.status === 'RETURNED' ? 'bg-emerald-50 text-emerald-700'
                            : j.status === 'COMPLETED' ? 'bg-sky-50 text-sky-700'
                            : 'bg-amber-50 text-amber-800',
                        )}>
                          {j.status === 'RETURNED' ? 'HANDED OVER' : j.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2 text-xs"
                            onClick={() => {
                              setPayAmount('')
                              setPayError('')
                              setHandoverTo(clientDisplay(j))
                              setHandoverWasteDisp(j.wasteDisposition === 'RETURNED' ? 'RETURNED' : 'RETAINED')
                              setViewing(j)
                            }}
                          >
                            <Eye className="size-3" /> View
                          </Button>
                          {j.status === 'SENT' && isProcessor && (
                            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" disabled={receiveSisterJob.isPending} onClick={() => receiveSisterJob.mutate(j)}>
                              Receive
                            </Button>
                          )}
                          {j.status === 'RECEIVED' && isProcessor && (
                            <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => openComplete(j)}>
                              Complete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New recycling job modal — outside customers only */}
      <Dialog open={showNew} onOpenChange={setShowNew}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base">Receive customer recycling job</DialogTitle>
            <DialogDescription className="text-xs">
              Log material brought in by an outside customer. Sister factories send jobs from Factory orders.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4 text-xs"
            onSubmit={(e) => {
              e.preventDefault()
              setError('')
              createJob.mutate()
            }}
          >
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-800">Customer details</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="space-y-1 sm:col-span-2">
                  <Label className="text-[11px] font-medium text-slate-600">Existing customer (optional)</Label>
                  <Select
                    value={customerId}
                    onValueChange={(v) => {
                      setCustomerId(v)
                      const c = (customers.data || []).find((x) => String(x.id) === v)
                      if (c) {
                        setClientName(c.name)
                        setClientPhone(c.phone || '')
                      }
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Walk-in / select customer…" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="walkin">Walk-in customer</SelectItem>
                      {(customers.data || []).map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">Client name *</Label>
                  <Input required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Customer name" className="h-9 text-xs" />
                </label>
                <label className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">Phone</Label>
                  <Input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="080..." className="h-9 text-xs" />
                </label>
              </div>
            </div>

            {/* Color rows table using ColorCombobox */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-800">Material received by colour</span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-900 border border-slate-200">
                  Total: {totalNewInputKg.toLocaleString()} kg
                </span>
              </div>
              <div className="grid grid-cols-[1fr_115px_34px] gap-2 px-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Colour</span>
                <span>Weight (kg)</span>
                <span />
              </div>
              <div className="space-y-2">
                {newLines.map((line, idx) => {
                  const usedElsewhere = newLines
                    .filter((_, i) => i !== idx)
                    .map((r) => r.color)
                    .filter(Boolean)
                  return (
                    <div key={idx} className="grid grid-cols-[1fr_115px_34px] gap-2 items-center">
                      <ColorCombobox
                        value={line.color}
                        exclude={usedElsewhere}
                        placeholder="Search & select colour…"
                        className="bg-white"
                        onChange={(code) =>
                          setNewLines((prev) => prev.map((r, i) => (i === idx ? { ...r, color: code } : r)))
                        }
                      />
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="0 kg"
                        value={line.inputKg}
                        onChange={(e) =>
                          setNewLines((prev) => prev.map((r, i) => (i === idx ? { ...r, inputKg: e.target.value } : r)))
                        }
                        className="h-9 bg-white text-xs tabular-nums"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        disabled={newLines.length === 1}
                        onClick={() => setNewLines((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  )
                })}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 bg-white text-xs font-medium"
                onClick={() => setNewLines((prev) => [...prev, { color: '', inputKg: '' }])}
              >
                <Plus className="size-3.5" /> Add colour
              </Button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-800">Service fee & notes</p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">Fee basis</Label>
                  <Select value={feeBasis} onValueChange={(v) => setFeeBasis(v as 'PER_OUTPUT_KG' | 'PER_INPUT_KG')}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PER_OUTPUT_KG">Per output kg</SelectItem>
                      <SelectItem value="PER_INPUT_KG">Per input kg</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <label className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">Rate / kg (₦)</Label>
                  <Input type="number" step="any" min="0" placeholder="0" value={feeRatePerKg} onChange={(e) => setFeeRatePerKg(e.target.value)} className="h-9 text-xs tabular-nums" />
                </label>
                <label className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">Extra flat fee (₦)</Label>
                  <Input type="number" step="any" min="0" placeholder="0" value={extraFlatFee} onChange={(e) => setExtraFlatFee(e.target.value)} className="h-9 text-xs tabular-nums" />
                </label>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">Material note</Label>
                  <Input value={materialLabel} onChange={(e) => setMaterialLabel(e.target.value)} className="h-9 text-xs" />
                </label>
                <label className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">Notes (optional)</Label>
                  <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="h-9 text-xs" />
                </label>
              </div>
            </div>

            {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowNew(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={createJob.isPending || totalNewInputKg <= 0}>
                {createJob.isPending ? 'Saving…' : 'Receive job'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Complete / process modal */}
      <Dialog open={Boolean(completing)} onOpenChange={(open) => !open && setCompleting(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          {completing && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">Complete job {completing.jobNumber}</DialogTitle>
                <DialogDescription className="text-xs">
                  Enter pellet output and waste per color for {clientDisplay(completing)}.
                </DialogDescription>
              </DialogHeader>
              <form
                className="space-y-3 text-xs"
                onSubmit={(e) => {
                  e.preventDefault()
                  setError('')
                  completeJob.mutate()
                }}
              >
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
                  <div className="grid grid-cols-[1fr_70px_90px_80px] gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <span>Color</span>
                    <span className="text-right">Input</span>
                    <span className="text-right">Output kg</span>
                    <span className="text-right">Waste kg</span>
                  </div>
                  {completeLines.map((line, idx) => (
                    <div key={line.color + idx} className="grid grid-cols-[1fr_70px_90px_80px] gap-1.5 items-center">
                      <span className="font-semibold text-slate-900 truncate">{colorLabel(line.color)}</span>
                      <span className="text-right tabular-nums text-slate-600">{line.inputKg.toLocaleString()}</span>
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        value={line.outputKg}
                        onChange={(e) => {
                          const val = e.target.value
                          const out = Number(val || 0)
                          const rem = Math.max(0, +(line.inputKg - out).toFixed(3))
                          setCompleteLines((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, outputKg: val, wasteKg: String(rem) } : r)),
                          )
                        }}
                        className="h-8 bg-white text-right text-xs tabular-nums"
                      />
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        value={line.wasteKg}
                        onChange={(e) => {
                          const val = e.target.value
                          setCompleteLines((prev) => prev.map((r, i) => (i === idx ? { ...r, wasteKg: val } : r)))
                        }}
                        className="h-8 bg-white text-right text-xs tabular-nums"
                      />
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 bg-white text-[11px]"
                      onClick={() =>
                        setCompleteLines((prev) =>
                          prev.map((l) => ({
                            ...l,
                            wasteKg: String(Math.max(0, +(l.inputKg - Number(l.outputKg || 0)).toFixed(3))),
                          })),
                        )
                      }
                    >
                      Mark remaining as waste
                    </Button>
                    <p className="text-[11px] font-semibold tabular-nums text-slate-700">
                      Out: {completeTotalOut.toLocaleString()} kg · Waste: {completeTotalWaste.toLocaleString()} kg
                      {completeTotalIn > 0 ? ` · Yield ${((completeTotalOut / completeTotalIn) * 100).toFixed(1)}%` : ''}
                    </p>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="space-y-1">
                    <Label className="text-xs font-medium">Waste handling</Label>
                    <Select value={cWasteDisp} onValueChange={(v) => setCWasteDisp(v as 'RETAINED' | 'RETURNED')}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="RETAINED">Retained by factory</SelectItem>
                        <SelectItem value="RETURNED">Return waste to client</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="space-y-1">
                    <Label className="text-xs font-medium">Machine (optional)</Label>
                    <Select
                      value={cMachine || '__none__'}
                      onValueChange={(v) => setCMachine(v === '__none__' ? '' : v)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Choose machine…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__" className="text-xs">No machine</SelectItem>
                        {recycleMachines.map((m) => (
                          <SelectItem key={m.id} value={m.name} className="text-xs">
                            {m.name}{m.code ? ` (${m.code})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="space-y-1">
                    <Label className="text-xs font-medium">Operator / Team</Label>
                    <Select
                      value={cOperator || '__none__'}
                      onValueChange={(v) => setCOperator(v === '__none__' ? '' : v)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Choose operator or team…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__" className="text-xs">Not specified</SelectItem>
                        {user?.organization?.enableTeams && (labourQuery.data?.teams || []).length > 0
                          ? (labourQuery.data?.teams || []).map((t) => (
                              <SelectItem key={`team-${t}`} value={`Team: ${t}`} className="text-xs">
                                Team: {t}
                              </SelectItem>
                            ))
                          : null}
                        {(labourQuery.data?.operators || []).map((op) => (
                          <SelectItem key={`op-${op}`} value={op} className="text-xs">
                            {op}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="space-y-1">
                    <Label className="text-xs font-medium">Fee basis</Label>
                    <Select value={cFeeBasis} onValueChange={(v) => setCFeeBasis(v as 'PER_OUTPUT_KG' | 'PER_INPUT_KG')}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PER_OUTPUT_KG">Per output kg</SelectItem>
                        <SelectItem value="PER_INPUT_KG">Per input kg</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="space-y-1">
                    <Label className="text-xs font-medium">Rate / kg (₦)</Label>
                    <Input type="number" step="any" min="0" value={cFeeRate} onChange={(e) => setCFeeRate(e.target.value)} className="h-8 text-xs tabular-nums" />
                  </label>
                  <label className="space-y-1">
                    <Label className="text-xs font-medium">Flat extra fee (₦)</Label>
                    <Input type="number" step="any" min="0" value={cExtraFee} onChange={(e) => setCExtraFee(e.target.value)} className="h-8 text-xs tabular-nums" />
                  </label>
                </div>

                <div className="grid gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 sm:grid-cols-2 sm:items-center">
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-900">Service fee invoice total</p>
                    <p className="text-base font-bold tabular-nums text-emerald-900">
                      {formatMoney(completeEstFee, 'NGN', { maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <label className="space-y-1">
                    <Label className="text-[11px] font-medium text-emerald-900">Amount paid now (₦)</Label>
                    <Input
                      type="number"
                      step="any"
                      min="0"
                      value={cPaidAmount}
                      onChange={(e) => setCPaidAmount(e.target.value)}
                      placeholder="0 (credit)"
                      className="h-8 bg-white text-right font-mono text-xs"
                    />
                  </label>
                </div>

                {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setCompleting(null)}>Cancel</Button>
                  <Button type="submit" size="sm" disabled={completeJob.isPending || completeTotalOut <= 0}>
                    {completeJob.isPending ? 'Saving…' : 'Complete & invoice'}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* View / Invoice / Payment / Handover modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          {viewing ? (() => {
            const total = Number(viewing.totalFee || 0)
            const paid = Number(viewing.paidAmount || 0)
            const due = Math.max(0, +(total - paid).toFixed(2))
            const isProcessor = viewing.processorOrgId === activeOrgId || user?.isPlatformAdmin
            const lines = Array.isArray(viewing.colorLines) ? viewing.colorLines : []
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 font-mono text-base">
                    {viewing.jobNumber}
                    <span className={cn(
                      'rounded-full border px-2 py-0.5 font-sans text-[10px] font-semibold',
                      viewing.paymentStatus === 'PAID'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : viewing.paymentStatus === 'PARTIAL'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-rose-200 bg-rose-50 text-rose-700',
                    )}>
                      {viewing.paymentStatus}
                    </span>
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    Client: <strong className="text-slate-900">{clientDisplay(viewing)}</strong>
                    {viewing.clientType === 'SISTER_FACTORY' ? ' (Sister factory)' : ''}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-3 text-xs">
                  {lines.length > 0 && (
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
                          <tr>
                            <th className="px-2.5 py-1.5">Color</th>
                            <th className="px-2.5 py-1.5 text-right">In</th>
                            <th className="px-2.5 py-1.5 text-right">Out</th>
                            <th className="px-2.5 py-1.5 text-right">Waste</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {lines.map((l, i) => (
                            <tr key={l.color + i}>
                              <td className="px-2.5 py-1.5 font-medium">{colorLabel(l.color)}</td>
                              <td className="px-2.5 py-1.5 text-right tabular-nums">{Number(l.inputKg || 0).toLocaleString()}</td>
                              <td className="px-2.5 py-1.5 text-right tabular-nums text-emerald-700 font-semibold">{l.outputKg != null ? Number(l.outputKg).toLocaleString() : '—'}</td>
                              <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-600">{l.wasteKg != null ? Number(l.wasteKg).toLocaleString() : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 px-3 py-2.5 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Fee rate ({viewing.feeBasis === 'PER_INPUT_KG' ? 'per input kg' : 'per output kg'})</span>
                      <span className="font-mono">{formatMoney(viewing.feeRatePerKg, 'NGN')}/kg</span>
                    </div>
                    {Number(viewing.extraFlatFee || 0) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Flat extra fee</span>
                        <span className="font-mono">{formatMoney(viewing.extraFlatFee, 'NGN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-100 pt-1 font-semibold">
                      <span>Total service fee</span>
                      <span className="font-mono">{formatMoney(total, 'NGN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Paid</span>
                      <span className="font-mono text-emerald-700">{formatMoney(paid, 'NGN')}</span>
                    </div>
                    {due > 0.01 && (
                      <div className="flex justify-between border-t border-slate-100 pt-1 font-semibold">
                        <span>Balance due</span>
                        <span className="font-mono text-rose-700">{formatMoney(due, 'NGN')}</span>
                      </div>
                    )}
                  </div>

                  {/* Record payment */}
                  {due > 0.01 && total > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 print:hidden">
                      <Label className="text-[11px] font-semibold text-slate-700">Record payment</Label>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={payAmount}
                          placeholder={String(due)}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="h-8 bg-white text-xs tabular-nums"
                        />
                        <Button size="sm" variant="outline" className="h-8 px-2 text-xs" type="button" onClick={() => setPayAmount(String(due))}>Full</Button>
                        <Button
                          size="sm"
                          className="h-8 px-3 text-xs"
                          disabled={recordPayment.isPending}
                          onClick={() => {
                            setPayError('')
                            recordPayment.mutate({ id: viewing.id, amount: Number(payAmount || due) })
                          }}
                        >
                          {recordPayment.isPending ? 'Saving…' : 'Pay'}
                        </Button>
                      </div>
                      {payError && <p className="text-[11px] text-red-600">{payError}</p>}
                    </div>
                  )}

                  {/* Handover section */}
                  {viewing.status === 'COMPLETED' && isProcessor && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 space-y-2 print:hidden">
                      <p className="text-[11px] font-semibold text-sky-950">Handover</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="space-y-1">
                          <Label className="text-[11px]">Received by</Label>
                          <Input value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)} className="h-8 bg-white text-xs" />
                        </label>
                        <label className="space-y-1">
                          <Label className="text-[11px]">Waste</Label>
                          <Select value={handoverWasteDisp} onValueChange={(v) => setHandoverWasteDisp(v as 'RETAINED' | 'RETURNED')}>
                            <SelectTrigger className="h-8 bg-white text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="RETAINED">Retained</SelectItem>
                              <SelectItem value="RETURNED">Returned</SelectItem>
                            </SelectContent>
                          </Select>
                        </label>
                      </div>
                      {viewing.clientType === 'SISTER_FACTORY' ? (
                        <Button
                          size="sm"
                          className="w-full h-8 gap-1.5 text-xs"
                          disabled={handoverJob.isPending}
                          onClick={() => handoverJob.mutate({ id: viewing.id, sendToFactoryOrder: true })}
                        >
                          <Send className="size-3.5" />
                          Send to factory order
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="w-full h-8 gap-1.5 text-xs"
                          disabled={handoverJob.isPending}
                          onClick={() => handoverJob.mutate({ id: viewing.id, sendToFactoryOrder: false })}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Hand over to customer
                        </Button>
                      )}
                    </div>
                  )}

                  {viewing.status === 'RETURNED' && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs space-y-1">
                      <p className="font-semibold text-emerald-900">Handed over</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-emerald-800">
                        {viewing.handoverTo ? <span>Received by: <strong>{viewing.handoverTo}</strong></span> : null}
                        {viewing.wasteDisposition ? <span>Waste: <strong>{viewing.wasteDisposition.toLowerCase()}</strong></span> : null}
                        {viewing.machineName ? <span>Machine: <strong>{viewing.machineName}</strong></span> : null}
                        {viewing.operatorName ? <span>By: <strong>{viewing.operatorName}</strong></span> : null}
                        {viewing.handoverOrderId ? <span className="font-medium">· Sent to Factory orders</span> : null}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 print:hidden">
                    <Button variant="outline" size="sm" asChild>
                      <Link to={`/tolling/${viewing.id}/invoice`}>
                        <Printer className="mr-1 size-3.5" /> View / Print invoice
                      </Link>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setViewing(null)}>Close</Button>
                  </div>
                </div>
              </>
            )
          })() : null}
        </DialogContent>
      </Dialog>
    </PageLayout>
  )
}
