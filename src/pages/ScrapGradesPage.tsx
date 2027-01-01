import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Card, Field, ErrorBanner } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { formatApiErrors, type ErrorItem } from '@/lib/errors'
import { Button } from '@/components/ui/button'

type PriceLine = { label: string; weightKg: string; pricePerKg: string }

function gradeLabelForIndex(index: number) {
  return index < 26 ? `Grade ${String.fromCharCode(65 + index)}` : `Grade ${index + 1}`
}

export function ScrapGradesPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [wasteKgInput, setWasteKgInput] = useState('')
  const [priceLines, setPriceLines] = useState<PriceLine[]>([
    { label: 'Grade A', weightKg: '', pricePerKg: '' },
    { label: 'Grade B', weightKg: '', pricePerKg: '' },
  ])
  const [serverErrors, setServerErrors] = useState<ErrorItem[]>([])
  const [saving, setSaving] = useState(false)

  const receiptQuery = useQuery({
    queryKey: ['scrap-receipt', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/receiving/scrap/${id}`)
      return data.data as {
        id: number
        inboundForm: string
        grossWeight?: number | string
        wasteWeight?: number | string
        netWeight: number | string
        pricePerKg: number | string
        purchaseCost: number | string
        gradesPending?: boolean
        wastePending?: boolean
        uncrushedKg?: number | string
        priceLines?: Array<{ label?: string | null; weightKg?: number | string; pricePerKg?: number | string }>
        supplier?: { name: string } | null
        batch?: { batchNumber: string } | null
      }
    },
  })

  useEffect(() => {
    const r = receiptQuery.data
    if (!r) return
    setWasteKgInput(Number(r.wasteWeight || 0) > 0 ? String(Number(r.wasteWeight || 0)) : '')
    if (r.priceLines && r.priceLines.length) {
      setPriceLines(
        r.priceLines.map((l, idx) => ({
          label: l.label || gradeLabelForIndex(idx),
          weightKg: String(Number(l.weightKg || 0) || ''),
          pricePerKg: String(Number(l.pricePerKg || 0) || ''),
        })),
      )
    }
  }, [receiptQuery.data])

  const receipt = receiptQuery.data
  const grossKg = Number(receipt?.grossWeight || receipt?.netWeight || 0)
  const wasteKg = Math.max(0, Number(wasteKgInput || 0))
  const payableKg = Number(Math.max(grossKg - wasteKg, 0).toFixed(3))
  const filledLines = priceLines.filter((l) => Number(l.weightKg || 0) > 0 || Number(l.pricePerKg || 0) > 0)
  const assignedKg = Number(filledLines.reduce((s, l) => s + Number(l.weightKg || 0), 0).toFixed(3))
  const newPurchaseCost = Number(
    filledLines.reduce((s, l) => s + Number(l.weightKg || 0) * Number(l.pricePerKg || 0), 0).toFixed(2),
  )
  const oldPurchaseCost = Number(receipt?.purchaseCost || 0)
  const costDrop = Number((oldPurchaseCost - newPurchaseCost).toFixed(2))
  const uncrushedKg = Number(receipt?.uncrushedKg || 0)
  const wasteFilled = wasteKgInput.trim() !== ''
  const extraWaste = Math.max(0, wasteKg - Number(receipt?.wasteWeight || 0))

  const batchLabel = receipt?.batch?.batchNumber || (id ? `REC-${id}` : '')

  const save = async () => {
    setServerErrors([])
    if (!(grossKg > 0)) {
      setServerErrors([{ label: 'Gross', message: 'This buy has no gross weight.' }])
      return
    }
    if (wasteKg >= grossKg) {
      setServerErrors([{ label: 'Waste', message: 'Waste must be less than gross weight.' }])
      return
    }
    if (!wasteFilled && !filledLines.length) {
      setServerErrors([{ label: 'Update', message: 'Enter waste, grades, or both.' }])
      return
    }
    if (filledLines.length && Math.abs(assignedKg - payableKg) > 0.05) {
      setServerErrors([
        {
          label: 'Grades',
          message: `Grade kg (${assignedKg}) must equal payable good weight (${payableKg}).`,
        },
      ])
      return
    }
    if (wasteFilled && extraWaste - uncrushedKg > 0.05) {
      setServerErrors([
        {
          label: 'Waste',
          message: `Only ${uncrushedKg} kg is still uncrushed. Waste can come from that leftover scrap.`,
        },
      ])
      return
    }

    setSaving(true)
    try {
      await api.patch(`/receiving/scrap/${id}/grades`, {
        wasteFilled,
        wasteWeight: wasteFilled ? wasteKg : undefined,
        priceLines: filledLines.length
          ? filledLines.map((l) => ({
              label: l.label,
              weightKg: Number(l.weightKg || 0),
              pricePerKg: Number(l.pricePerKg || 0),
            }))
          : undefined,
      })
      await queryClient.invalidateQueries({ queryKey: ['scrap-receipts'] })
      await queryClient.invalidateQueries({ queryKey: ['scrap-receipt', id] })
      await queryClient.invalidateQueries({ queryKey: ['batches'] })
      navigate('/receiving')
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { errors?: Record<string, string>; err?: string; message?: string } }
      }
      setServerErrors(
        formatApiErrors(
          axiosErr.response?.data?.errors,
          axiosErr.response?.data?.err || axiosErr.response?.data?.message || 'Could not save grades.',
        ),
      )
    } finally {
      setSaving(false)
    }
  }

  if (receiptQuery.isLoading) {
    return (
      <PageLayout title="Add grades" back backTo="/receiving">
        <Card className="p-6 text-sm text-[var(--ink-muted)]">Loading buy…</Card>
      </PageLayout>
    )
  }

  if (receiptQuery.isError || !receipt) {
    return (
      <PageLayout title="Add grades" back backTo="/receiving">
        <Card className="p-6 text-sm text-red-700">Scrap receipt not found.</Card>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title={`Update · ${batchLabel}`}
      description={receipt.supplier?.name || 'Add waste or grades after sorting.'}
      back
      backTo="/receiving"
    >
      <div className="space-y-4">
        {serverErrors.length ? <ErrorBanner items={serverErrors} /> : null}

        <Card className="space-y-4 p-3 sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-[var(--ink-muted)]">Gross</p>
              <p className="text-sm font-semibold tabular-nums">{grossKg.toLocaleString()} kg</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-[var(--ink-muted)]">Still uncrushed</p>
              <p className="text-sm font-semibold tabular-nums">{uncrushedKg.toLocaleString()} kg</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-[var(--ink-muted)]">Payable now</p>
              <p className="text-sm font-semibold tabular-nums">{payableKg.toLocaleString()} kg</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-[var(--ink-muted)]">Current buy price</p>
              <p className="text-sm font-semibold tabular-nums">₦{oldPurchaseCost.toLocaleString()}</p>
            </div>
          </div>

          <Field label="Waste (kg)" hint="Taken from scrap that has not been crushed yet">
            <input
              type="number"
              step="any"
              inputMode="decimal"
              placeholder="e.g. 80"
              className="dgn-input w-full"
              value={wasteKgInput}
              onChange={(e) => setWasteKgInput(e.target.value)}
            />
          </Field>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">Grade amounts</p>
              <span
                className={`text-xs font-medium tabular-nums ${
                  Math.abs(assignedKg - payableKg) <= 0.05 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {assignedKg} / {payableKg} kg assigned
              </span>
            </div>
            {priceLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 items-center gap-2">
                <input
                  className="dgn-input col-span-4 text-xs"
                  placeholder="Label"
                  value={line.label}
                  onChange={(e) =>
                    setPriceLines((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row)),
                    )
                  }
                />
                <input
                  type="number"
                  step="any"
                  className="dgn-input col-span-3 text-xs"
                  placeholder="kg"
                  value={line.weightKg}
                  onChange={(e) =>
                    setPriceLines((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, weightKg: e.target.value } : row)),
                    )
                  }
                />
                <input
                  type="number"
                  step="any"
                  className="dgn-input col-span-3 text-xs"
                  placeholder="₦ / kg"
                  value={line.pricePerKg}
                  onChange={(e) =>
                    setPriceLines((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, pricePerKg: e.target.value } : row)),
                    )
                  }
                />
                <button
                  type="button"
                  disabled={priceLines.length <= 1}
                  onClick={() => setPriceLines((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-2 rounded border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setPriceLines((prev) => [
                  ...prev,
                  { label: gradeLabelForIndex(prev.length), weightKg: '', pricePerKg: '' },
                ])
              }
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              + Add grade
            </button>
          </div>
        </Card>

        <Card className="p-3 sm:p-5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span>New material purchase</span>
            <span className="font-semibold tabular-nums">₦{newPurchaseCost.toLocaleString()}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-sm">
            <span>{costDrop >= 0 ? 'Price reduced by' : 'Price increased by'}</span>
            <span className="font-semibold tabular-nums">₦{Math.abs(costDrop).toLocaleString()}</span>
          </div>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">
            Saving updates the buy price and removes the waste kg from leftover scrap.
          </p>
          <div className="mt-4 flex gap-2">
            <Button type="button" variant="outline" onClick={() => navigate('/receiving')}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </Card>
      </div>
    </PageLayout>
  )
}
