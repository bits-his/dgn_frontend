import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useSortColors } from '@/hooks/useSortColors'

export const RM_INITIAL_STAGES = [
  { code: 'RECYCLE', label: 'Recycle store', location: 'RECYCLE-STORE', needsColor: true },
  { code: 'DRY', label: 'Material store', location: 'PROD-STORE', needsColor: true },
  { code: 'WASH', label: 'Washed', location: 'WIP-WASH', needsColor: true },
  { code: 'CRUSH', label: 'Crushed', location: 'WIP-CRUSH', needsColor: true },
  { code: 'SORT', label: 'Sorted', location: 'WIP-SORT', needsColor: true },
  { code: 'SCRAP', label: 'Scrap (unsorted)', location: 'RM-YARD', needsColor: false },
] as const

export type RmInitialStageCode = (typeof RM_INITIAL_STAGES)[number]['code']

function todayIso() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function InitialRmStockDialog({
  open,
  defaultStage = 'RECYCLE',
  showAdditiveHint = false,
  onClose,
  onDone,
}: {
  open: boolean
  defaultStage?: RmInitialStageCode
  showAdditiveHint?: boolean
  onClose: () => void
  onDone: (message?: string) => void | Promise<void>
}) {
  const queryClient = useQueryClient()
  const { colors: sortColors } = useSortColors()

  const [stage, setStage] = useState<RmInitialStageCode>(defaultStage)
  const [sortColor, setSortColor] = useState('')
  const [qty, setQty] = useState('')
  const [costPerKg, setCostPerKg] = useState('')
  const [businessDate, setBusinessDate] = useState(todayIso)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setStage(defaultStage)
      setBusinessDate((prev) => prev || todayIso())
      setError('')
    }
  }, [open, defaultStage])

  const stageCfg = RM_INITIAL_STAGES.find((s) => s.code === stage) || RM_INITIAL_STAGES[0]

  const qtyNum = +(Number(qty) || 0).toFixed(3)
  const costKgNum = +(Number(costPerKg) || 0).toFixed(2)
  const totalCost = qtyNum > 0 && costKgNum > 0 ? +(qtyNum * costKgNum).toFixed(2) : 0

  const resetForm = () => {
    setStage(defaultStage)
    setSortColor('')
    setQty('')
    setCostPerKg('')
    setNotes('')
    setError('')
  }

  const save = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/inventory/initial-stock-rm', {
        stage,
        sortColor: stageCfg.needsColor ? sortColor : undefined,
        qty: qtyNum,
        costPerKg: costKgNum > 0 ? costKgNum : undefined,
        totalCost: totalCost > 0 ? totalCost : undefined,
        businessDate: businessDate || undefined,
        notes: notes.trim() || undefined,
      })
      return data
    },
    onSuccess: async (data) => {
      resetForm()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['recycle-store'] }),
        queryClient.invalidateQueries({ queryKey: ['production-store'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-balances'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-ledger'] }),
      ])
      await onDone(data?.message || 'Initial stock added.')
    },
    onError: (err: unknown) => {
      const e = err as {
        response?: { data?: { err?: string; errors?: Record<string, string> } }
      }
      setError(
        e.response?.data?.err ||
          (e.response?.data?.errors
            ? Object.values(e.response.data.errors).join(', ')
            : null) ||
          'Could not add initial stock',
      )
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add initial stock</DialogTitle>
          <DialogDescription>
            {defaultStage === 'RECYCLE'
              ? 'Record existing stock in kg into Recycle Store.'
              : 'Record existing material in kg into Material Store or floor stage.'}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            if (stageCfg.needsColor && !sortColor) {
              setError('Select a colour')
              return
            }
            if (!(qtyNum > 0)) {
              setError('Enter quantity in kg greater than zero')
              return
            }
            save.mutate()
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {stageCfg.needsColor ? (
              <div className="space-y-1">
                <Label className="text-xs font-medium text-zinc-700">Colour</Label>
                <Select value={sortColor || undefined} onValueChange={setSortColor}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select colour…" />
                  </SelectTrigger>
                  <SelectContent>
                    {sortColors.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="size-2.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: c.hex || '#94a3b8' }}
                          />
                          {c.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs font-medium text-zinc-700">Colour</Label>
                <div className="flex h-9 items-center rounded-md border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-500">
                  Unsorted (no colour)
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-medium text-zinc-700">Store / stage</Label>
              <Select
                value={stage}
                onValueChange={(v) => {
                  setStage(v as RmInitialStageCode)
                  const next = RM_INITIAL_STAGES.find((s) => s.code === v)
                  if (next && !next.needsColor) setSortColor('')
                }}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RM_INITIAL_STAGES.map((s) => (
                    <SelectItem key={s.code} value={s.code}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-zinc-700">Quantity (kg)</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min={0}
                className="h-9 text-xs font-semibold tabular-nums"
                placeholder="0"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-zinc-700">Cost / kg (₦)</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min={0}
                className="h-9 text-xs font-semibold tabular-nums"
                placeholder="Optional"
                value={costPerKg}
                onChange={(e) => setCostPerKg(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-zinc-700">Opening date</Label>
              <Input
                type="date"
                className="h-9 text-xs"
                value={businessDate}
                onChange={(e) => setBusinessDate(e.target.value)}
              />
            </div>
          </div>

          {totalCost > 0 ? (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs">
              <span className="text-emerald-900">Opening stock value</span>
              <span className="font-bold tabular-nums text-emerald-800">
                ₦{totalCost.toLocaleString()}
              </span>
            </div>
          ) : null}

          <div className="space-y-1">
            <Label className="text-xs font-medium text-zinc-700">Notes (optional)</Label>
            <Input
              className="h-9 text-xs"
              placeholder="e.g. Opening store count"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {showAdditiveHint ? (
            <p className="text-[11px] text-zinc-500">
              For Masterbatch or Virgin material, use{' '}
              <Link to="/production/store/purchase" className="font-semibold text-violet-700 underline" onClick={onClose}>
                Buy additives
              </Link>
              .
            </p>
          ) : null}

          {error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </p>
          ) : null}

          <DialogFooter className="pt-1">
            <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="h-8 text-xs font-semibold" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Add stock'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
