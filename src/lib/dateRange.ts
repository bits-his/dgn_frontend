/** Shared date-range presets for ops dashboards and work pages. */

export const DATE_RANGE_OPTIONS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This week' },
  { id: 'last_week', label: 'Last week' },
  { id: 'last_7_days', label: 'Last 7 days' },
  { id: 'last_30_days', label: 'Last 30 days' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'last_3_months', label: 'Last 3 months' },
  { id: 'last_6_months', label: 'Last 6 months' },
  { id: 'this_quarter', label: 'This quarter' },
  { id: 'this_year', label: 'Year to date' },
  { id: 'custom', label: 'Custom range' },
] as const

export type DateRangePresetId = (typeof DATE_RANGE_OPTIONS)[number]['id']

export type DateRangeState = {
  rangePreset: string
  /** ISO YYYY-MM-DD when custom */
  from?: string
  /** ISO YYYY-MM-DD when custom */
  to?: string
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

/** Local calendar date → YYYY-MM-DD */
export function toIsoDate(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function monthStartIso(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-01`
}

/** YYYY-MM-DD → YYMMDD for API */
export function isoToBiz(iso?: string | null) {
  if (!iso) return null
  const m = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  return `${m[1].slice(2)}${m[2]}${m[3]}`
}

/** YYYY-MM-DD or YYMMDD → YYYY-MM-DD */
export function bizToIso(biz?: string | null) {
  if (!biz) return null
  const raw = String(biz).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  if (raw.length !== 6) return null
  const yy = Number(raw.slice(0, 2))
  const mm = raw.slice(2, 4)
  const dd = raw.slice(4, 6)
  if (!yy || !mm || !dd) return null
  return `${2000 + yy}-${mm}-${dd}`
}

export function defaultCustomRange(): { from: string; to: string } {
  return { from: monthStartIso(), to: toIsoDate() }
}

function addDaysIso(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

function mondayIso(iso: string) {
  const d = new Date(`${iso}T12:00:00`)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return toIsoDate(d)
}

function monthStartFrom(iso: string) {
  return `${iso.slice(0, 8)}01`
}

function shiftMonthStart(iso: string, months: number) {
  const d = new Date(`${monthStartFrom(iso)}T12:00:00`)
  d.setMonth(d.getMonth() + months)
  return toIsoDate(d)
}

/** Inclusive ISO bounds for a preset, used by APIs that need from/to dates. */
export function dateRangeIsoBounds(state: DateRangeState): { from: string; to: string } {
  const today = toIsoDate()
  const preset = state.rangePreset || 'this_month'
  if (preset === 'custom' && state.from && state.to) {
    return state.from <= state.to ? { from: state.from, to: state.to } : { from: state.to, to: state.from }
  }
  if (preset === 'today') return { from: today, to: today }
  if (preset === 'yesterday') {
    const y = addDaysIso(today, -1)
    return { from: y, to: y }
  }
  if (preset === 'this_week') return { from: mondayIso(today), to: today }
  if (preset === 'last_week') {
    const thisMon = mondayIso(today)
    const end = addDaysIso(thisMon, -1)
    return { from: mondayIso(end), to: end }
  }
  if (preset === 'last_7_days') return { from: addDaysIso(today, -6), to: today }
  if (preset === 'last_30_days') return { from: addDaysIso(today, -29), to: today }
  if (preset === 'last_month') {
    const start = shiftMonthStart(today, -1)
    const end = addDaysIso(monthStartFrom(today), -1)
    return { from: start, to: end }
  }
  if (preset === 'last_3_months') return { from: shiftMonthStart(today, -2), to: today }
  if (preset === 'last_6_months') return { from: shiftMonthStart(today, -5), to: today }
  if (preset === 'this_quarter') {
    const month = Number(today.slice(5, 7))
    const qStart = Math.floor((month - 1) / 3) * 3 + 1
    return { from: `${today.slice(0, 4)}-${String(qStart).padStart(2, '0')}-01`, to: today }
  }
  if (preset === 'this_year') return { from: `${today.slice(0, 4)}-01-01`, to: today }
  return { from: monthStartIso(), to: today }
}

/** Params to send to APIs that use resolveDashboardRange */
export function dateRangeApiParams(state: DateRangeState): {
  rangePreset: string
  from?: string
  to?: string
} {
  const bounds = dateRangeIsoBounds(state)
  const from = bounds.from
  const to = bounds.to
  const preset = state.rangePreset === 'custom' && (!state.from || !state.to)
    ? 'this_month'
    : (state.rangePreset || 'this_month')
  if (from && to) return { rangePreset: preset, from, to }
  return { rangePreset: preset }
}

/** Query string for passing the current date range to detail pages (e.g. /operators/:id). */
export function dateRangeSearchString(state: DateRangeState): string {
  const params = new URLSearchParams()
  const preset = state.rangePreset || 'this_month'
  params.set('rangePreset', preset)
  if (preset === 'custom' && state.from && state.to) {
    params.set('from', state.from)
    params.set('to', state.to)
  }
  return params.toString()
}

export function dateRangeLabel(
  state: DateRangeState,
  serverLabel?: string | null,
): string {
  if (serverLabel) return serverLabel
  if (state.rangePreset === 'custom' && state.from && state.to) {
    const a = new Date(state.from)
    const b = new Date(state.to)
    if (!Number.isNaN(a.getTime()) && !Number.isNaN(b.getTime())) {
      const fmt = (d: Date) =>
        d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
      return state.from === state.to ? fmt(a) : `${fmt(a)} – ${fmt(b)}`
    }
  }
  return (
    DATE_RANGE_OPTIONS.find((o) => o.id === state.rangePreset)?.label || 'This month'
  )
}
