import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  CheckCircle2,
  GitMerge,
  Loader2,
  Plus,
  Recycle,
  Trash2,
  Warehouse,
} from 'lucide-react'
import { api } from '@/lib/api'
import { getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { ErrorBanner } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { ColorCombobox } from '@/components/ui/color-combobox'
import { formatApiErrors, type ErrorItem } from '@/lib/errors'
import { colorName } from '@/pages/ProcessStagePage'
import { cn } from '@/lib/utils'

type DamagedLot = {
  id: number
  kgRemaining?: number
  piecesRemaining: number
  qtyKg?: number
  productName?: string | null
  outputBatchNumber?: string | null
  sourceBatchNumber?: string | null
  sortColor?: string | null
  createdAt?: string | null
}

type RecycleTargetBatch = {
  id: number
  batchNumber: string
  batchType: string
  locationCode: string | null
  locationName: string
  sortColor: string | null
  availableKg: number
  businessDate: string | null
  colors: Array<{ color: string; qtyKg: number }>
}

type DamagedHistoryRow = {
  id: number
  batchNumber: string
  sortColor: string | null
  qtyKg: number
  qtyRemaining: number
  locationName: string
  locationCode: string | null
  businessDate: string | null
  createdAt: string | null
  notes: string | null
  colors: Array<{ color: string; qtyKg: number }>
}

type ColorLine = {
  color: string
  qtyKg: number
}

export function DamagedPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const isProductionOnly = user?.organization?.factoryType === 'PRODUCTION'
  const isInGroup = Boolean(
    user?.isGroupAdmin ||
      user?.organization?.parentId ||
      (user?.accessibleFactories?.length || 0) > 1,
  )

  const [mode, setMode] = useState<'recrush' | 'return'>(
    isProductionOnly && isInGroup ? 'return' : 'recrush',
  )
  const [targetMode, setTargetMode] = useState<'new_batch' | 'merge_batch'>('new_batch')
  const [targetBatchId, setTargetBatchId] = useState('')
  const [targetFactoryId, setTargetFactoryId] = useState('')
  const [pricePerKg, setPricePerKg] = useState('')
  const [selectedDamagedIds, setSelectedDamagedIds] = useState<number[]>([])
  const [selectionTouched, setSelectionTouched] = useState(false)

  const [colorLines, setColorLines] = useState<ColorLine[]>([])
  const [pickColor, setPickColor] = useState('')
  const [pickKg, setPickKg] = useState('')
  const [colorError, setColorError] = useState('')
  const [notes, setNotes] = useState('')
  const [labourRatePerKg, setLabourRatePerKg] = useState('')
  const [electricUnits, setElectricUnits] = useState('')
  const [otherCost, setOtherCost] = useState('')
  const [errors, setErrors] = useState<ErrorItem[]>([])
  const [success, setSuccess] = useState<{ text: string; linkTo: string; linkLabel: string } | null>(
    null,
  )
  const [saving, setSaving] = useState(false)

  const query = useQuery({
    queryKey: ['damaged-goods', orgId],
    queryFn: async () => {
      const { data } = await api.get('/production/damaged')
      return {
        openLots: (data.data || []) as DamagedLot[],
        history: (data.history || []) as DamagedHistoryRow[],
        recycleBatches: (data.recycleBatches || []) as RecycleTargetBatch[],
      }
    },
  })

  const sistersQuery = useQuery({
    queryKey: ['inter-company-sisters', orgId],
    enabled: isInGroup,
    queryFn: async () => {
      const { data } = await api.get('/inter-company/sisters')
      return (Array.isArray(data?.data) ? data.data : []) as Array<{
        id: number
        name: string
        factoryType?: string
      }>
    },
  })

  const recyclingFactories = useMemo(
    () =>
      (sistersQuery.data || []).filter(
        (f) => f.id !== orgId && (f.factoryType === 'RECYCLING' || f.factoryType === 'FULL'),
      ),
    [sistersQuery.data, orgId],
  )

  useEffect(() => {
    if (isProductionOnly && recyclingFactories.length > 0) {
      setMode('return')
    } else if (!isProductionOnly) {
      setMode('recrush')
    }
  }, [isProductionOnly, recyclingFactories.length, orgId])

  const openLots = query.data?.openLots || []
  const history = query.data?.history || []
  const recycleBatches = query.data?.recycleBatches || []

  useEffect(() => {
    if (!selectionTouched) {
      setSelectedDamagedIds(openLots.map((r) => r.id))
    } else {
      const validSet = new Set(openLots.map((r) => r.id))
      setSelectedDamagedIds((prev) => prev.filter((id) => validSet.has(id)))
    }
  }, [openLots, selectionTouched])

  const selectedLotsKg = useMemo(
    () =>
      +openLots
        .filter((r) => selectedDamagedIds.includes(r.id))
        .reduce((s, r) => s + Number(r.kgRemaining ?? r.piecesRemaining ?? 0), 0)
        .toFixed(3),
    [openLots, selectedDamagedIds],
  )

  const totalKg = useMemo(
    () => +colorLines.reduce((sum, line) => sum + Number(line.qtyKg || 0), 0).toFixed(3),
    [colorLines],
  )

  const labourTotal = useMemo(() => {
    const rate = Number(labourRatePerKg || 0)
    if (!(rate > 0) || !(totalKg > 0)) return 0
    return +(rate * totalKg).toFixed(2)
  }, [labourRatePerKg, totalKg])

  const selectedTargetBatch = useMemo(
    () => recycleBatches.find((b) => String(b.id) === targetBatchId) || null,
    [recycleBatches, targetBatchId],
  )

  function toggleLot(id: number) {
    setSelectionTouched(true)
    setSelectedDamagedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function toggleAllLots() {
    setSelectionTouched(true)
    if (selectedDamagedIds.length === openLots.length) {
      setSelectedDamagedIds([])
    } else {
      setSelectedDamagedIds(openLots.map((r) => r.id))
    }
  }

  function addColorLine() {
    setColorError('')
    const color = String(pickColor || '').toUpperCase().trim()
    const qtyKg = Number(pickKg)
    if (!color) {
      setColorError('Pick a colour.')
      return
    }
    if (!(qtyKg > 0)) {
      setColorError('Enter kg for this colour.')
      return
    }
    if (colorLines.some((line) => line.color === color)) {
      setColorError('That colour is already added.')
      return
    }
    setColorLines((prev) => [...prev, { color, qtyKg: +qtyKg.toFixed(3) }])
    setPickColor('')
    setPickKg('')
  }

  function removeColorLine(color: string) {
    setColorLines((prev) => prev.filter((line) => line.color !== color))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErrors([])
    setSuccess(null)

    if (!colorLines.length) {
      setErrors([{ label: 'Colours', message: 'Add at least one colour with kg.' }])
      return
    }

    if (mode === 'return') {
      const chosenId = targetFactoryId || (recyclingFactories[0] ? String(recyclingFactories[0].id) : '')
      if (!chosenId) {
        setErrors([{ label: 'Factory', message: 'Choose a recycling factory.' }])
        return
      }
      setSaving(true)
      try {
        const { data } = await api.post('/inter-company/orders', {
          buyerOrgId: Number(chosenId),
          orderType: 'DAMAGED_RETURN',
          damagedIds: openLots.length > 0 ? selectedDamagedIds : undefined,
          items: colorLines.map((l) => ({
            colorCode: l.color,
            dispatchedKg: l.qtyKg,
            unitPrice: Number(pricePerKg || 0),
          })),
          notes: notes.trim() || undefined,
        })
        const orderNum = data?.data?.orderNumber
        setSuccess({
          text: `${totalKg.toLocaleString()} kg sent to recycling factory${orderNum ? ` (${orderNum})` : ''}.`,
          linkTo: '/inter-company',
          linkLabel: 'View factory orders',
        })
        setColorLines([])
        setNotes('')
        setPricePerKg('')
        setSelectionTouched(false)
        await queryClient.invalidateQueries({ queryKey: ['ic-orders'] })
        await queryClient.invalidateQueries({ queryKey: ['damaged-goods'] })
      } catch (err: unknown) {
        const axiosErr = err as { response?: { data?: { err?: string; message?: string } } }
        setErrors(
          formatApiErrors(
            undefined,
            axiosErr.response?.data?.err ||
              axiosErr.response?.data?.message ||
              'Could not send damaged return.',
          ),
        )
      } finally {
        setSaving(false)
      }
      return
    }

    if (targetMode === 'merge_batch' && !targetBatchId) {
      setErrors([{ label: 'Batch', message: 'Pick an existing Recycle Store batch to join.' }])
      return
    }

    setSaving(true)
    try {
      const { data } = await api.post('/production/damaged/recrush', {
        colorLines,
        damagedIds: openLots.length > 0 ? selectedDamagedIds : undefined,
        targetMode,
        targetBatchId: targetMode === 'merge_batch' ? Number(targetBatchId) : undefined,
        destinationStore: isProductionOnly ? 'PROD_STORE' : 'RECYCLE_STORE',
        notes: notes.trim() || undefined,
        labourRatePerKg: Number(labourRatePerKg || 0) || undefined,
        electricUnits: Number(electricUnits || 0) || undefined,
        otherCost: Number(otherCost || 0) || undefined,
      })

      setSuccess({
        text: data.message || `${totalKg.toLocaleString()} kg moved to Recycle Store.`,
        linkTo: isProductionOnly ? '/production/store' : '/process/recycle-store',
        linkLabel: isProductionOnly ? 'Open material store' : 'Open recycle store',
      })
      setColorLines([])
      setPickColor('')
      setPickKg('')
      setNotes('')
      setLabourRatePerKg('')
      setElectricUnits('')
      setOtherCost('')
      setTargetBatchId('')
      setTargetMode('new_batch')
      setSelectionTouched(false)
      await queryClient.invalidateQueries({ queryKey: ['damaged-goods'] })
      await queryClient.invalidateQueries({ queryKey: ['recycle-store'] })
      await queryClient.invalidateQueries({ queryKey: ['production-store'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { errors?: Record<string, string>; message?: string; err?: string } }
      }
      setErrors(
        formatApiErrors(
          axiosErr.response?.data?.errors,
          axiosErr.response?.data?.message ||
            axiosErr.response?.data?.err ||
            'Re-crush could not be saved.',
        ),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageLayout
      title="Damaged"
      description="Weigh damaged plastic by colour (kg) to re-crush into Recycle Store or send to a sister recycling factory."
      actions={
        recyclingFactories.length > 0 ? (
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('recrush')}
              className={cn(
                'rounded-md px-2.5 py-1 font-semibold transition',
                mode === 'recrush' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900',
              )}
            >
              {isProductionOnly ? 'Re-crush (Material Store)' : 'Re-crush → Recycle Store'}
            </button>
            <button
              type="button"
              onClick={() => setMode('return')}
              className={cn(
                'rounded-md px-2.5 py-1 font-semibold transition',
                mode === 'return' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900',
              )}
            >
              Send to Sister Factory
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {success ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              <span>{success.text}</span>
            </div>
            <div className="flex items-center gap-3">
              <Link to={success.linkTo} className="font-semibold underline">
                {success.linkLabel} →
              </Link>
              {!isProductionOnly ? (
                <Link to="/process/recycling" className="font-semibold underline">
                  Go to Recycling →
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}

        <ErrorBanner items={errors} />

        {/* 1. Waiting damaged from production (kg) */}
        {openLots.length > 0 ? (
          <section className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedDamagedIds.length === openLots.length && openLots.length > 0}
                  onChange={toggleAllLots}
                  className="size-3.5 rounded border-zinc-300 accent-zinc-900 cursor-pointer"
                  aria-label="Select all damaged lots"
                />
                <h2 className="text-xs font-semibold text-zinc-900">
                  Damaged waiting from production ({openLots.length})
                </h2>
              </div>
              <span className="text-xs text-zinc-600 tabular-nums">
                Selected: <strong className="text-rose-700">{selectedLotsKg.toLocaleString()} kg</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-100 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="w-8 py-1.5 pl-3.5 pr-1"></th>
                    <th className="py-1.5 pr-3">Production Batch</th>
                    <th className="py-1.5 pr-3">Product</th>
                    <th className="py-1.5 pr-3">Date</th>
                    <th className="py-1.5 pr-3.5 text-right">Damaged (kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {openLots.map((lot) => {
                    const checked = selectedDamagedIds.includes(lot.id)
                    const kgVal = Number(lot.kgRemaining ?? lot.piecesRemaining ?? 0)
                    return (
                      <tr
                        key={lot.id}
                        onClick={() => toggleLot(lot.id)}
                        className={cn(
                          'cursor-pointer transition-colors hover:bg-zinc-50/70',
                          !checked && 'opacity-50',
                        )}
                      >
                        <td className="py-2 pl-3.5 pr-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleLot(lot.id)}
                            className="size-3.5 rounded border-zinc-300 accent-zinc-900 cursor-pointer"
                          />
                        </td>
                        <td className="py-2 pr-3 font-mono font-semibold text-zinc-900">
                          {lot.outputBatchNumber || lot.sourceBatchNumber || `#${lot.id}`}
                        </td>
                        <td className="py-2 pr-3 text-zinc-700">{lot.productName || '—'}</td>
                        <td className="py-2 pr-3 text-zinc-500 whitespace-nowrap">
                          {lot.createdAt ? new Date(lot.createdAt).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-2 pr-3.5 text-right font-mono font-semibold text-rose-700 tabular-nums">
                          {kgVal.toLocaleString()} kg
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {/* 2. Weigh by colour + destination */}
        <form onSubmit={submit} className="space-y-3">
          <section className="rounded-lg border border-zinc-200 bg-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                  Weigh damaged by colour
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Pick each colour and enter its weight in kg.
                </p>
              </div>
              <span className="text-xs font-semibold text-zinc-900 tabular-nums">
                Total: <strong className="text-emerald-700">{totalKg.toLocaleString()} kg</strong>
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 min-w-0">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Colour
                </label>
                <ColorCombobox
                  value={pickColor}
                  onChange={(code) => {
                    setPickColor(code)
                    setColorError('')
                    setTimeout(() => document.getElementById('damaged-pick-kg')?.focus(), 60)
                  }}
                  exclude={colorLines.map((l) => l.color)}
                  placeholder="Pick a colour…"
                />
              </div>
              <div className="sm:w-36">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Weight (kg)
                </label>
                <input
                  id="damaged-pick-kg"
                  inputMode="decimal"
                  className={cn(
                    'dgn-input h-9 w-full',
                    colorError && 'border-red-400 focus:border-red-500',
                  )}
                  placeholder="0.00"
                  value={pickKg}
                  onChange={(e) => {
                    setPickKg(e.target.value)
                    setColorError('')
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addColorLine())}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-9 px-3.5 text-xs font-semibold gap-1 shrink-0"
                onClick={addColorLine}
              >
                <Plus className="size-3.5" />
                Add
              </Button>
            </div>

            {colorError ? (
              <div className="flex items-center gap-2 rounded-md bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                <AlertCircle className="size-3.5 shrink-0" />
                <span>{colorError}</span>
              </div>
            ) : null}

            {colorLines.length > 0 ? (
              <div className="divide-y divide-zinc-100 rounded-md border border-zinc-100">
                {colorLines.map((line) => (
                  <div key={line.color} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <span className="font-medium text-zinc-900">{colorName(line.color)}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-zinc-800 tabular-nums">
                        {line.qtyKg.toLocaleString()} kg
                      </span>
                      <button
                        type="button"
                        onClick={() => removeColorLine(line.color)}
                        className="text-zinc-400 hover:text-red-600 transition-colors"
                        title="Remove colour"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          {/* 3. Batch placement & costs */}
          <section className="rounded-lg border border-zinc-200 bg-white p-3.5 space-y-3">
            {mode === 'recrush' ? (
              <>
                {!isProductionOnly ? (
                  <div className="space-y-2">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      How to store in Recycle Store
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetMode('new_batch')
                          setTargetBatchId('')
                        }}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition',
                          targetMode === 'new_batch'
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                        )}
                      >
                        <Warehouse className="size-3.5" />
                        One merged batch
                      </button>
                      <button
                        type="button"
                        disabled={recycleBatches.length === 0}
                        onClick={() => setTargetMode('merge_batch')}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition',
                          targetMode === 'merge_batch'
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                          recycleBatches.length === 0 && 'opacity-50 cursor-not-allowed',
                        )}
                      >
                        <GitMerge className="size-3.5" />
                        Join existing crushed batch ({recycleBatches.length})
                      </button>
                    </div>

                    {targetMode === 'merge_batch' ? (
                      <div className="space-y-1.5 pt-1">
                        <select
                          className="h-9 w-full rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900"
                          value={targetBatchId}
                          onChange={(e) => setTargetBatchId(e.target.value)}
                        >
                          <option value="">Choose batch in Recycle Store…</option>
                          {recycleBatches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.batchNumber} · {b.locationName} · {b.availableKg.toLocaleString()} kg
                              {b.colors.length
                                ? ` (${b.colors.map((c) => `${c.color} ${c.qtyKg}kg`).join(', ')})`
                                : b.sortColor
                                  ? ` (${b.sortColor})`
                                  : ''}
                            </option>
                          ))}
                        </select>
                        {selectedTargetBatch && selectedTargetBatch.colors.length > 0 ? (
                          <p className="text-[11px] text-zinc-500">
                            Currently in {selectedTargetBatch.batchNumber}:{' '}
                            {selectedTargetBatch.colors
                              .map((c) => `${colorName(c.color)} ${c.qtyKg} kg`)
                              .join(' · ')}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4 pt-1">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Labour / kg (₦)
                    </label>
                    <input
                      inputMode="decimal"
                      className="dgn-input h-9"
                      value={labourRatePerKg}
                      onChange={(e) => setLabourRatePerKg(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Electric units
                    </label>
                    <input
                      inputMode="decimal"
                      className="dgn-input h-9"
                      value={electricUnits}
                      onChange={(e) => setElectricUnits(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Other cost (₦)
                    </label>
                    <input
                      inputMode="decimal"
                      className="dgn-input h-9"
                      value={otherCost}
                      onChange={(e) => setOtherCost(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Note
                    </label>
                    <input
                      className="dgn-input h-9"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional note"
                    />
                  </div>
                </div>

                {labourTotal > 0 ? (
                  <p className="text-[11px] text-zinc-500">
                    Labour total: ₦{labourTotal.toLocaleString()} ({Number(labourRatePerKg).toLocaleString()}/kg × {totalKg.toLocaleString()} kg)
                  </p>
                ) : null}
              </>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Recycling factory
                  </label>
                  <select
                    className="h-9 w-full rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900"
                    value={targetFactoryId || (recyclingFactories[0] ? String(recyclingFactories[0].id) : '')}
                    onChange={(e) => setTargetFactoryId(e.target.value)}
                  >
                    {recyclingFactories.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Price / kg (₦ · optional)
                  </label>
                  <input
                    inputMode="decimal"
                    className="dgn-input h-9"
                    placeholder="0"
                    value={pricePerKg}
                    onChange={(e) => setPricePerKg(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Note
                  </label>
                  <input
                    className="dgn-input h-9"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note"
                  />
                </div>
              </div>
            )}

            <div className="pt-1 flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                disabled={saving || !colorLines.length}
                className="h-9 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
              >
                {saving ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : mode === 'return' ? (
                  <>
                    <Recycle className="size-3.5" />
                    <span>Send to Recycling Factory</span>
                  </>
                ) : targetMode === 'merge_batch' ? (
                  <>
                    <GitMerge className="size-3.5" />
                    <span>Join Batch in Recycle Store</span>
                  </>
                ) : (
                  <>
                    <Warehouse className="size-3.5" />
                    <span>{isProductionOnly ? 'Move to Material Store' : 'Move to Recycle Store'}</span>
                  </>
                )}
              </Button>
            </div>
          </section>
        </form>

        {/* 4. Recent re-crushed damaged batches */}
        {history.length > 0 ? (
          <section className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
            <div className="border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-800">Recent re-crushed damaged batches</h2>
              <span className="text-[11px] text-zinc-500">{history.length} recent</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-100 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="py-1.5 pl-3.5 pr-3">Batch</th>
                    <th className="py-1.5 pr-3">Store</th>
                    <th className="py-1.5 pr-3">Colours</th>
                    <th className="py-1.5 pr-3">Date</th>
                    <th className="py-1.5 pr-3 text-right">Weighed</th>
                    <th className="py-1.5 pr-3.5 text-right">On hand</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {history.map((h) => (
                    <tr key={h.id} className="hover:bg-zinc-50/70">
                      <td className="py-2 pl-3.5 pr-3 font-mono font-semibold">
                        <Link
                          to={`/batches/${encodeURIComponent(h.batchNumber)}`}
                          className="text-zinc-900 hover:underline"
                        >
                          {h.batchNumber}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 text-zinc-600">{h.locationName}</td>
                      <td className="py-2 pr-3 text-zinc-700">
                        {h.colors.length
                          ? h.colors.map((c) => `${colorName(c.color)} ${c.qtyKg} kg`).join(' · ')
                          : h.sortColor || 'Mixed'}
                      </td>
                      <td className="py-2 pr-3 text-zinc-500 whitespace-nowrap">
                        {h.businessDate || (h.createdAt ? new Date(h.createdAt).toLocaleDateString() : '—')}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{h.qtyKg.toLocaleString()} kg</td>
                      <td className="py-2 pr-3.5 text-right font-mono font-semibold tabular-nums text-emerald-700">
                        {h.qtyRemaining.toLocaleString()} kg
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </div>
    </PageLayout>
  )
}
