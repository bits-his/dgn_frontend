import axios from 'axios'
import { queryClient } from '@/lib/queryClient'
import { getStoredUser } from '@/lib/auth'
import { factoryLoginPath, factorySlugFromPath } from '@/lib/tenantHost'
import { recordActivity } from '@/lib/activityTrail'
import { reportClientError } from '@/lib/reportError'

// In dev, use the page hostname so phones on the LAN can reach the API
// (localhost on a phone points at the phone itself, not your machine).
const pageHost = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost'
// Factory subdomains such as dgn.localhost still call the API on the machine itself.
const apiHost = pageHost.endsWith('.localhost') ? 'localhost' : pageHost

const envApiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '')

export const api = axios.create({
  baseURL: envApiBase || (import.meta.env.DEV
    ? `http://${apiHost}:34567/api/v1`
    : 'https://server.brainstorm.ng/factory-manager/api/v1'),
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('dgn_token')
  if (token) {
    config.headers.Authorization = token.startsWith('Bearer ')
      ? token
      : `Bearer ${token}`
  }

  const activeOrgId = localStorage.getItem('dgn_active_org_id') || String(getStoredUser()?.organization?.id || '')
  if (activeOrgId && Number(activeOrgId) > 0 && !config.headers['X-Organization-Id']) {
    config.headers['X-Organization-Id'] = String(activeOrgId)
  }

  // Prevent any browser or mobile proxy from caching GET requests via query parameter
  // without triggering restricted CORS preflight request headers.
  if (config.method?.toLowerCase() === 'get') {
    config.params = {
      ...config.params,
      _t: Date.now(),
    }
  }

  return config
})

let verifyingSession: Promise<boolean> | null = null

async function confirmSessionInvalid(token: string): Promise<boolean> {
  if (verifyingSession) return verifyingSession
  verifyingSession = axios
    .get(`${api.defaults.baseURL}/auth/me`, {
      headers: { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` },
      params: { _t: Date.now() },
    })
    .then(() => false)
    .catch((err) => err?.response?.status === 401)
    .finally(() => {
      verifyingSession = null
    })
  return verifyingSession
}

api.interceptors.response.use(
  (response) => {
    const headerOrg = Number(response.headers?.['x-active-organization-id'] || 0)
    const storedOrg = Number(getStoredUser()?.organization?.id || 0)
    const requestedOrg = Number(response.config?.headers?.['X-Organization-Id'] || 0)
    const scopedRead = requestedOrg > 0 && requestedOrg === headerOrg && requestedOrg !== storedOrg
    if (requestedOrg > 0 && headerOrg > 0 && requestedOrg !== headerOrg) {
      // Backend fell back to the user's permitted factory because requestedOrg was stale/unauthorised.
      localStorage.setItem('dgn_active_org_id', String(headerOrg))
      queryClient.clear()
    } else if (headerOrg > 0 && storedOrg > 0 && headerOrg !== storedOrg && !scopedRead) {
      queryClient.clear()
    }
    return response
  },
  async (error) => {
    const status = error.response?.status
    const requestPath = error.config?.url || ''
    if (status && status >= 500 && !String(requestPath).includes('/client-errors')) {
      recordActivity('request', `${error.config?.method?.toUpperCase() || 'GET'} ${requestPath} failed`)
      const respData = error.response?.data
      const detail =
        (respData && typeof respData === 'object' && (respData.detail || respData.err || respData.error || respData.message)) ||
        error.message ||
        'Server request failed'
      const stack =
        respData && typeof respData === 'object'
          ? JSON.stringify(respData, null, 2)
          : typeof respData === 'string'
            ? respData
            : undefined
      reportClientError({
        message: String(detail),
        stack,
        method: error.config?.method,
        path: requestPath,
        statusCode: status,
      })
    } else if (!error.response && !String(requestPath).includes('/client-errors')) {
      reportClientError({
        message: error.message || 'Network request failed',
        method: error.config?.method,
        path: requestPath,
      })
    }
    if (status === 401) {
      // Public verify pages and login endpoints must not trigger a session wipe.
      if (
        window.location.pathname.startsWith('/v/') ||
        String(requestPath).includes('/auth/login') ||
        String(requestPath).includes('/auth/2fa')
      ) {
        return Promise.reject(error)
      }
      const currentToken = localStorage.getItem('dgn_token')
      const reqAuth = String(error.config?.headers?.Authorization || '')
      // Ignore 401s from stale in-flight requests sent before a re-login or token update.
      if (!currentToken || (reqAuth && !reqAuth.endsWith(currentToken.replace(/^Bearer\s+/i, '')))) {
        return Promise.reject(error)
      }
      // Only wipe the session if /auth/me confirms the token itself is invalid/expired.
      const isAuthMe = String(requestPath).includes('/auth/me')
      const invalid = isAuthMe ? true : await confirmSessionInvalid(currentToken)
      if (!invalid) {
        return Promise.reject(error)
      }
      const signedIn = getStoredUser()
      console.warn('[auth] Logging out after confirmed 401 from:', requestPath)
      queryClient.clear()
      void import('@/lib/queryPersist').then((mod) => mod.clearPersistedQueryCache())
      localStorage.removeItem('dgn_token')
      localStorage.removeItem('dgn_user')
      localStorage.removeItem('dgn_active_org_id')
      const path = window.location.pathname
      const onLoginPage = path === '/login' || path.startsWith('/login/') || path.startsWith('/platform/login') || Boolean(factorySlugFromPath(path))
      const loginPath = path.startsWith('/platform')
        ? '/platform/login'
        : factoryLoginPath(signedIn?.organization?.loginSlug || signedIn?.organization?.slug)
      if (!onLoginPage) {
        window.location.href = loginPath
      }
    }
    return Promise.reject(error)
  },
)
