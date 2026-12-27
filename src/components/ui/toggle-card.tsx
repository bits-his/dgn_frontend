import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ToggleCard({
  checked,
  onChange,
  title,
  description,
  className,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  title: string
  description?: string
  className?: string
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition',
        checked
          ? 'border-zinc-900 bg-zinc-50/80 shadow-xs'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className={cn(
          'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition',
          checked
            ? 'border-zinc-900 bg-zinc-900 text-white'
            : 'border-slate-300 bg-white text-transparent',
        )}
      >
        <Check className="size-3 stroke-[3]" />
      </span>
      <span className="min-w-0 leading-tight">
        <span className={cn('block text-xs font-semibold', checked ? 'text-zinc-900' : 'text-slate-700')}>
          {title}
        </span>
        {description ? (
          <span className="mt-0.5 block text-[11px] font-normal text-slate-500">{description}</span>
        ) : null}
      </span>
    </label>
  )
}

export function CheckOption({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean
  onChange: () => void
  label: string
  className?: string
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2.5 text-xs transition sm:py-2',
        checked
          ? 'border-zinc-900 bg-white font-semibold text-zinc-900 shadow-xs'
          : 'border-slate-200/80 bg-white/70 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-zinc-900',
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={onChange}
      />
      <span
        aria-hidden="true"
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded border transition',
          checked
            ? 'border-zinc-900 bg-zinc-900 text-white'
            : 'border-slate-300 bg-white text-transparent',
        )}
      >
        <Check className="size-3 stroke-[3]" />
      </span>
      <span className="truncate">{label}</span>
    </label>
  )
}
