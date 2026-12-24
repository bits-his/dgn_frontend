import axios from 'axios'
import { queryClient } from '@/lib/queryClient'

// In dev, use the page hostname so phones on the LAN can reach the API
// (localhost on a phone points at the phone itself, not your machine).
const apiHost =
  typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost'

const envApiBase = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '')

export const api = axios.create({
  baseURL: envApiBase || (import.meta.env.DEV
    ? `http://${apiHost}:34567/api/v1`
    : 'https://server.brainstorm.ng/dgn_backend/api/v1'),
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

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Public verify pages must not bounce scanners to login.
      if (window.location.pathname.startsWith('/v/')) {
        return Promise.reject(error)
      }
      queryClient.clear()
      localStorage.removeItem('dgn_token')
      localStorage.removeItem('dgn_user')
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  },
)
