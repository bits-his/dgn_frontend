/** businessDate is YYYY-MM-DD (SQL DATE) or legacy YYMMDD → e.g. 04 Sep 2026 */
export function formatBusinessDate(raw?: string | null): string {
  if (!raw) return '—'
  const s = String(raw).trim()
  let date: Date | null = null
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const yyyy = Number(s.slice(0, 4))
    const mm = Number(s.slice(5, 7))
    const dd = Number(s.slice(8, 10))
    if (yyyy && mm && dd) date = new Date(yyyy, mm - 1, dd)
  } else if (/^\d{6}$/.test(s)) {
    const yy = Number(s.slice(0, 2))
    const mm = Number(s.slice(2, 4))
    const dd = Number(s.slice(4, 6))
    if (yy && mm && dd) date = new Date(2000 + yy, mm - 1, dd)
  }
  if (!date || Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

/** ISO / Date string → short date */
export function formatDate(raw?: string | null): string {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

/** ISO / Date string → date + time */
export function formatDateTime(raw?: string | null): string {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
