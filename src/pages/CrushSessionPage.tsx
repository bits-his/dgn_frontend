import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Loader2, Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, Field, NairaAmountInput } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { ColorCombobox } from '@/components/ui/color-combobox'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { ProcessingWalletPayBox } from '@/components/ProcessingWalletPayBox'
import { useAuthStore } from '@/stores/auth-store'
import { useOperators } from '@/lib/useOperators'
import { formatApiErrors } from '@/lib/errors'
import { colorName, type InputBatch } from '@/pages/ProcessStagePage'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

type ColorLine = { color: string; qtyKg: number }

type CrushInput = {
  id: number
  batchId: number
  batchNumber: string
  batchType: string
  qtyAdded: number
  qtyConsumed: number
  qtyReturned: number
  qtyScrapWaste: number
  qtyOnCrusher: number
  canRecordScrapWaste?: boolean
}

type CrushRecord = {
  id: number
  outputBatchNumber: string | null
  qtyConsumed: number
  qtyUsable: number
  qtyWaste: number
  colors: ColorLine[]
  machineName?: string | null
  operatorName?: string | null
  teamName?: string | null
  recordedAt?: string | null
  notes?: string | null
  kind?: 'CRUSH' | 'REMAINING_WASTE' | string
}

type CrushSession = {
  id: number
  sessionNumber: string
  status: string
  machineName?: string | null
  operatorName?: string | null
  notes?: string | null
  startedAt?: string | null
  closedAt?: string | null
  qtyOnCrusher: number
  qtyConsumed: number
  qtyUsable: number
  qtyWaste: number
  qtyRemainingWaste?: number
  qtyScrapWaste?: number
  outputBatchNumber?: string | null
  outputBatchOpen?: boolean
  batName?: string | null
  batLabel?: string
  inputs: CrushInput[]
  records: CrushRecord[]
}

function apiErr(err: unknown) {
  const res = (err as { response?: { data?: { errors?: Record<string, string>; err?: string; message?: string } } })?.response
  const items = formatApiErrors(res?.data?.errors, res?.data?.err || res?.data?.message || 'Could not save this crush.')
  return items.map((item) => item.message).join(' ') || 'Could not save this crush.'
}

function kg(value: number) {
  return `${Number(value || 0).toLocaleString()} kg`
}

function workerLabel(row: { operatorName?: string | null; teamName?: string | null }) {
  if (row.teamName) return row.teamName
  return row.operatorName || ''
}

function useCrushLookups() {
  const enableTeams = Boolean(useAuthStore((s) => s.user?.organization?.enableTeams))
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
  const machineOptions = useMemo(() => {
    const list = machines.data || []
    return list
      .filter((m) => {
        const combined = `${m.machineType || ''} ${m.name || ''} ${m.code || ''}`.toUpperCase()
        return combined.includes('CRUSHER') || (combined.includes('CRUSH') && !combined.includes('RECRUSH'))
      })
      .map((m) => ({ value: m.name, label: m.name, sublabel: m.code ? `Code: ${m.code}` : undefined }))
  }, [machines.data])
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
  return { enableTeams, machineOptions, operatorOptions, teamOptions }
}

export function CrushSessionStartPage() {
  const openCrushing = Boolean(useAuthStore((s) => s.user)?.organization?.enableOpenCrushing)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preset = searchParams.get('batch') || ''
  const [batchNumber, setBatchNumber] = useState(preset)
  const [batName, setBatName] = useState('')
  const [error, setError] = useState('')

  const inputs = useQuery({
    queryKey: ['process-inputs', 'crushing'],
    queryFn: async () => {
      const { data } = await api.get('/process/crushing/inputs')
      return (data.data || []) as InputBatch[]
    },
  })
  const openSessions = useQuery({
    queryKey: ['crush-sessions', 'OPEN'],
    queryFn: async () => {
      const { data } = await api.get('/process/crushing/sessions', { params: { status: 'OPEN' } })
      return (data.data || []) as CrushSession[]
    },
  })

  const selected = (inputs.data || []).find((row) => row.batchNumber === batchNumber) || null
  const available = Number(selected?.availableKg ?? selected?.qtyRemaining ?? 0)

  const start = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/process/crushing/sessions', { batchNumber, batName: batName.trim() || undefined })
      return data.data as CrushSession
    },
    onSuccess: (session) => navigate(`/process/crushing/sessions/${session.id}`),
    onError: (err) => setError(apiErr(err)),
  })

  if (!openCrushing) {
    return <Navigate to="/process/crushing" replace />
  }

  return (
    <PageLayout
      title="Start crush"
      description="Give this batch a name, then start with one scrap lot. You can add another lot later."
      back
      backLabel="Crushing"
      onBack={() => navigate('/process/crushing')}
    >
      <div className="space-y-4">
        {(openSessions.data || []).length > 0 && (
          <Card>
            <p className="text-sm font-semibold text-zinc-900">Open crushes</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Continue an open crush if this lot belongs on the same machine run.
            </p>
            <div className="mt-3 space-y-2">
              {(openSessions.data || []).map((session) => (
                <div
                  key={session.id}
                  className="flex flex-col gap-2 rounded-lg border border-zinc-200 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{session.batLabel || session.sessionNumber}</p>
                    <p className="text-xs text-zinc-500">
                      {session.inputs.length <= 1
                        ? `${session.inputs[0]?.batchNumber || ''} · ${kg(session.qtyOnCrusher)} on crusher`.replace(/^ · /, '')
                        : `${session.inputs.length} lots · ${kg(session.qtyOnCrusher)} on crusher`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" className="h-8 w-full text-xs sm:w-auto" asChild>
                    <Link to={`/process/crushing/sessions/${session.id}${batchNumber ? `?batch=${encodeURIComponent(batchNumber)}` : ''}`}>
                      Continue
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card>
          <Field label="Batch name">
            <input
              className="dgn-input"
              value={batName}
              onChange={(e) => setBatName(e.target.value)}
              placeholder="batch-1a"
            />
          </Field>
          <div className="mt-3">
          <Field label="Scrap lot">
            <SearchableSelect
              value={batchNumber}
              onChange={setBatchNumber}
              options={(inputs.data || []).map((row) => ({
                value: row.batchNumber,
                label: row.batchNumber,
                sublabel: `${kg(Number(row.availableKg ?? row.qtyRemaining))} available`,
              }))}
              placeholder="Select scrap lot…"
              searchPlaceholder="Search batch…"
            />
          </Field>
          </div>
          {available > 0 ? (
            <p className="mt-2 text-xs text-zinc-500">The whole remaining lot goes on the crusher: {kg(available)}</p>
          ) : null}
          {error ? <p className="mt-3 text-xs font-semibold text-red-600">{error}</p> : null}
          <Button
            className="mt-4 h-9 w-full text-xs font-semibold sm:w-auto"
            disabled={!batchNumber || start.isPending}
            onClick={() => {
              setError('')
              start.mutate()
            }}
          >
            {start.isPending ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Opening…
              </>
            ) : (
              'Start crush'
            )}
          </Button>
        </Card>
      </div>
    </PageLayout>
  )
}

export function CrushSessionPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const walletEnabled = useAuthStore((s) => s.user?.organization?.enableWallet !== false)
  const openCrushing = Boolean(useAuthStore((s) => s.user)?.organization?.enableOpenCrushing)
  const { enableTeams, machineOptions, operatorOptions, teamOptions } = useCrushLookups()
  const presetBatch = searchParams.get('batch') || ''
  const [showAddLot, setShowAddLot] = useState(Boolean(presetBatch))
  const [addBatch, setAddBatch] = useState(presetBatch)
  const [pickColor, setPickColor] = useState('')
  const [pickKg, setPickKg] = useState('')
  const [colorLines, setColorLines] = useState<ColorLine[]>([])
  const [labourRate, setLabourRate] = useState('')
  const [loadingCost, setLoadingCost] = useState('')
  const [transportCost, setTransportCost] = useState('')
  const [otherCost, setOtherCost] = useState('')
  const [machineName, setMachineName] = useState('')
  const [operatorName, setOperatorName] = useState('')
  const [assignMode, setAssignMode] = useState<'operators' | 'team'>('operators')
  const [selectedOperators, setSelectedOperators] = useState<string[]>([])
  const [teamName, setTeamName] = useState('')
  const [payFromWallet, setPayFromWallet] = useState(walletEnabled)
  const [wasteDraft, setWasteDraft] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [recordsOpen, setRecordsOpen] = useState(true)

  const sessionQuery = useQuery({
    queryKey: ['crush-session', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/process/crushing/sessions/${id}`)
      return data.data as CrushSession
    },
  })
  const inputs = useQuery({
    queryKey: ['process-inputs', 'crushing'],
    queryFn: async () => {
      const { data } = await api.get('/process/crushing/inputs')
      return (data.data || []) as InputBatch[]
    },
  })

  const session = sessionQuery.data
  const open = session?.status === 'OPEN'
  const onCrusher = Number(session?.qtyOnCrusher || 0)
  const usable = colorLines.reduce((sum, line) => sum + line.qtyKg, 0)
  const thisCrush = +usable.toFixed(3)
  const assignedOperators = selectedOperators.length
    ? selectedOperators
    : (session?.operatorName || operatorName || '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
  const assignedTeam = teamName
  const assignedWorker =
    enableTeams && assignMode === 'team'
      ? assignedTeam
      : assignedOperators.join(', ') || operatorName || session?.operatorName || ''

  const lastCrushTeam = [...(session?.records || [])]
    .reverse()
    .find((row) => row.kind !== 'REMAINING_WASTE')?.teamName

  useEffect(() => {
    if (!enableTeams || !lastCrushTeam) return
    setAssignMode('team')
    setTeamName(lastCrushTeam)
    setSelectedOperators([])
  }, [enableTeams, lastCrushTeam])

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['crush-session', id] })
    await queryClient.invalidateQueries({ queryKey: ['crush-sessions'] })
    await queryClient.invalidateQueries({ queryKey: ['process-inputs'] })
  }

  const addLot = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/process/crushing/sessions/${id}/inputs`, {
        batchNumber: addBatch,
      })
      return data.data as CrushSession
    },
    onSuccess: async () => {
      setAddBatch('')
      setShowAddLot(false)
      setMessage('Lot added to this crush.')
      await refresh()
    },
    onError: (err) => setError(apiErr(err)),
  })

  const saveScrapWaste = useMutation({
    mutationFn: async ({ inputId, qtyWaste: kgWaste }: { inputId: number; qtyWaste: number }) => {
      const { data } = await api.post(`/process/crushing/sessions/${id}/waste`, {
        inputId,
        qtyWaste: kgWaste,
      })
      return data as { data: CrushSession; message?: string }
    },
    onSuccess: async (res, vars) => {
      setWasteDraft((prev) => ({ ...prev, [vars.inputId]: '' }))
      setMessage(res.message || 'Scrap waste saved.')
      await refresh()
    },
    onError: (err) => setError(apiErr(err)),
  })

  const record = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/process/crushing/sessions/${id}/record`, {
        colorLines,
        labourRatePerKg: labourRate === '' ? undefined : Number(labourRate),
        loadingCost: loadingCost === '' ? 0 : Number(loadingCost),
        transportCost: transportCost === '' ? 0 : Number(transportCost),
        otherCost: otherCost === '' ? 0 : Number(otherCost),
        machineName: machineName || session?.machineName,
        operatorName: assignedWorker,
        teamName: enableTeams && assignMode === 'team' ? assignedTeam : undefined,
        payFromProcessingWallet: walletEnabled && payFromWallet,
      })
      return data as { data: CrushSession; message?: string; batchNumber?: string }
    },
    onSuccess: async (res) => {
      setColorLines([])
      setMessage(res.message || 'Crush recorded. It stays here until you close.')
      await refresh()
    },
    onError: (err) => setError(apiErr(err)),
  })

  const markRemainingWaste = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/process/crushing/sessions/${id}/remaining-waste`, {})
      return data as { data: CrushSession; message?: string }
    },
    onSuccess: async (res) => {
      setMessage(res.message || 'Remaining kg marked as crush waste.')
      await refresh()
    },
    onError: (err) => setError(apiErr(err)),
  })

  const close = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/process/crushing/sessions/${id}/close`, {})
      return data as { data: CrushSession; message?: string }
    },
    onSuccess: async (res) => {
      setMessage(res.message || 'Crush closed. The batch stays open for washing and recycling.')
      await refresh()
    },
    onError: (err) => setError(apiErr(err)),
  })

  if (!openCrushing) {
    return <Navigate to="/process/crushing" replace />
  }
  if (sessionQuery.isLoading) {
    return (
      <PageLayout title="Crush" back onBack={() => navigate('/process/crushing')}>
        <p className="text-sm text-zinc-500">Loading crush…</p>
      </PageLayout>
    )
  }
  if (!session) {
    return (
      <PageLayout title="Crush" back onBack={() => navigate('/process/crushing')}>
        <p className="text-sm text-red-600">This crush was not found.</p>
      </PageLayout>
    )
  }

  const wasteControls = (row: CrushInput) =>
    open && row.canRecordScrapWaste && row.qtyOnCrusher > 0.001 ? (
      <div className="flex w-full min-w-0 items-center gap-1.5">
        <input
          inputMode="decimal"
          className="dgn-input h-8 min-w-0 flex-1 text-xs"
          placeholder="Waste kg"
          value={wasteDraft[row.id] || ''}
          onChange={(e) => setWasteDraft((prev) => ({ ...prev, [row.id]: e.target.value }))}
        />
        <Button
          size="sm"
          variant="outline"
          className="h-8 shrink-0 px-2 text-xs"
          disabled={saveScrapWaste.isPending || !(Number(wasteDraft[row.id] || 0) > 0)}
          onClick={() => {
            setError('')
            setMessage('')
            saveScrapWaste.mutate({ inputId: row.id, qtyWaste: Number(wasteDraft[row.id]) })
          }}
        >
          Save waste
        </Button>
      </div>
    ) : null

  return (
    <PageLayout
      title={session.batLabel || session.sessionNumber}
      description={
        open
          ? `${session.sessionNumber} · Add scrap lots and save crush records on this batch. Close the batch on recycling.`
          : `${session.sessionNumber} · This crush is closed. Washing and recycling stay on this batch. Close the batch on recycling.`
      }
      back
      backLabel="Crushing"
      onBack={() => navigate('/process/crushing')}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['On crusher', kg(session.qtyOnCrusher)],
            ['Crushed', kg(session.qtyUsable)],
            ['Remaining', kg(session.qtyOnCrusher)],
            ['Status', session.status === 'OPEN' ? 'Open' : 'Closed'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-zinc-200 bg-white px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{label}</p>
              <p className="mt-0.5 text-sm font-bold font-mono text-zinc-900">{value}</p>
            </div>
          ))}
        </div>

        <Card>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900">Lots on this crush</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                If scrap waste was not recorded earlier, enter it on that lot.  
              </p>
            </div>
            {open ? (
              <Button
                size="sm"
                variant="outline"
                className="h-8 shrink-0 px-2.5 text-xs"
                onClick={() => {
                  setShowAddLot((prev) => !prev)
                  setError('')
                }}
              >
                <Plus className="size-3.5" />
                Add lot
              </Button>
            ) : null}
          </div>

          {open && showAddLot ? (
            <div className="mt-3 flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Field label="Lot">
                  <SearchableSelect
                    value={addBatch}
                    onChange={setAddBatch}
                    options={(inputs.data || []).map((row) => ({
                      value: row.batchNumber,
                      label: row.batchNumber,
                      sublabel: `${kg(Number(row.availableKg ?? row.qtyRemaining))} available`,
                    }))}
                    placeholder="Select lot…"
                    searchPlaceholder="Search batch…"
                  />
                </Field>
              </div>
              <Button
                className="h-10 w-full text-xs font-semibold sm:w-auto"
                disabled={!addBatch || addLot.isPending}
                onClick={() => {
                  setError('')
                  setMessage('')
                  addLot.mutate()
                }}
              >
                {addLot.isPending ? 'Adding…' : 'Add'}
              </Button>
            </div>
          ) : null}

          <div className="mt-3 space-y-2">
            {session.inputs.map((row) => (
              <div
                key={row.id}
                className="min-w-0 overflow-hidden rounded-xl border border-zinc-200 px-3 py-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link className="text-sm font-semibold text-[var(--accent-strong)] hover:underline" to={`/batches/${row.batchNumber}`}>
                      {row.batchNumber}
                    </Link>
                    {row.qtyScrapWaste > 0 ? (
                      <p className="mt-0.5 text-[11px] text-zinc-500">Scrap waste {kg(row.qtyScrapWaste)}</p>
                    ) : null}
                  </div>
                  <p className="shrink-0 pt-0.5 text-right text-xs font-mono font-semibold text-zinc-900">
                    {kg(row.qtyAdded)}
                  </p>
                </div>
                {wasteControls(row) ? <div className="mt-2 sm:max-w-xs">{wasteControls(row)}</div> : null}
              </div>
            ))}
          </div>
        </Card>

        {open ? (
          <Card>
            <p className="text-sm font-semibold text-zinc-900">Record this crush</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Weigh the crushed colours now. Saving adds a crush record on this batch.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Crusher machine">
                <SearchableSelect
                  value={machineName || session.machineName || ''}
                  onChange={setMachineName}
                  options={machineOptions}
                  placeholder="Select crusher…"
                  searchPlaceholder="Search machine…"
                />
              </Field>
              <Field label={enableTeams ? 'Crusher operator / Team' : 'Crusher operator'}>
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
                          assignMode === 'operators' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800',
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
                          assignMode === 'team' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800',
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
                            setSelectedOperators((prev) => {
                              const base = prev.length
                                ? prev
                                : (session.operatorName || '')
                                    .split(',')
                                    .map((name) => name.trim())
                                    .filter(Boolean)
                              return base.includes(val) ? base : [...base, val]
                            })
                          }}
                          options={operatorOptions.filter((row) => !assignedOperators.includes(row.value))}
                          placeholder={assignedOperators.length ? 'Add another operator…' : 'Select operator…'}
                          searchPlaceholder="Search operators by name or code…"
                        />
                        {assignedOperators.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {assignedOperators.map((op) => (
                              <button
                                key={op}
                                type="button"
                                onClick={() => {
                                  setSelectedOperators((prev) => {
                                    const base = prev.length ? prev : assignedOperators
                                    return base.filter((item) => item !== op)
                                  })
                                  setOperatorName('')
                                }}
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
                    value={operatorName || session.operatorName || ''}
                    onChange={setOperatorName}
                    options={operatorOptions}
                    placeholder="Select operator…"
                    searchPlaceholder="Search operator…"
                  />
                )}
              </Field>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_120px_auto] sm:items-end">
              <Field label="Colour">
                <ColorCombobox value={pickColor} onChange={setPickColor} />
              </Field>
              <Field label="Kg">
                <input inputMode="decimal" className="dgn-input" value={pickKg} onChange={(e) => setPickKg(e.target.value)} />
              </Field>
              <Button
                type="button"
                className="h-10 w-full text-xs font-semibold sm:w-auto"
                onClick={() => {
                  const qty = Number(pickKg)
                  if (!pickColor) {
                    setError('Choose a colour.')
                    return
                  }
                  if (!(qty > 0)) {
                    setError('Enter kg for this colour.')
                    return
                  }
                  if (colorLines.some((line) => line.color === pickColor)) {
                    setError('That colour is already on this record.')
                    return
                  }
                  const nextTotal = +(thisCrush + qty).toFixed(3)
                  if (nextTotal - onCrusher > 0.001) {
                    const left = Math.max(0, +(onCrusher - thisCrush).toFixed(3))
                    setError(left > 0.001 ? `Only ${kg(left)} remaining on this crush.` : 'No kg remaining on this crush.')
                    return
                  }
                  setError('')
                  setColorLines((prev) => [...prev, { color: pickColor, qtyKg: +qty.toFixed(3) }])
                  setPickColor('')
                  setPickKg('')
                }}
              >
                Add colour
              </Button>
            </div>
            {colorLines.length > 0 ? (
              <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200">
                <table className="w-full text-sm">
                  <thead className="bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Colour</th>
                      <th className="px-3 py-2 text-right">Kg</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {colorLines.map((line) => (
                      <tr key={line.color} className="border-t border-zinc-100">
                        <td className="px-3 py-2 font-semibold">{colorName(line.color)}</td>
                        <td className="px-3 py-2 text-right font-mono">{kg(line.qtyKg)}</td>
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
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {error ? <p className="mt-3 text-xs font-semibold text-red-600">{error}</p> : null}
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Field label="Labour rate / kg (₦)">
                <NairaAmountInput value={labourRate} onChange={setLabourRate} placeholder="0" />
              </Field>
              <Field label="Loading (₦)">
                <NairaAmountInput value={loadingCost} onChange={setLoadingCost} placeholder="0" />
              </Field>
              <Field label="Transport (₦)">
                <NairaAmountInput value={transportCost} onChange={setTransportCost} placeholder="0" />
              </Field>
              <Field label="Other (₦)">
                <NairaAmountInput value={otherCost} onChange={setOtherCost} placeholder="0" />
              </Field>
            </div>
            <div className="mt-3">
              <ProcessingWalletPayBox checked={payFromWallet} onChange={setPayFromWallet} />
            </div>
            <Button
              className="mt-4 h-9 w-full text-xs font-semibold sm:w-auto"
              disabled={!colorLines.length || thisCrush - onCrusher > 0.001 || !assignedWorker || record.isPending}
              onClick={() => {
                if (!assignedWorker) {
                  setError('Choose the operator or team that worked this crush.')
                  return
                }
                if (thisCrush - onCrusher > 0.001) {
                  setError(`Only ${kg(onCrusher)} remaining on this crush.`)
                  return
                }
                setError('')
                setMessage('')
                record.mutate()
              }}
            >
              {record.isPending ? 'Saving…' : 'Save crush record'}
            </Button>
          </Card>
        ) : null}

        <Card className="!overflow-hidden !p-0">
          <button
            type="button"
            className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-50 transition-colors"
            onClick={() => setRecordsOpen((openRecords) => !openRecords)}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900">Crush records</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Each save is a crush record with the operators or team that worked it.
              </p>
            </div>
            {recordsOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
            )}
          </button>
          {recordsOpen ? (
            <div className="border-t border-zinc-200 px-4 py-3">
              {Number(session.qtyRemainingWaste || 0) > 0.001 ? (
                <p className="text-xs font-semibold text-amber-800">
                  Remaining waste on this crush: {kg(Number(session.qtyRemainingWaste))}
                </p>
              ) : null}
              {session.records.length === 0 ? (
                <p className="mt-2 text-xs text-zinc-500">No crush recorded yet. The first save starts this batch.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {session.records.map((row) => {
                    const remainingWaste = row.kind === 'REMAINING_WASTE' || !(row.qtyUsable > 0)
                    const worker = workerLabel(row)
                    const recordedDate = row.recordedAt ? formatDate(row.recordedAt) : null
                    return (
                      <div
                        key={row.id}
                        className={cn(
                          'rounded-lg border px-3 py-2',
                          remainingWaste ? 'border-amber-200 bg-amber-50/70' : 'border-zinc-200',
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {remainingWaste ? (
                            <p className="font-semibold text-amber-950">Remaining waste</p>
                          ) : (
                            <p className="font-semibold text-zinc-900">{recordedDate || '—'}</p>
                          )}
                          <p className="text-xs text-zinc-500">
                            {remainingWaste ? `${kg(row.qtyWaste)} waste` : `${kg(row.qtyUsable)} crushed`}
                          </p>
                        </div>
                        {(row.colors || []).length > 0 ? (
                          <p className="mt-1 text-xs text-zinc-600">
                            {(row.colors || []).map((line) => `${colorName(line.color)} ${line.qtyKg} kg`).join(' · ')}
                          </p>
                        ) : remainingWaste ? (
                          <p className="mt-1 text-xs text-amber-900">
                            Leftover kg after crushing, marked as waste for this crush.
                          </p>
                        ) : null}
                        <p className="mt-1 text-xs text-zinc-500">
                          {[
                            row.teamName ? `Team ${row.teamName}` : worker ? `Operator ${worker}` : 'Operator not recorded',
                            row.machineName || null,
                            remainingWaste && recordedDate ? recordedDate : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        {!remainingWaste && row.qtyWaste > 0.001 ? (
                          <p className="mt-0.5 text-[11px] text-zinc-500">Waste on this record {kg(row.qtyWaste)}</p>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : null}
        </Card>

        {open ? (
          <Card>
            <p className="text-sm font-semibold text-zinc-900">Close crush</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {session.records.length
                ? 'Close when remaining is 0 kg.'
                : 'Cancel returns the lots.'}
            </p>
            <p className="mt-2 text-sm font-semibold text-zinc-900">
              Remaining: {kg(session.qtyOnCrusher)}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              {session.records.length > 0 && session.qtyOnCrusher > 0.001 ? (
                <Button
                  className="h-9 w-full text-xs font-semibold sm:w-auto"
                  variant="outline"
                  disabled={markRemainingWaste.isPending}
                  onClick={() => {
                    setError('')
                    setMessage('')
                    markRemainingWaste.mutate()
                  }}
                >
                  {markRemainingWaste.isPending ? 'Saving…' : 'Mark remaining as waste'}
                </Button>
              ) : null}
              <Button
                className="h-9 w-full text-xs font-semibold sm:w-auto"
                variant={session.records.length ? 'default' : 'outline'}
                disabled={close.isPending || (session.records.length > 0 && session.qtyOnCrusher > 0.001)}
                onClick={() => {
                  setError('')
                  setMessage('')
                  if (session.records.length > 0 && session.qtyOnCrusher > 0.001) {
                    setError('Remaining must be 0 kg.')
                    return
                  }
                  close.mutate()
                }}
              >
                {close.isPending ? 'Closing…' : session.records.length ? 'Close crush' : 'Cancel crush'}
              </Button>
            </div>
          </Card>
        ) : session.outputBatchOpen ? (
          <Card>
            <p className="text-sm font-semibold text-zinc-900">Batch still open</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Finish washing and recycling, then close the batch.
            </p>
          </Card>
        ) : null}

        {error ? <p className="text-xs font-semibold text-red-600">{error}</p> : null}
        {message ? <p className="text-xs font-semibold text-emerald-700">{message}</p> : null}
      </div>
    </PageLayout>
  )
}
