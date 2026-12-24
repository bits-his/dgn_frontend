import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth-store'
import { factoryLoginPath } from '@/lib/tenantHost'

export function ProtectedRoute() {
  const user = useAuthStore((s) => s.user)
  const hydrated = useAuthStore((s) => s.hydrated)
  const location = useLocation()

  if (!hydrated) {
    return (
      <div className="flex min-h-svh items-center justify-center text-zinc-600">
        Loading…
      </div>
    )
  }

  if (!user) {
    const loginPath = location.pathname.startsWith('/platform')
      ? '/platform/login'
      : factoryLoginPath()
    return <Navigate to={loginPath} replace />
  }

  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />
  }

  if (user.isPlatformAdmin && !location.pathname.startsWith('/platform') && location.pathname !== '/change-password') {
    return <Navigate to="/platform" replace />
  }

  if (!user.isPlatformAdmin && location.pathname.startsWith('/platform')) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
