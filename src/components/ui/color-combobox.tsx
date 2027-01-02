/**
 * ColorCombobox — searchable colour picker
 * Self-contained: no cmdk / Radix / base-ui required.
 */
import * as React from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSortColors, type SortColorItem } from '@/hooks/useSortColors'
import { shouldAutoFocusSearch, usePressSelect } from '@/lib/pressSelect'

type Color = SortColorItem

interface ColorComboboxProps {
  /** Currently selected colour code (e.g. "RED"), or "" for none */
  value: string
  onChange: (code: string) => void
  /** Filter out already-used colours */
  exclude?: string[]
  placeholder?: string
  className?: string
  disabled?: boolean
  id?: string
}

export function ColorCombobox({
  value,
  onChange,
  exclude = [],
  placeholder = 'Select colour…',
  className,
  disabled,
  id,
}: ColorComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const containerRef = React.useRef<HTMLDivElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const ignoreToggleRef = React.useRef(false)
  const pressSelect = usePressSelect()

  const { colors: sortColors, hexOf } = useSortColors()
  const selected = sortColors.find((c) => c.code === value) ?? null

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return sortColors.filter(
      (c) =>
        !exclude.includes(c.code) &&
        (q === '' || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)),
    )
  }, [sortColors, query, exclude])

  // Close on outside click
  React.useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  // Close on Escape
  React.useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open])

  const handleSelect = (color: Color) => {
    onChange(color.code)
    setOpen(false)
    setQuery('')
    ignoreToggleRef.current = true
    window.setTimeout(() => {
      ignoreToggleRef.current = false
    }, 300)
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange('')
    setQuery('')
  }

  const handleToggle = () => {
    if (disabled || ignoreToggleRef.current) return
    const next = !open
    setOpen(next)
    if (next) {
      if (shouldAutoFocusSearch()) {
        setTimeout(() => inputRef.current?.focus(), 50)
      }
    } else {
      setQuery('')
    }
  }

  const swatchStyle = (color: Color): React.CSSProperties | undefined => {
    if (color.code === 'MULTICOLOR') {
      return { background: 'linear-gradient(135deg, #f87171, #4ade80, #60a5fa)' }
    }
    if (color.code === 'MIXED') {
      return { background: 'linear-gradient(135deg, #d4d4d8, #52525b)' }
    }
    return { backgroundColor: color.hex || hexOf(color.code) }
  }

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {/* Trigger button */}
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={handleToggle}
        className={cn(
          'dgn-input flex w-full items-center justify-between gap-2 text-left',
          disabled && 'opacity-50 cursor-not-allowed',
        )}
      >
        {selected ? (
          <span className="flex items-center gap-2 min-w-0">
            <span
              className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/15"
              style={swatchStyle(selected)}
            />
            <span className="truncate text-sm font-medium">{selected.name}</span>
          </span>
        ) : (
          <span className="text-sm text-[var(--ink-faint)]">{placeholder}</span>
        )}
        <span className="flex shrink-0 items-center gap-1">
          {selected && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear"
              onClick={handleClear}
              onKeyDown={(e) => e.key === 'Enter' && handleClear(e as unknown as React.MouseEvent)}
              className="rounded p-0.5 text-zinc-400 hover:text-zinc-700"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown
            className={cn('h-4 w-4 text-zinc-400 transition-transform', open && 'rotate-180')}
          />
        </span>
      </button>

      {/* Dropdown */}
      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-full z-50 mt-1 w-full overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-xl ring-1 ring-black/5"
        >
          {/* Search input */}
          <div className="border-b border-zinc-100 p-2">
            <input
              ref={inputRef}
              type="text"
              placeholder="Search colours…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.stopPropagation()
                  if (filtered[0]) handleSelect(filtered[0])
                }
              }}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm outline-none placeholder:text-zinc-400 focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>

          {/* Options list */}
          <ul className="max-h-60 overflow-y-auto overscroll-contain touch-pan-y py-1">
            {filtered.length === 0 && (
              <li className="px-3 py-4 text-center text-sm text-zinc-400">No colours found.</li>
            )}
            {filtered.map((color) => {
              const isSelected = color.code === value
              return (
                <li
                  key={color.code}
                  role="option"
                  aria-selected={isSelected}
                  onPointerDown={pressSelect.onPointerDown}
                  onClick={(e) => {
                    if (!pressSelect.consumeClick(e)) return
                    handleSelect(color)
                  }}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm transition-colors',
                    isSelected
                      ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-strong)]'
                      : 'hover:bg-zinc-50',
                  )}
                >
                  <span
                    className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                    style={swatchStyle(color)}
                  />
                  <span className="flex-1">{color.name}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
