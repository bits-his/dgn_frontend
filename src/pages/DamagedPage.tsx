import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Loader2, Recycle, Trash2, Warehouse } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { Card, Field, ErrorBanner } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { ColorCombobox } from '@/components/ui/color-combobox'
import { formatApiErrors, type ErrorItem } from '@/lib/errors'
import { colorName } from '@/pages/ProcessStagePage'

type DamagedLot = {
  id: number
  piecesRemaining: number
  pieces?: number
  productName?: string | null
  outputBatchNumber?: string | null
  sourceBatchNumber?: string | null
  sortColor?: string | null
  createdAt?: string | null
}

type ColorLine = {
  color: string
  qtyKg: number
}

export function DamagedPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const isInGroup = Boolean(user?.isGroupAdmin || user?.organization?.parentId || (user?.accessibleFactories?.length || 0) > 1)
  const [mode, setMode] = useState<'recrush' | 'return'>('recrush')
  const [targetFactoryId, setTargetFactoryId] = useState('')
  const [pricePerKg, setPricePerKg] = useState('')
  const [colorLines, setColorLines] = useState<ColorLine[]>([])
  const [pickColor, setPickColor] = useState('')
  const [pickKg, setPickKg] = useState('')
  const [colorError, setColorError] = useState('')
  const [notes, setNotes] = useState('')
  const [labourRatePerKg, setLabourRatePerKg] = useState('')
  const [electricUnits, setElectricUnits] = useState('')
  const [otherCost, setOtherCost] = useState('')
  const [errors, setErrors] = useState<ErrorItem[]>([])
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  const query = useQuery({
    queryKey: ['damaged-goods'],
    queryFn: async () => {
      const { data } = await api.get('/production/damaged')
      return (data.data || []) as DamagedLot[]
    },
  })

  const sistersQuery = useQuery({
    queryKey: ['inter-company-sisters'],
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
  const recyclingFactories = (sistersQuery.data || []).filter(
    (f) => f.id !== user?.organization?.id && (f.factoryType === 'RECYCLING' || f.factoryType === 'FULL'),
  )

  const rows = query.data || []
  const hasDamaged = rows.length > 0
  const totalKg = useMemo(
    () => +colorLines.reduce((sum, line) => sum + Number(line.qtyKg || 0), 0).toFixed(3),
    [colorLines],
  )
  const labourTotal = useMemo(() => {
    const rate = Number(labourRatePerKg || 0)
    if (!(rate > 0) || !(totalKg > 0)) return 0
    return +(rate * totalKg).toFixed(2)
  }, [labourRatePerKg, totalKg])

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
    setSuccess('')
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
        await api.post('/inter-company/orders', {
          buyerOrgId: Number(chosenId),
          orderType: 'DAMAGED_RETURN',
          items: colorLines.map((l) => ({
            colorCode: l.color,
            dispatchedKg: l.qtyKg,
            unitPrice: Number(pricePerKg || 0),
          })),
          notes: notes.trim() || undefined,
        })
        setSuccess('Sent damaged return to recycling factory.')
        setColorLines([])
        setNotes('')
        setPricePerKg('')
        await queryClient.invalidateQueries({ queryKey: ['ic-orders'] })
        await queryClient.invalidateQueries({ queryKey: ['damaged-goods'] })
        navigate('/inter-company')
      } catch (err: unknown) {
        const axiosErr = err as { response?: { data?: { err?: string; message?: string } } }
        setErrors(formatApiErrors(undefined, axiosErr.response?.data?.err || axiosErr.response?.data?.message || 'Could not send damaged return.'))
      } finally {
        setSaving(false)
      }
      return
    }
    setSaving(true)
    try {
      const { data } = await api.post('/production/damaged/recrush', {
        colorLines,
        notes: notes.trim() || undefined,
        labourRatePerKg: Number(labourRatePerKg || 0) || undefined,
        electricUnits: Number(electricUnits || 0) || undefined,
        otherCost: Number(otherCost || 0) || undefined,
      })
      setSuccess(data.message || 'Sent to the material store.')
      setColorLines([])
      setPickColor('')
      setPickKg('')
      setNotes('')
      setLabourRatePerKg('')
      setElectricUnits('')
      setOtherCost('')
      await queryClient.invalidateQueries({ queryKey: ['damaged-goods'] })
      await queryClient.invalidateQueries({ queryKey: ['production-store'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/production/store', { replace: true })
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
      description="Combine damaged plastic by colour to re-crush into Material store or return to a recycling factory."
    >
      <div className="w-full space-y-3">
        {success && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {success}{' '}
              <Link to="/production/store" className="underline">
                Open material store
              </Link>
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Waiting lots</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-zinc-900 tabular-nums">{rows.length}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Colours entered</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-zinc-900 tabular-nums">{colorLines.length}</p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Total weight</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-emerald-800 tabular-nums">
              {totalKg.toLocaleString()} <span className="text-xs font-medium">kg</span>
            </p>
          </div>
        </div>

        {hasDamaged && (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
            <div className="border-b border-zinc-100 bg-zinc-50 px-3.5 py-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-800">Damaged from production</h2>
              <span className="font-mono text-[11px] font-semibold text-zinc-600">
                {rows.reduce((s, r) => s + Number(r.piecesRemaining || 0), 0).toLocaleString()} kg waiting
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-100 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-3.5 py-2">Batch</th>
                  <th className="px-3.5 py-2">Product</th>
                  <th className="px-3.5 py-2">Date</th>
                  <th className="px-3.5 py-2 text-right">Weight (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((lot) => (
                  <tr key={lot.id} className="hover:bg-zinc-50/70">
                    <td className="px-3.5 py-2 font-mono font-semibold text-zinc-900">
                      {lot.outputBatchNumber || lot.sourceBatchNumber || `#${lot.id}`}
                    </td>
                    <td className="px-3.5 py-2 text-zinc-700">{lot.productName || '—'}</td>
                    <td className="px-3.5 py-2 text-zinc-500">
                      {lot.createdAt ? new Date(lot.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-3.5 py-2 text-right font-mono font-bold text-rose-700 tabular-nums">
                      {Number(lot.piecesRemaining || 0).toLocaleString()} kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form className="space-y-3" onSubmit={submit}>
          <ErrorBanner items={errors} />

          <Card className="!p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">Bulk damaged colours</h2>
                <p className="text-xs text-zinc-500">
                  Add every colour you weighed together.{hasDamaged ? ` ${rows.length} waiting lot${rows.length === 1 ? '' : 's'} will close automatically.` : ''}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end">
              <div className="flex-1 shrink-0 min-w-0">
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wide">
                  Colour
                </label>
                <ColorCombobox
                  value={pickColor}
                  onChange={(code) => {
                    setPickColor(code)
                    setColorError('')
                    setTimeout(() => {
                      document.getElementById('damaged-pick-kg')?.focus()
                    }, 80)
                  }}
                  exclude={colorLines.map((l) => l.color)}
                  placeholder="Pick a colour…"
                />
              </div>
              <div className="flex-1 min-w-0">
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wide">
                  Kg
                </label>
                <input
                  id="damaged-pick-kg"
                  inputMode="decimal"
                  className={`dgn-input w-full ${colorError ? 'border-red-400 focus:border-red-500' : ''}`}
                  placeholder="0.000"
                  value={pickKg}
                  onChange={(e) => {
                    setPickKg(e.target.value)
                    setColorError('')
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addColorLine())}
                />
              </div>
              <div className="sm:shrink-0 sm:w-28">
                <Button type="button" className="w-full h-11 font-semibold" onClick={addColorLine}>
                  + Add
                </Button>
              </div>
            </div>

            {colorError && (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-600">
                <AlertCircle className="size-4 shrink-0" />
                <span>{colorError}</span>
              </div>
            )}

            {colorLines.length > 0 && (
              <ul className="mt-4 divide-y divide-zinc-100 rounded-xl border border-zinc-100 overflow-hidden">
                {colorLines.map((line) => (
                  <li key={line.color} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                    <span className="flex-1 text-sm font-medium">{colorName(line.color)}</span>
                    <span className="text-sm font-semibold tabular-nums text-zinc-800">
                      {line.qtyKg.toLocaleString()} kg
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 w-8 p-0 shrink-0"
                      onClick={() => removeColorLine(line.color)}
                      title="Remove colour"
                    >
                      <Trash2 className="size-3.5 text-zinc-500" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="!p-2.5 sm:!p-3.5">
            {recyclingFactories.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setMode('recrush')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'recrush' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                    }`}
                  >
                    Re-crush (Material Store)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('return')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'return' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                    }`}
                  >
                    Sell / return to Recycling
                  </button>
                </div>
                {mode === 'return' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="h-9 rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900"
                      value={targetFactoryId || String(recyclingFactories[0].id)}
                      onChange={(e) => setTargetFactoryId(e.target.value)}
                    >
                      {recyclingFactories.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <input
                      inputMode="decimal"
                      className="dgn-input h-9 w-28 text-xs"
                      placeholder="₦ / kg"
                      value={pricePerKg}
                      onChange={(e) => setPricePerKg(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
            {mode === 'recrush' && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                <Field label="Labour rate / kg (₦) · optional">
                  <input
                    inputMode="decimal"
                    className="dgn-input"
                    value={labourRatePerKg}
                    onChange={(e) => setLabourRatePerKg(e.target.value)}
                    placeholder="0 if none"
                  />
                </Field>
                <Field label="Electric units · optional">
                  <input
                    inputMode="decimal"
                    className="dgn-input"
                    value={electricUnits}
                    onChange={(e) => setElectricUnits(e.target.value)}
                    placeholder="Units consumed"
                  />
                </Field>
                <Field label="Other costs (₦) · optional">
                  <input
                    inputMode="decimal"
                    className="dgn-input"
                    value={otherCost}
                    onChange={(e) => setOtherCost(e.target.value)}
                    placeholder="0 if none"
                  />
                </Field>
              </div>
            )}
            {mode === 'recrush' && labourTotal > 0 && (
              <p className="mt-2 text-xs text-zinc-500">
                Labour total: ₦{labourTotal.toLocaleString()} ({Number(labourRatePerKg).toLocaleString()}/kg ×{' '}
                {totalKg.toLocaleString()} kg)
              </p>
            )}
            <div className="mt-3">
              <Field label="Note">
                <input
                  className="dgn-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note"
                />
              </Field>
            </div>
          </Card>

          <div className="pt-1 flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
            <Button
              type="submit"
              size="default"
              disabled={saving || !colorLines.length}
              className="w-full sm:w-auto h-9 sm:h-10 px-5 text-xs sm:text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center justify-center gap-2 leading-none shadow-xs cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="size-3.5 sm:size-4 animate-spin" />
                  <span>{mode === 'return' ? 'Sending…' : 'Moving to Material…'}</span>
                </>
              ) : mode === 'return' ? (
                <>
                  <Recycle className="size-3.5 sm:size-4 shrink-0" />
                  <span>Send to Recycling Factory</span>
                </>
              ) : (
                <>
                  <Warehouse className="size-3.5 sm:size-4 shrink-0" />
                  <span>Move to Material Store</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </PageLayout>
  )
}
