import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Card, Field, NairaAmountInput } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useOperators } from '@/lib/useOperators'
import { formatApiErrors } from '@/lib/errors'
import { colorName } from '@/pages/ProcessStagePage'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

type ColorLine = { color: string; qtyKg: number; qtyWaste?: number; method?: 'WASHING' | 'SIEVING' }

type StageLot = {
  id: number
  recordedAt?: string | null
  qtyAdded: number
  qtyWashed?: number
  qtyWashWaste?: number
  qtyRecycled?: number
  qtyRecrushed?: number
  qtyRemaining: number
  colors: Array<{ color: string; qtyKg: number; qtyRemaining: number }>
  operatorName?: string | null
  teamName?: string | null
  machineName?: string | null
}

type StageRecord = {
  id: number
  qtyConsumed: number
  qtyUsable: number
  qtyWaste: number
  colors: Array<{ color: string; qtyUsable?: number; qtyKg?: number; qtyWaste?: number; method?: string | null }>
  operatorName?: string | null
  teamName?: string | null
  machineName?: string | null
  recordedAt?: string | null
}

type StageSession = {
  id: number
  sessionNumber: string
  batName?: string | null
  batLabel: string
  status: string
  outputBatchNumber?: string | null
  outputBatchOpen?: boolean
  qtyCrushed: number
  qtyOnCrusher?: number
  qtyToWash: number
  qtyWashed: number
  qtyToRecycle: number
  qtyRecycled: number
  qtyToRecrush: number
  qtyRecrushed: number
  crushLots: StageLot[]
  washLots: StageLot[]
  washRecords: StageRecord[]
  recycleRecords: StageRecord[]
  recrushRecords: StageRecord[]
  colorRemaining?: Array<{ color: string; qtyRemaining: number }>
  canRecycle?: boolean
  recycleBlockedReason?: string | null
}

function apiErr(err: unknown) {
  const res = (err as { response?: { data?: { errors?: Record<string, string>; err?: string; message?: string } } })?.response
  const items = formatApiErrors(res?.data?.errors, res?.data?.err || res?.data?.message || 'Could not save this record.')
  return items.map((item) => item.message).join(' ') || 'Could not save this record.'
}

function kg(value: number) {
  return `${Number(value || 0).toLocaleString()} kg`
}

function workerLabel(row: { operatorName?: string | null; teamName?: string | null }) {
  if (row.teamName) return row.teamName
  return row.operatorName || ''
}

export function WashSessionPage({ stage }: { stage: 'washing' | 'recycling' | 'recrushing' }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const enableTeams = Boolean(useAuthStore((s) => s.user?.organization?.enableTeams))
  const openCrushing = Boolean(useAuthStore((s) => s.user?.organization?.enableOpenCrushing))
  const sievingEnabled = Boolean(useAuthStore((s) => s.user?.organization?.enableSieving))
  const staff = useOperators(true)
  const machines = useQuery({
    queryKey: ['machines'],
    queryFn: async () => {
      const { data } = await api.get('/machines')
      return data.data as Array<{ id: number; name: string; code?: string; machineType?: string }>
    },
  })
  const teamsQuery = useQuery({
    queryKey: ['operator-teams-picker'],
    enabled: enableTeams,
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      return (Array.isArray(data?.teams) ? data.teams : []) as Array<{ id: number; name: string }>
    },
  })

  const isRecycling = stage === 'recycling'
  const isRecrushing = stage === 'recrushing'
  const usesWashLots = isRecycling || isRecrushing
  const [pickColor, setPickColor] = useState('')
  const [pickKg, setPickKg] = useState('')
  const [pickWaste, setPickWaste] = useState('')
  const [colorLines, setColorLines] = useState<ColorLine[]>([])
  const [labourRate, setLabourRate] = useState('')
  const [sievingLabourRate, setSievingLabourRate] = useState('')
  const [machineName, setMachineName] = useState('')
  const [operatorName, setOperatorName] = useState('')
  const [assignMode, setAssignMode] = useState<'operators' | 'team'>('operators')
  const [selectedOperators, setSelectedOperators] = useState<string[]>([])
  const [teamName, setTeamName] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [lotsOpen, setLotsOpen] = useState(true)
  const [showFinishedLots, setShowFinishedLots] = useState(false)
  const [lineError, setLineError] = useState('')

  const sessionQuery = useQuery({
    queryKey: [stage + '-session', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/process/${stage}/sessions/${id}`)
      return data.data as StageSession
    },
  })
  const session = sessionQuery.data
  const lots = usesWashLots ? session?.washLots || [] : session?.crushLots || []
  const visibleLots = showFinishedLots ? lots : lots.filter((row) => Number(row.qtyRemaining || 0) > 0.001)
  const records = isRecrushing ? session?.recrushRecords || [] : isRecycling ? session?.recycleRecords || [] : session?.washRecords || []
  const remaining = isRecrushing
    ? Number(session?.qtyToRecrush || 0)
    : isRecycling
      ? Number(session?.qtyToRecycle || 0)
      : Number(session?.qtyToWash || 0)
  const done = isRecrushing
    ? Number(session?.qtyRecrushed || 0)
    : isRecycling
      ? Number(session?.qtyRecycled || 0)
      : Number(session?.qtyWashed || 0)
  const canSave = true
  const colorRemaining = session?.colorRemaining || []
  const selectedColorLeft = Number(colorRemaining.find((row) => row.color === pickColor)?.qtyRemaining || 0)
  const colorOptions = colorRemaining.map((row) => ({
    value: row.color,
    label: colorName(row.color),
    sublabel: `${kg(row.qtyRemaining)} left`,
  }))
  const usable = colorLines.reduce((sum, line) => sum + line.qtyKg, 0)
  const waste = colorLines.reduce((sum, line) => sum + Number(line.qtyWaste || 0), 0)
  const thisRun = +(usable + waste).toFixed(3)
  const open = Boolean(session?.outputBatchOpen)
  const washLeft = Number(session?.qtyToWash || 0)
  const crushLeft = Number(session?.qtyOnCrusher || 0)
  const nothingLeftToRecord =
    remaining <= 0.001 && washLeft <= 0.001 && crushLeft <= 0.001 && ((session?.washRecords || []).length > 0 || done > 0.001)
  const closeBlockedReason =
    crushLeft > 0.001
      ? `This batch still has ${kg(crushLeft)} on the crusher. Crush it or mark it as waste first.`
      : washLeft > 0.001
        ? `This batch still has ${kg(washLeft)} crushed left to wash.`
        : remaining > 0.001
          ? `This batch still has ${kg(remaining)} washed left to recycle.`
          : ''
  const assignedOperators = selectedOperators.length ? selectedOperators : []
  const assignedWorker =
    enableTeams && assignMode === 'team' ? teamName : assignedOperators.join(', ') || operatorName
  const pickTake = +(Number(pickKg || 0) + Number(pickWaste || 0)).toFixed(3)
  const liveLineError =
    pickColor && pickTake > 0.001 && pickTake - selectedColorLeft > 0.001
      ? `${colorName(pickColor)} only has ${kg(selectedColorLeft)} left on this batch.`
      : ''
  const shownLineError = liveLineError || lineError
  const washRate = Number(labourRate || 0)
  const sieveRate = Number(sievingLabourRate || 0)
  const washedUsableKg = +colorLines
    .filter((line) => (line.method || 'WASHING') !== 'SIEVING')
    .reduce((sum, line) => sum + line.qtyKg, 0)
    .toFixed(3)
  const sievedUsableKg = +colorLines
    .filter((line) => line.method === 'SIEVING')
    .reduce((sum, line) => sum + line.qtyKg, 0)
    .toFixed(3)
  const washingLabourTotal = +(washRate * (sievingEnabled && stage === 'washing' ? washedUsableKg : usable)).toFixed(2)
  const sievingLabourTotal = +(sieveRate * sievedUsableKg).toFixed(2)
  const allLabourTotal =
    sievingEnabled && stage === 'washing' ? +(washingLabourTotal + sievingLabourTotal).toFixed(2) : washingLabourTotal
  const showLabourPreview =
    colorLines.length > 0 &&
    (sievingEnabled && stage === 'washing' ? washRate > 0 || sieveRate > 0 : washRate > 0)
  const labourStageName = isRecrushing ? 're-crushing' : isRecycling ? 'recycling' : 'washing'

  const machineOptions = useMemo(() => {
    const list = machines.data || []
    const needle = isRecrushing ? 'CRUSH' : isRecycling ? 'RECYCL' : sievingEnabled && stage === 'washing' ? '' : 'WASH'
    return list
      .filter((m) => {
        const hay = `${m.machineType || ''} ${m.name || ''}`.toUpperCase()
        if (!needle) return hay.includes('WASH') || hay.includes('SIEV') || !m.machineType
        return hay.includes(needle) || !m.machineType
      })
      .map((m) => ({ value: m.name, label: m.name, sublabel: m.code ? `Code: ${m.code}` : undefined }))
  }, [machines.data, isRecycling, isRecrushing, sievingEnabled, stage])
  const operatorOptions = useMemo(() => {
    return (staff.data || []).map((e) => {
      const name = `${e.firstname || ''} ${e.lastname || ''}`.trim() || e.employeeCode || `Staff ${e.id}`
      return { value: name, label: name, sublabel: e.employeeCode ? `Code: ${e.employeeCode}` : undefined }
    })
  }, [staff.data])
  const teamOptions = useMemo(
    () => (teamsQuery.data || []).map((t) => ({ value: t.name, label: t.name })),
    [teamsQuery.data],
  )

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: [stage + '-session', id] })
    await queryClient.invalidateQueries({ queryKey: [stage + '-sessions'] })
    await queryClient.invalidateQueries({ queryKey: ['process-inputs'] })
  }

  const closeBatch = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/process/recycling/sessions/${id}/close-batch`, {})
      return data as { message?: string }
    },
    onSuccess: async (res) => {
      setMessage(res.message || 'Batch closed. Start a new batch from crushing.')
      await refresh()
    },
    onError: (err) => setError(apiErr(err)),
  })

  const record = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/process/${stage}/sessions/${id}/record`, {
        colorLines: colorLines.map((line) => ({
          color: line.color,
          qtyUsable: line.qtyKg,
          qtyWaste: Number(line.qtyWaste || 0),
          method: sievingEnabled && stage === 'washing' ? line.method || 'WASHING' : undefined,
        })),
        method:
          sievingEnabled && stage === 'washing'
            ? colorLines.length > 0 && colorLines.every((line) => line.method === 'SIEVING')
              ? 'SIEVING'
              : 'WASHING'
            : undefined,
        labourRatePerKg: sievingEnabled && stage === 'washing' ? undefined : labourRate === '' ? undefined : Number(labourRate),
        sievingLabourRatePerKg: sievingEnabled && sievingLabourRate !== '' ? Number(sievingLabourRate) : undefined,
        labourCost:
          sievingEnabled && stage === 'washing'
            ? +(
                colorLines.reduce((sum, line) => {
                  const rate = line.method === 'SIEVING' ? Number(sievingLabourRate || 0) : Number(labourRate || 0)
                  return sum + rate * line.qtyKg
                }, 0)
              ).toFixed(2)
            : undefined,
        machineName: machineName || undefined,
        operatorName: assignedWorker,
        teamName: enableTeams && assignMode === 'team' ? teamName : undefined,
      })
      return data as { data: StageSession; message?: string }
    },
    onSuccess: async (res) => {
      setColorLines([])
      setMessage(res.message || (isRecrushing ? 'Re-crushing saved on this batch.' : isRecycling ? 'Recycling saved on this batch.' : 'Wash saved on this batch.'))
      await refresh()
    },
    onError: (err) => {
      const msg = apiErr(err)
      if (/only has .* (kg )?left/i.test(msg) || /only has .* remaining/i.test(msg) || /cannot exceed washed remaining/i.test(msg)) {
        setLineError(msg)
        setError(msg)
        return
      }
      setError(msg)
    }
  })

  if (!openCrushing) {
    return <Navigate to={`/process/${stage}`} replace />
  }
  if (sessionQuery.isLoading) {
    return (
      <PageLayout title={isRecrushing ? 'Re-crushing' : isRecycling ? 'Recycling' : 'Washing'} back onBack={() => navigate(`/process/${stage}`)}>
        <p className="text-sm text-zinc-500">Loading batch…</p>
      </PageLayout>
    )
  }
  if (!session) {
    return (
      <PageLayout title={isRecrushing ? 'Re-crushing' : isRecycling ? 'Recycling' : 'Washing'} back onBack={() => navigate(`/process/${stage}`)}>
        <p className="text-sm text-red-600">This batch was not found.</p>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title={session.batLabel}
      description={
        isRecrushing
          ? `${session.sessionNumber} · Wash saves on this batch are the lots for re-crushing.`
          : isRecycling
            ? `${session.sessionNumber} · Wash saves on this batch are the lots for recycling.`
            : `${session.sessionNumber} · Crush saves on this batch are the lots for washing.`
      }
      back
      backLabel={isRecrushing ? 'Re-crushing' : isRecycling ? 'Recycling' : 'Washing'}
      onBack={() => navigate(`/process/${stage}`)}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            [usesWashLots ? 'Washed' : 'Crushed', kg(usesWashLots ? session.qtyWashed : session.qtyCrushed)],
            [isRecrushing ? 'Re-crushed' : isRecycling ? 'Recycled' : 'Washed', kg(done)],
            ['Remaining', kg(remaining)],
            ['Status', open ? 'Open' : 'Closed'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-zinc-200 bg-white px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{label}</p>
              <p className="mt-0.5 text-sm font-bold font-mono text-zinc-900">{value}</p>
            </div>
          ))}
        </div>

        <Card className="!overflow-hidden !p-0">
          <button
            type="button"
            className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-50 transition-colors"
            onClick={() => setLotsOpen((openLots) => !openLots)}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900">
                {isRecrushing ? 'Lots on this re-crushing' : isRecycling ? 'Lots on this recycling' : 'Lots on this wash'}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {isRecrushing
                  ? 'Each wash save on this batch is a lot here. Remaining kg is what is left to re-crush.'
                  : isRecycling
                    ? 'Each wash save on this batch is a lot here. Remaining kg is what is left to recycle.'
                    : 'Each crush save on this batch is a lot here. Remaining kg is what is left to wash.'}
              </p>
            </div>
            {lotsOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
            )}
          </button>
          {lotsOpen ? (
            <div className="space-y-2 border-t border-zinc-200 px-4 py-3">
              {lots.some((row) => Number(row.qtyRemaining || 0) <= 0.001) ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-[var(--accent-strong)] hover:underline"
                  onClick={() => setShowFinishedLots((prev) => !prev)}
                >
                  {showFinishedLots
                    ? 'Show lots that still have kg left'
                    : isRecycling || isRecrushing
                      ? 'Show washed lots already finished'
                      : 'Show lots already washed'}
                </button>
              ) : null}
              {visibleLots.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  {lots.length === 0
                    ? usesWashLots
                      ? 'No wash saved on this batch yet.'
                      : 'No crush saved on this batch yet.'
                    : 'No lots still have kg left. Use the option above to see finished lots.'}
                </p>
              ) : (
                visibleLots.map((row) => {
                  const doneKg = Math.max(0, Number(row.qtyAdded || 0) - Number(row.qtyRemaining || 0))
                  return (
                    <div key={row.id} className="min-w-0 overflow-hidden rounded-xl border border-zinc-200 px-3 py-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-900">{row.recordedAt ? formatDate(row.recordedAt) : 'Lot'}</p>
                          <p className="mt-0.5 text-xs text-zinc-600">
                            {isRecycling || isRecrushing
                              ? `${kg(doneKg)} used · ${kg(row.qtyRemaining)} left`
                              : `${kg(Number(row.qtyWashed || doneKg))} washed · ${kg(row.qtyRemaining)} left`}
                          </p>
                          <p className="mt-0.5 text-xs text-zinc-600">
                            {(row.colors || [])
                              .filter((line) => Number(line.qtyRemaining || 0) > 0.001 || showFinishedLots)
                              .map((line) => `${colorName(line.color)} ${line.qtyRemaining} kg left`)
                              .join(' · ')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {[workerLabel(row) ? (row.teamName ? `Team ${row.teamName}` : `Operator ${workerLabel(row)}`) : null, row.machineName]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <p className="shrink-0 pt-0.5 text-right text-xs font-mono font-semibold text-zinc-900">
                          {kg(row.qtyRemaining)}
                        </p>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          ) : null}
        </Card>

        {open && remaining > 0.001 && canSave ? (
          <Card>
            <p className="text-sm font-semibold text-zinc-900">{isRecrushing ? 'Record this re-crushing' : isRecycling ? 'Record this recycling' : sievingEnabled ? 'Record this wash or sieve' : 'Record this wash'}</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {isRecrushing
                ? 'Weigh the re-crushed colours now. Saving adds a re-crushing record on this same batch.'
                : isRecycling
                  ? 'Weigh the recycled colours now. Saving adds a recycling record on this same batch.'
                  : sievingEnabled
                    ? 'Some colours are washed and some are sieved. Choose Wash or Sieve for each colour. Saving adds a record on this same batch.'
                    : 'Weigh the washed colours now. Saving adds a wash record on this same batch.'}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label={isRecrushing ? 'Re-crushing machine' : isRecycling ? 'Recycling machine' : sievingEnabled ? 'Washing / sieving machine' : 'Washing machine'}>
                <SearchableSelect
                  value={machineName}
                  onChange={setMachineName}
                  options={machineOptions}
                  placeholder="Select machine…"
                  searchPlaceholder="Search machine…"
                />
              </Field>
              <Field label={enableTeams ? 'Operator / Team' : 'Operator'}>
                {enableTeams ? (
                  <div className="space-y-1.5">
                    <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setAssignMode('operators')
                          setTeamName('')
                        }}
                        className={cn(
                          'rounded px-2 py-0.5 font-semibold transition',
                          assignMode === 'operators' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500',
                        )}
                      >
                        Operator(s)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAssignMode('team')
                          setSelectedOperators([])
                          setOperatorName('')
                        }}
                        className={cn(
                          'rounded px-2 py-0.5 font-semibold transition',
                          assignMode === 'team' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500',
                        )}
                      >
                        Team
                      </button>
                    </div>
                    {assignMode === 'team' ? (
                      <SearchableSelect
                        value={teamName}
                        onChange={setTeamName}
                        options={teamOptions}
                        placeholder="Select team…"
                        searchPlaceholder="Search teams…"
                      />
                    ) : (
                      <div className="space-y-1.5">
                        <SearchableSelect
                          value=""
                          onChange={(val) => {
                            if (!val) return
                            setSelectedOperators((prev) => (prev.includes(val) ? prev : [...prev, val]))
                          }}
                          options={operatorOptions.filter((row) => !assignedOperators.includes(row.value))}
                          placeholder={assignedOperators.length ? 'Add another operator…' : 'Select operator…'}
                          searchPlaceholder="Search operators…"
                        />
                        {assignedOperators.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {assignedOperators.map((op) => (
                              <button
                                key={op}
                                type="button"
                                onClick={() => setSelectedOperators((prev) => prev.filter((item) => item !== op))}
                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                                title="Remove operator"
                              >
                                {op} ×
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : (
                  <SearchableSelect
                    value={operatorName}
                    onChange={setOperatorName}
                    options={operatorOptions}
                    placeholder="Select operator…"
                    searchPlaceholder="Search operator…"
                  />
                )}
              </Field>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_72px_72px_auto] sm:items-end">
              <div className="grid grid-cols-[minmax(0,1fr)_88px] items-end gap-2 sm:contents">
                <Field label="Colour">
                  <SearchableSelect
                    value={pickColor}
                    onChange={(value) => {
                      setPickColor(value)
                      setLineError('')
                    }}
                    options={colorOptions.filter((row) => !colorLines.some((line) => line.color === row.value))}
                    placeholder="Select colour…"
                    searchPlaceholder="Search colour…"
                  />
                </Field>
                <Field label="Kg">
                  <input
                    inputMode="decimal"
                    className="dgn-input"
                    value={pickKg}
                    onChange={(e) => {
                      setPickKg(e.target.value)
                      setLineError('')
                    }}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:contents">
                <Field label="Waste">
                  <input
                    inputMode="decimal"
                    className="dgn-input"
                    value={pickWaste}
                    onChange={(e) => {
                      setPickWaste(e.target.value)
                      setLineError('')
                    }}
                  />
                </Field>
                <Button
                  type="button"
                  className="h-10 w-auto shrink-0 px-3 text-xs font-semibold"
                  onClick={() => {
                    const qty = Number(pickKg)
                    const wasteQty = Number(pickWaste || 0)
                    if (!pickColor) {
                      setLineError('Choose a colour.')
                      return
                    }
                    if (!(qty > 0) && !(wasteQty > 0)) {
                      setLineError('Enter kg for this colour.')
                      return
                    }
                    if (colorLines.some((line) => line.color === pickColor)) {
                      setLineError('That colour is already on this record.')
                      return
                    }
                    const take = +(qty + wasteQty).toFixed(3)
                    if (take - selectedColorLeft > 0.001) {
                      setLineError(`${colorName(pickColor)} only has ${kg(selectedColorLeft)} left on this batch.`)
                      return
                    }
                    const nextTotal = +(thisRun + take).toFixed(3)
                    if (nextTotal - remaining > 0.001) {
                      setLineError(`Only ${kg(remaining)} remaining on this batch.`)
                      return
                    }
                    setLineError('')
                    setError('')
                    setColorLines((prev) => [...prev, { color: pickColor, qtyKg: +qty.toFixed(3), qtyWaste: +wasteQty.toFixed(3), method: sievingEnabled && stage === 'washing' ? 'WASHING' : undefined }])
                    setPickColor('')
                    setPickKg('')
                    setPickWaste('')
                  }}
                >
                  Add colour
                </Button>
              </div>
            </div>
            {pickColor ? (
              <p className="mt-2 text-xs font-semibold text-zinc-700">
                {colorName(pickColor)} remaining: {kg(selectedColorLeft)}
              </p>
            ) : null}
            {shownLineError ? <p className="mt-1 text-xs font-semibold text-red-600">{shownLineError}</p> : null}
            {colorLines.length > 0 ? (
              <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200">
                <table className="w-full text-sm">
                  <thead className="bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Colour</th>
                      {stage === 'washing' && sievingEnabled ? <th className="px-3 py-2 text-left">Method</th> : null}
                      <th className="px-3 py-2 text-right">Kg</th>
                      <th className="px-3 py-2 text-right">Waste</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {colorLines.map((line) => {
                      const left = Number(colorRemaining.find((row) => row.color === line.color)?.qtyRemaining || 0)
                      const take = +(line.qtyKg + Number(line.qtyWaste || 0)).toFixed(3)
                      const over = take - left > 0.001
                      return (
                        <tr key={line.color} className="border-t border-zinc-100">
                          <td className="px-3 py-2 font-semibold">
                            {colorName(line.color)}
                            <p className={cn('mt-0.5 text-[11px] font-medium', over ? 'text-red-600' : 'text-zinc-500')}>
                              {over
                                ? `${colorName(line.color)} only has ${kg(left)} left on this batch.`
                                : `${kg(left)} left`}
                            </p>
                          </td>
                          {stage === 'washing' && sievingEnabled ? (
                            <td className="px-3 py-2">
                              <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
                                {(['WASHING', 'SIEVING'] as const).map((method) => (
                                  <button
                                    key={method}
                                    type="button"
                                    onClick={() =>
                                      setColorLines((prev) =>
                                        prev.map((row) => (row.color === line.color ? { ...row, method } : row)),
                                      )
                                    }
                                    className={cn(
                                      'rounded px-2 py-0.5 text-[11px] font-semibold',
                                      (line.method || 'WASHING') === method ? 'bg-zinc-900 text-white' : 'text-zinc-600',
                                    )}
                                  >
                                    {method === 'WASHING' ? 'Wash' : 'Sieve'}
                                  </button>
                                ))}
                              </div>
                            </td>
                          ) : null}
                          <td className="px-3 py-2 text-right font-mono">{kg(line.qtyKg)}</td>
                          <td className="px-3 py-2 text-right font-mono">{kg(Number(line.qtyWaste || 0))}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              className="text-xs font-semibold text-red-600"
                              onClick={() => setColorLines((prev) => prev.filter((row) => row.color !== line.color))}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
            <div className="mt-3 grid max-w-md gap-3 sm:grid-cols-2">
              <Field label={stage === 'washing' && sievingEnabled ? 'Washing labour / kg (₦)' : 'Labour rate / kg (₦)'}>
                <NairaAmountInput value={labourRate} onChange={setLabourRate} placeholder="0" />
              </Field>
              {stage === 'washing' && sievingEnabled ? (
                <Field label="Sieving labour / kg (₦)">
                  <NairaAmountInput value={sievingLabourRate} onChange={setSievingLabourRate} placeholder="0" />
                </Field>
              ) : null}
            </div>
            {showLabourPreview ? (
              <div className="mt-3 space-y-1.5">
                {sievingEnabled && stage === 'washing' ? (
                  <>
                    {washRate > 0 ? (
                      <div className="flex items-center justify-between rounded-md border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-medium text-emerald-900">
                        <span>
                          Calculated washing labour (₦{washRate.toLocaleString()}/kg × {washedUsableKg.toLocaleString()} kg):
                        </span>
                        <span className="font-bold text-emerald-700">
                          ₦{washingLabourTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ) : null}
                    {sieveRate > 0 ? (
                      <div className="flex items-center justify-between rounded-md border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-medium text-emerald-900">
                        <span>
                          Calculated sieving labour (₦{sieveRate.toLocaleString()}/kg × {sievedUsableKg.toLocaleString()} kg):
                        </span>
                        <span className="font-bold text-emerald-700">
                          ₦{sievingLabourTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between rounded-md border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-medium text-emerald-900">
                      <span>All labour:</span>
                      <span className="font-bold text-emerald-700">
                        ₦{allLabourTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between rounded-md border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-medium text-emerald-900">
                    <span>
                      Calculated {labourStageName} labour (₦{washRate.toLocaleString()}/kg × {usable.toLocaleString()} kg):
                    </span>
                    <span className="font-bold text-emerald-700">
                      ₦{allLabourTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
              </div>
            ) : null}
            {shownLineError ? <p className="mt-3 text-xs font-semibold text-red-600">{shownLineError}</p> : null}
            {error && error !== shownLineError ? <p className="mt-3 text-xs font-semibold text-red-600">{error}</p> : null}
            <Button
              className="mt-4 h-9 w-full text-xs font-semibold sm:w-auto"
              disabled={!colorLines.length || thisRun - remaining > 0.001 || !assignedWorker || record.isPending}
              onClick={() => {
                if (!assignedWorker) {
                  setError('Choose the operator or team that worked this run.')
                  return
                }
                for (const line of colorLines) {
                  const left = Number(colorRemaining.find((row) => row.color === line.color)?.qtyRemaining || 0)
                  const take = +(line.qtyKg + Number(line.qtyWaste || 0)).toFixed(3)
                  if (take - left > 0.001) {
                    setLineError(`${colorName(line.color)} only has ${kg(left)} left on this batch.`)
                    return
                  }
                }
                setError('')
                setMessage('')
                record.mutate()
              }}
            >
              {record.isPending ? 'Saving…' : isRecrushing ? 'Save re-crushing record' : isRecycling ? 'Save recycling record' : sievingEnabled ? 'Save wash / sieve record' : 'Save wash record'}
            </Button>
          </Card>
        ) : null}

        <Card>
          <p className="text-sm font-semibold text-zinc-900">{isRecrushing ? 'Re-crushing records' : isRecycling ? 'Recycling records' : sievingEnabled ? 'Wash / sieve records' : 'Wash records'}</p>
          {records.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">No records yet. Saves stay on this same batch.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {records.map((row) => (
                <div key={row.id} className="rounded-lg border border-zinc-200 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-zinc-900">{row.recordedAt ? formatDate(row.recordedAt) : '—'}</p>
                    <p className="text-xs text-zinc-500">
                      {kg(row.qtyUsable)}
                      {row.qtyWaste > 0.001 ? ` · waste ${kg(row.qtyWaste)}` : ''}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    {(row.colors || [])
                      .map((line) => {
                        const method = String(line.method || '').toUpperCase() === 'SIEVING' ? 'sieved' : stage === 'washing' && sievingEnabled ? 'washed' : ''
                        return `${colorName(line.color)} ${line.qtyUsable ?? line.qtyKg ?? 0} kg${method ? ` ${method}` : ''}`
                      })
                      .join(' · ')}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {[row.teamName ? `Team ${row.teamName}` : workerLabel(row) ? `Operator ${workerLabel(row)}` : null, row.machineName]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {isRecycling && open && nothingLeftToRecord ? (
          <Card>
            <p className="text-sm font-semibold text-zinc-900">Close this batch</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              There is nothing left to record on {session.batLabel}. Close this batch, then start a new batch from crushing.
            </p>
            {error ? <p className="mt-2 text-xs font-semibold text-red-600">{error}</p> : null}
            <Button
              className="mt-3 h-9 w-full text-xs font-semibold sm:w-auto"
              disabled={closeBatch.isPending}
              onClick={() => {
                setError('')
                setMessage('')
                closeBatch.mutate()
              }}
            >
              {closeBatch.isPending ? 'Closing…' : 'Close this batch'}
            </Button>
          </Card>
        ) : isRecycling && open && remaining <= 0.001 && closeBlockedReason ? (
          <Card>
            <p className="text-sm font-semibold text-zinc-900">Batch still open</p>
            <p className="mt-0.5 text-xs text-zinc-500">{closeBlockedReason} Close this batch on recycling when there is nothing left to record.</p>
          </Card>
        ) : session.outputBatchNumber && !isRecycling ? (
          <p className="text-xs text-zinc-500">
            Close this batch on{' '}
            <Link className="font-semibold text-[var(--accent-strong)] hover:underline" to={`/process/recycling/sessions/${session.id}`}>
              recycling
            </Link>
            {' '}when there is nothing left to record.
          </p>
        ) : null}

        {error && !(open && remaining > 0.001 && canSave) ? <p className="text-xs font-semibold text-red-600">{error}</p> : null}
        {message ? <p className="text-xs font-semibold text-emerald-700">{message}</p> : null}
      </div>
    </PageLayout>
  )
}
