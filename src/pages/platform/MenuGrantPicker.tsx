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

      <div className="space-y-5">
        {groups.map((group) => {
          const groupItems = items.filter((item) => item.group === group)
          const groupOn = groupItems.every((item) => value.includes(item.key))
          return (
            <section key={group}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-800">{group}</h3>
                <button
                  type="button"
                  className="text-sm font-semibold text-zinc-600 hover:text-zinc-900"
                  onClick={() => setGroup(group, !groupOn)}
                >
                  {groupOn ? 'Clear' : 'All'}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {groupItems.map((item) => {
                  const checked = value.includes(item.key)
                  return (
                    <label
                      key={item.key}
                      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm ${
                        checked
                          ? 'border-zinc-900 bg-white font-semibold text-zinc-900'
                          : 'border-transparent bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-zinc-900"
                        checked={checked}
                        onChange={() => toggle(item.key)}
                      />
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
