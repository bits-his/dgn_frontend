export type ActivityItem = {
  at: string
  kind: string
  label: string
  path: string
}

const KEY = 'dgn_activity_trail'
const LIMIT = 25

export function recentActivity(): ActivityItem[] {
  try {
    const raw = sessionStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function recordActivity(kind: string, label: string, path = window.location.pathname) {
  const next = [
    ...recentActivity(),
    {
      at: new Date().toISOString(),
      kind,
      label: String(label || '').replace(/\s+/g, ' ').trim().slice(0, 160),
      path,
    },
  ].slice(-LIMIT)
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Ignore storage failures; error reporting still works without the trail.
  }
}
