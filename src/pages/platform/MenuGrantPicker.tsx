import { Check } from 'lucide-react'
import { SIDEBAR_MENU_ACCESS } from '@/lib/menuAccess'

export function MenuGrantPicker({
  value,
  allowed,
  onChange,
}: {
  value: string[]
  allowed?: string[]
  onChange: (keys: string[]) => void
}) {
  const items = SIDEBAR_MENU_ACCESS.filter((item) => !allowed?.length || allowed.includes(item.key))
  const groups = Array.from(new Set(items.map((item) => item.group)))
  const allKeys = items.map((item) => item.key)
  const allOn = allKeys.length > 0 && allKeys.every((key) => value.includes(key))

  const toggle = (key: string) => {
    onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key])
  }

  const setGroup = (group: string, on: boolean) => {
    const keys = items.filter((item) => item.group === group).map((item) => item.key)
    if (on) onChange(Array.from(new Set([...value, ...keys])))
    else onChange(value.filter((key) => !keys.includes(key)))
  }

  return (
    <div className="rounded-xl border border-[var(--line)] bg-white p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-zinc-900">{value.length} pages selected</p>
        <button
          type="button"
          className="rounded-md border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
          onClick={() => onChange(allOn ? [] : allKeys)}
        >
          {allOn ? 'Clear all' : 'Select all'}
        </button>
      </div>

      <div className="space-y-4">
        {groups.map((group) => {
          const groupItems = items.filter((item) => item.group === group)
          const groupOn = groupItems.every((item) => value.includes(item.key))
          const groupCount = groupItems.filter((item) => value.includes(item.key)).length
          return (
            <section key={group} className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-700">{group}</h3>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 border border-slate-200">
                    {groupCount}/{groupItems.length}
                  </span>
                </div>
                <button
                  type="button"
                  className="text-xs font-semibold text-zinc-600 hover:text-zinc-900"
                  onClick={() => setGroup(group, !groupOn)}
                >
                  {groupOn ? 'Clear' : 'All'}
                </button>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {groupItems.map((item) => {
                  const checked = value.includes(item.key)
                  return (
                    <label
                      key={item.key}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition ${
                        checked
                          ? 'border-zinc-900 bg-white font-semibold text-zinc-900 shadow-xs'
                          : 'border-slate-200/80 bg-white/70 text-zinc-600 hover:border-slate-300 hover:bg-white hover:text-zinc-900'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() => toggle(item.key)}
                      />
                      <span
                        aria-hidden="true"
                        className={`flex size-4 shrink-0 items-center justify-center rounded border transition ${
                          checked
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        <Check className="size-3 stroke-[3]" />
                      </span>
                      {item.label}
                    </label>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
