import { getStoredUser } from '@/lib/auth'
import { recentActivity } from '@/lib/activityTrail'

const pageHost = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost'
const apiHost = pageHost.endsWith('.localhost') ? 'localhost' : pageHost
const envApiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '')
const apiBase = envApiBase || (import.meta.env.DEV
  ? `http://${apiHost}:34567/api/v1`
  : 'https://server.brainstorm.ng/factory-manager/api/v1')
const endpoint = `${apiBase}/client-errors`

let lastKey = ''
let lastAt = 0

export function reportClientError(input: {
  message?: string
  stack?: string
  method?: string
  path?: string
  statusCode?: number
}) {
  const message = String(input.message || 'Unknown error').slice(0, 1000)
  const key = `${message}|${input.path || window.location.pathname}`
  const now = Date.now()
  if (key === lastKey && now - lastAt < 4000) return
  lastKey = key
  lastAt = now

  const user = getStoredUser()
  const token = localStorage.getItem('dgn_token')
  const body = {
    message,
    stack: input.stack,
    method: input.method,
    path: input.path,
    statusCode: input.statusCode,
    pageUrl: window.location.href,
    factoryName: user?.organization?.name,
    recentActions: recentActivity(),
  }

  fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Factory-Manager-Client': '1',
      ...(token ? { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  }).catch((err) => { console.warn("[reportError]", err?.message || err) })
}
