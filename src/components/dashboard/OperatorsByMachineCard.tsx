import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import { fmtDozenPcs } from '@/lib/units'
import { cn } from '@/lib/utils'

export type MachineOperatorRow = {
  rank: number
  operatorId: number | null
  operatorName: string
  good: number
  reject: number
  rejectPercent: number
  qualityPercent: number
  downtimeMinutes: number
  score: number
  shifts?: number
}

export type OperatorMachineGroup = {
  machineId: number
  machineName: string
  totalGood: number
  operators: MachineOperatorRow[]
}

function fmt(n: number | null | undefined, digits = 0) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: digits })
}

export function OperatorsByMachineCard({
  groups,
  opQuery,
}: {
  groups: OperatorMachineGroup[]
  opQuery: string
}) {
  const [selectedMachine, setSelectedMachine] = useState<string>('all')

  const effectiveSelected =
    selectedMachine === 'all' || groups.some((g) => String(g.machineId) === selectedMachine)
      ? selectedMachine
      : 'all'

  const visibleGroups =
    effectiveSelected === 'all'
      ? groups
      : groups.filter((g) => String(g.machineId) === effectiveSelected)

  if (!groups.length) {
    return (
      <Card className="p-4 text-xs text-muted-foreground">
        No per-machine operator output recorded for this period.
      </Card>
    )
  }

  return (
    <Card className="!p-2.5 sm:!p-3 space-y-2">
      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Rank by Machine
        </span>
        {groups.length > 1 ? (
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedMachine('all')}
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                effectiveSelected === 'all'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300',
              )}
            >
              All ({groups.length})
            </button>
            {groups.map((g) => {
              const active = effectiveSelected === String(g.machineId)
              return (
                <button
                  key={g.machineId}
                  type="button"
                  onClick={() => setSelectedMachine(String(g.machineId))}
                  className={cn(
                    'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300',
                  )}
                >
                  {g.machineName}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      <div className="space-y-2 max-h-[20rem] overflow-y-auto pr-0.5">
        {visibleGroups.map((group) => {
          const ops = effectiveSelected === 'all' ? group.operators.slice(0, 3) : group.operators
          const leaderScore = ops[0]?.score || 1
          return (
            <div
              key={group.machineId}
              className="rounded-lg border border-zinc-200/80 bg-zinc-50/40 p-2 dark:border-zinc-800 dark:bg-zinc-900/30 space-y-1"
            >
              <div className="flex items-baseline justify-between gap-2 px-0.5">
                <p className="text-[11px] font-bold text-foreground truncate">{group.machineName}</p>
                <span className="text-[10px] font-semibold tabular-nums text-muted-foreground shrink-0">
                  {fmtDozenPcs(group.totalGood)}
                </span>
              </div>

              <ol className="space-y-1">
                {ops.map((op, idx) => {
                  const width = Math.max(
                    6,
                    Math.round((Number(op.score || 0) / leaderScore) * 100),
                  )
                  const href = op.operatorId
                    ? `/operators/${op.operatorId}?${opQuery}`
                    : '/operators'
                  return (
                    <li key={`${group.machineId}-${op.operatorId || op.operatorName}-${idx}`}>
                      <Link
                        to={href}
                        className="group block rounded-md border border-zinc-100 bg-white px-2 py-1 transition-colors hover:border-indigo-200 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-indigo-900"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'flex size-5 shrink-0 items-center justify-center rounded text-[10px] font-black tabular-nums',
                              idx === 0
                                ? 'bg-amber-400 text-amber-950'
                                : idx === 1
                                  ? 'bg-zinc-300 text-zinc-800'
                                  : idx === 2
                                    ? 'bg-orange-200 text-orange-900'
                                    : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300',
                            )}
                          >
                            {op.rank || idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="truncate text-[11px] font-semibold text-foreground group-hover:text-indigo-700">
                                {op.operatorName}
                                <span className="ml-1.5 font-normal text-[10px] text-muted-foreground">
                                  {op.qualityPercent}% qual
                                  {op.rejectPercent > 0 ? ` · ${op.rejectPercent}% rej` : ''}
                                  {op.downtimeMinutes > 0
                                    ? ` · ${fmt(op.downtimeMinutes)}m down`
                                    : ''}
                                </span>
                              </p>
                              <p className="shrink-0 text-[11px] font-bold tabular-nums text-foreground">
                                {fmtDozenPcs(op.good)}
                              </p>
                            </div>
                            <div className="mt-1 h-1 overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  idx === 0 ? 'bg-amber-500' : 'bg-indigo-500',
                                )}
                                style={{ width: `${width}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ol>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
