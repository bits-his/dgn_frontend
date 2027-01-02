import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type ScrapGradeLine = {
  label: string
  weightKg: string
  pricePerKg: string
}

export function gradeLabelForIndex(index: number) {
  return index < 26 ? `Grade ${String.fromCharCode(65 + index)}` : `Grade ${index + 1}`
}

function fmtKg(n: number) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 3 })
}

export function ScrapMultiPriceGrades({
  availableKg,
  lines,
  onChange,
  title = 'Grades',
}: {
  availableKg: number
  lines: ScrapGradeLine[]
  onChange: (next: ScrapGradeLine[]) => void
  title?: string
}) {
  const assignedKg = Number(
    lines.reduce((s, l) => s + Math.max(0, Number(l.weightKg || 0)), 0).toFixed(3),
  )
  const remainingKg = Number((Math.max(0, availableKg) - assignedKg).toFixed(3))
  const totalValue = Number(
    lines
      .reduce(
        (s, l) =>
          s + Math.max(0, Number(l.weightKg || 0)) * Math.max(0, Number(l.pricePerKg || 0)),
        0,
      )
      .toFixed(2),
  )

  const matched = availableKg > 0 && Math.abs(remainingKg) <= 0.05
  const over = remainingKg < -0.05

  const fillRemainingOnRow = (idx: number) => {
    if (!(remainingKg > 0.001)) return
    const next = lines.map((row, i) => {
      if (i !== idx) return row
      const cur = Math.max(0, Number(row.weightKg || 0))
      return { ...row, weightKg: String(Number((cur + remainingKg).toFixed(3))) }
    })
    onChange(next)
  }

  return (
    <div className="space-y-2 border-t border-zinc-100 pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-zinc-800">{title}</p>
        {totalValue > 0 ? (
          <span className="text-[11px] font-semibold tabular-nums text-zinc-700">
            Total ₦{totalValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </span>
        ) : null}
      </div>

      {/* Compact Available / Assigned / Remaining bar */}
      <div className="grid grid-cols-3 divide-x divide-zinc-200 rounded-lg border border-zinc-200 bg-zinc-50/70 py-1.5 text-center">
        <div className="px-2">
          <p className="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-500">
            Available
          </p>
          <p className="text-xs font-bold tabular-nums text-zinc-900">
            {fmtKg(availableKg)} kg
          </p>
        </div>
        <div className="px-2">
          <p className="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-500">
            Assigned
          </p>
          <p className="text-xs font-bold tabular-nums text-zinc-900">
            {fmtKg(assignedKg)} kg
          </p>
        </div>
        <div className="px-2">
          <p className="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-500">
            Remaining
          </p>
          <p
            className={cn(
              'text-xs font-bold tabular-nums',
              over
                ? 'text-red-700'
                : matched
                  ? 'text-emerald-700'
                  : remainingKg > 0.05
                    ? 'text-amber-700'
                    : 'text-zinc-600',
            )}
          >
            {over
              ? `−${fmtKg(Math.abs(remainingKg))} kg`
              : `${fmtKg(Math.max(0, remainingKg))} kg`}
          </p>
        </div>
      </div>

      {/* Column labels */}
      <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.9fr)_1.75rem] items-center gap-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
        <span>Grade</span>
        <span>Weight (kg)</span>
        <span>₦ / kg</span>
        <span />
      </div>

      {/* Compact rows */}
      <div className="space-y-1.5">
        {lines.map((line, idx) => {
          const canFill = remainingKg > 0.001
          return (
            <div
              key={idx}
              className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.9fr)_1.75rem] items-center gap-1.5"
            >
              <Input
                className="h-8 px-2 text-xs bg-white"
                placeholder={gradeLabelForIndex(idx)}
                value={line.label}
                onChange={(e) =>
                  onChange(
                    lines.map((row, i) =>
                      i === idx ? { ...row, label: e.target.value } : row,
                    ),
                  )
                }
              />
              <div className="relative flex items-center">
                <Input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  className={cn('h-8 px-2 text-xs tabular-nums bg-white', canFill && 'pr-10')}
                  placeholder="0"
                  value={line.weightKg}
                  onChange={(e) =>
                    onChange(
                      lines.map((row, i) =>
                        i === idx ? { ...row, weightKg: e.target.value } : row,
                      ),
                    )
                  }
                />
                {canFill ? (
                  <button
                    type="button"
                    title={`Add remaining ${fmtKg(remainingKg)} kg`}
                    onClick={() => fillRemainingOnRow(idx)}
                    className="absolute right-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    Rest
                  </button>
                ) : null}
              </div>
              <Input
                type="number"
                step="any"
                inputMode="decimal"
                className="h-8 px-2 text-xs tabular-nums bg-white"
                placeholder="0"
                value={line.pricePerKg}
                onChange={(e) =>
                  onChange(
                    lines.map((row, i) =>
                      i === idx ? { ...row, pricePerKg: e.target.value } : row,
                    ),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={lines.length <= 1}
                aria-label="Remove grade"
                className="h-8 w-7 p-0 text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                onClick={() => onChange(lines.filter((_, i) => i !== idx))}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          )
        })}
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2.5 text-[11px] font-semibold gap-1"
          onClick={() =>
            onChange([
              ...lines,
              { label: gradeLabelForIndex(lines.length), weightKg: '', pricePerKg: '' },
            ])
          }
        >
          <Plus className="size-3" />
          Add grade
        </Button>
        {over ? (
          <span className="text-[11px] font-medium text-red-700">
            Assigned exceeds available by {fmtKg(Math.abs(remainingKg))} kg
          </span>
        ) : matched ? (
          <span className="text-[11px] font-medium text-emerald-700">All kg assigned</span>
        ) : null}
      </div>
    </div>
  )
}
