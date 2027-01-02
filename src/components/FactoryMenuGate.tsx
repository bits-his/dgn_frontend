import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { MENU_PAGES, userHasMenuKey } from '@/lib/menuAccess'
import { useAuthStore } from '@/stores/auth-store'

function menuKeyForPath(pathname: string) {
  const match = MENU_PAGES.find((page) =>
    page.end ? pathname === page.to : pathname === page.to || pathname.startsWith(`${page.to}/`),
  )
  if (match) return match.key
  if (pathname.startsWith('/pellet-sales') || pathname.startsWith('/crushed-sales')) return 'sales'
  if (pathname.startsWith('/reports')) return 'reports'
  if (pathname.startsWith('/analytics')) return 'analytics'
  if (pathname.startsWith('/overhead') || pathname.startsWith('/costs/overhead')) return 'overhead'
  if (pathname.startsWith('/qc')) return 'qc'
  if (pathname.startsWith('/wallet') || pathname.startsWith('/processing-money')) return 'processing_money'
  if (pathname.startsWith('/shop/')) return 'distributors'
  if (pathname.startsWith('/suppliers')) return 'masters'
  return null
}

export function FactoryMenuGate() {
  const user = useAuthStore((s) => s.user)
  const location = useLocation()
  const key = menuKeyForPath(location.pathname)
  const groupAdminAnalytics = Boolean(user?.isGroupAdmin) && (key === 'analytics' || location.pathname.startsWith('/group'))
  const materialSalesPath =
    location.pathname.startsWith('/pellet-sales') || location.pathname.startsWith('/crushed-sales')
  const materialSalesAllowed =
    materialSalesPath &&
    (userHasMenuKey(user?.factoryMenuAccess, 'sales') ||
      userHasMenuKey(user?.factoryMenuAccess, 'recycle_store'))
  if (
    key &&
    !groupAdminAnalytics &&
    !materialSalesAllowed &&
    user?.factoryMenuAccess &&
    user.factoryMenuAccess.length > 0 &&
    !userHasMenuKey(user.factoryMenuAccess, key)
  ) {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}
