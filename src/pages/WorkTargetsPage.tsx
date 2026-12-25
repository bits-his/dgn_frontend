import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Award, Plus, Target } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type WorkTarget = {
  id: number
  title: string
  scope: 'SHIFT' | 'DAILY'
  targetQty: number
  unit: string
  flatBonus: number
  bonusPerUnit: number
  isActive: boolean
}

type TargetRecord = {
  id: number
  targetTitle: string
  targetQty: number
  unit: string
  employeeName: string
  businessDate: string
  actualQty: number
  targetMet: boolean
  extraQty: number
  bonusEarned: number
}

type Worker = { id: number; name: string; employeeCode: string; isActive: boolean }

export function WorkTargetsPage({ embedded = false }: { embedded?: boolean }) {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [scope, setScope] = useState<'DAILY' | 'SHIFT'>('DAILY')
  const [targetQty, setTargetQty] = useState('')
  const [unit, setUnit] = useState('pcs')
  const [flatBonus, setFlatBonus] = useState('0')
  const [bonusPerUnit, setBonusPerUnit] = useState('0')
  const [logTargetId, setLogTargetId] = useState('')
  const [logEmployeeId, setLogEmployeeId] = useState('')
  const [logQty, setLogQty] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const targetsQuery = useQuery({
    queryKey: ['work-targets'],
    queryFn: async () => {
      const { data } = await api.get('/work-targets')
      return data as { data: WorkTarget[]; records: TargetRecord[] }
    },
  })

  const workersQuery = useQuery({
    queryKey: ['targets-workers'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees')
      return (Array.isArray(data?.data) ? (data.data as Worker[]) : []).filter((w) => w.isActive)
    },
  })

  const create = useMutation({
    mutationFn: async () => {
      await api.post('/work-targets', {
        title,
        scope,
        targetQty: Number(targetQty),
        unit,
        flatBonus: Number(flatBonus) || 0,
        bonusPerUnit: Number(bonusPerUnit) || 0,
      })
    },
    onSuccess: async () => {
      setTitle('')
      setTargetQty('')
      setErr('')
      setMsg('Target created.')
      await qc.invalidateQueries({ queryKey: ['work-targets'] })
    },
    onError: (e: unknown) => {
      setErr((e as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not create target.')
    },
  })

  const logProgress = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/work-targets/${logTargetId}/records`, {
        employeeId: Number(logEmployeeId),
        actualQty: Number(logQty),
      })
      return data as { message: string }
    },
    onSuccess: async (res) => {
      setLogQty('')
      setErr('')
      setMsg(res.message)
      await qc.invalidateQueries({ queryKey: ['work-targets'] })
    },
    onError: (e: unknown) => {
      setErr((e as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not log output.')
    },
  })

  const targets = targetsQuery.data?.data || []
  const records = targetsQuery.data?.records || []

  const content = (
      <div className="space-y-4">
        {msg ? <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">{msg}</p> : null}
        {err ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{err}</p> : null}

        <div className="grid gap-3 lg:grid-cols-2">
          <form
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
            onSubmit={(e) => {
              e.preventDefault()
              create.mutate()
            }}
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Plus className="size-4" />
              New target
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Target name</Label>
                <Input className="h-8 text-xs" placeholder="e.g. Daily washing quota" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Scope</Label>
                <Select value={scope} onValueChange={(v) => setScope(v as 'DAILY' | 'SHIFT')}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DAILY">Daily</SelectItem>
                    <SelectItem value="SHIFT">Per shift</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Target qty</Label>
                <Input className="h-8 text-xs" type="number" min="1" step="any" value={targetQty} onChange={(e) => setTargetQty(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Unit</Label>
                <Input className="h-8 text-xs" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="pcs / items / bags" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Flat bonus on hit (₦)</Label>
                <Input className="h-8 text-xs" type="number" min="0" step="any" value={flatBonus} onChange={(e) => setFlatBonus(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Bonus per extra unit (₦)</Label>
                <Input className="h-8 text-xs" type="number" min="0" step="any" value={bonusPerUnit} onChange={(e) => setBonusPerUnit(e.target.value)} />
              </div>
            </div>
            <Button size="sm" type="submit" disabled={create.isPending}>Save target</Button>
          </form>

          <form
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
            onSubmit={(e) => {
              e.preventDefault()
              logProgress.mutate()
            }}
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Award className="size-4" />
              Log worker output
            </div>
            <div className="space-y-2">
              <div className="space-y-1">
                <Label className="text-xs">Target</Label>
                <Select value={logTargetId} onValueChange={setLogTargetId}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Choose target" /></SelectTrigger>
                  <SelectContent>
                    {targets.filter((t) => t.isActive).map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.title} ({t.targetQty} {t.unit})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Worker</Label>
                <Select value={logEmployeeId} onValueChange={setLogEmployeeId}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Choose worker" /></SelectTrigger>
                  <SelectContent>
                    {(workersQuery.data || []).map((w) => (
                      <SelectItem key={w.id} value={String(w.id)}>{w.name} ({w.employeeCode})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Actual output</Label>
                <Input className="h-8 text-xs" type="number" min="0" step="any" value={logQty} onChange={(e) => setLogQty(e.target.value)} required />
              </div>
            </div>
            <Button size="sm" type="submit" disabled={logProgress.isPending || !logTargetId || !logEmployeeId}>
              Record output
            </Button>
          </form>
        </div>

        <section className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Target className="size-4" />
            Recent progress ({records.length})
          </div>
          {records.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-600">No output logged yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Worker</th>
                    <th className="px-3 py-2 font-medium">Target</th>
                    <th className="px-3 py-2 font-medium">Output</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Bonus</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="px-3 py-2">{r.businessDate}</td>
                      <td className="px-3 py-2 font-medium">{r.employeeName}</td>
                      <td className="px-3 py-2">{r.targetTitle}</td>
                      <td className="px-3 py-2 tabular-nums">{r.actualQty} / {r.targetQty} {r.unit}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${r.targetMet ? 'bg-teal-50 text-teal-800' : 'bg-amber-50 text-amber-800'}`}>
                          {r.targetMet ? 'Target met' : 'In progress'}
                        </span>
                      </td>
                      <td className="px-3 py-2 tabular-nums font-medium text-teal-700">₦{r.bonusEarned.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
  )

  if (embedded) return content

  return (
    <PageLayout title="Targets & bonuses" description="Set shift or daily output targets and track bonuses earned.">
      {content}
    </PageLayout>
  )
}
