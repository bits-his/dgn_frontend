import { create } from 'zustand'
import {
  type AuthUser,
  clearPlatformReturn,
  clearSession,
  getPlatformReturn,
  getStoredToken,
  getStoredUser,
  setActiveOrgId,
  storePlatformReturn,
  storeSession,
} from '@/lib/auth'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/queryClient'
import { clearPersistedQueryCache } from '@/lib/queryPersist'
import { clearRememberedAppPath } from '@/lib/pwaResume'

type AuthState = {
  user: AuthUser | null
  token: string | null
  hydrated: boolean
  login: (email: string, password: string, slug?: string | null) => Promise<{ requiresTwoFactor?: boolean; challengeId?: number; devCode?: string }>
  verifyTwoFactor: (challengeId: number, code: string) => Promise<void>
  enterImpersonation: (token: string, user: AuthUser, returnPath?: string) => void
  exitImpersonation: () => Promise<string>
  logout: () => void
  hydrate: () => Promise<void>
  refreshSession: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  hydrated: false,
  refreshSession: async () => {
    const token = getStoredToken()
    const prevOrgId = get().user?.organization?.id
    if (!token) {
      set({ user: null, token: null })
      return
    }
    const { data } = await api.get('/auth/me')
    if (prevOrgId && data?.organization?.id && prevOrgId !== data.organization.id) {
      queryClient.clear()
    }
    storeSession(token, data)
    set({ user: data, token })
  },
  hydrate: async () => {
    const token = getStoredToken()
    const cached = getStoredUser()
    if (!token) {
      set({ user: null, token: null, hydrated: true })
      return
    }
    // Phones often kill a minimized PWA. Show the cached session immediately
    // instead of blocking the whole app on /auth/me.
    set({ user: cached, token, hydrated: Boolean(cached) })
    try {
      const { data } = await api.get('/auth/me')
      if (cached?.organization?.id && data?.organization?.id && cached.organization.id !== data.organization.id) {
        queryClient.clear()
        void clearPersistedQueryCache()
      }
      storeSession(token, data)
      set({ user: data, token, hydrated: true })
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status
      // Only log out when the server explicitly says the token is invalid/expired (401).
      // Keep the session on temporary network blips, 502s, or backend restarts.
      if (status === 401) {
        clearSession()
        clearRememberedAppPath()
        void clearPersistedQueryCache()
        set({ user: null, token: null, hydrated: true })
      } else {
        set({ user: cached, token, hydrated: true })
      }
    }
  },
  login: async (email, password, slug) => {
    const { data } = await api.post('/auth/login', { email, password, slug: slug || undefined })
    if (data.requiresTwoFactor) {
      return { requiresTwoFactor: true, challengeId: data.challengeId, devCode: data.devCode }
    }
    queryClient.clear()
    localStorage.removeItem('dgn_active_org_id')
    storeSession(data.token, data.user)
    set({ user: data.user, token: data.token })
    return {}
  },
  verifyTwoFactor: async (challengeId, code) => {
    const { data } = await api.post('/auth/2fa/verify', { challengeId, code })
    queryClient.clear()
    localStorage.removeItem('dgn_active_org_id')
    storeSession(data.token, data.user)
    set({ user: data.user, token: data.token })
  },
  enterImpersonation: (token, user, returnPath = '/platform/factories') => {
    const prevToken = getStoredToken()
    const prevUser = getStoredUser()
    if (prevToken && prevUser?.isPlatformAdmin) {
      storePlatformReturn({ token: prevToken, user: prevUser, returnPath })
    }
    queryClient.clear()
    setActiveOrgId(user.organization?.id || null)
    storeSession(token, user)
    set({ user, token })
  },
  exitImpersonation: async () => {
    try {
      await api.post('/auth/impersonation/exit')
    } catch {
      // best-effort audit call
    }
    const saved = getPlatformReturn()
    clearPlatformReturn()
    setActiveOrgId(null)
    queryClient.clear()
    if (saved?.token && saved?.user) {
      storeSession(saved.token, saved.user)
      set({ user: saved.user, token: saved.token })
      try {
        await get().refreshSession()
      } catch {
        // fallback to saved platform admin user
      }
      return saved.returnPath || '/platform/factories'
    }
    clearSession()
    set({ user: null, token: null })
    return '/platform/login'
  },
  logout: () => {
    queryClient.clear()
    clearSession()
    clearRememberedAppPath()
    void clearPersistedQueryCache()
    set({ user: null, token: null })
  },
}))
