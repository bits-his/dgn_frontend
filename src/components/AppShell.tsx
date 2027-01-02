import { useEffect, useRef, useState, type ComponentType } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { factoryLoginPath } from '@/lib/tenantHost'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Building2,
  ArrowLeftRight,
  Calculator,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  FileText,
  Gauge,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Truck,
  TrendingUp,
  Receipt,
  Users,
  HardHat,
  ClipboardCheck,
  Landmark,
  Wallet,
  Layers,
  Bell,
  BellRing,
  Megaphone,
  X,
  PackagePlus,
  Hammer,
  Droplets,
  Store,
  Warehouse,
  Play,
  RotateCcw,
  Tag,
  Download,
  Recycle,
  BarChart2,
  GitBranch,
} from 'lucide-react'
import { queryClient } from '@/lib/queryClient'
import { useAuthStore } from '@/stores/auth-store'
import {
  enableNotifications,
  getNotificationPermission,
  notificationsSupported,
  showBrowserNotification,
} from '@/lib/notifications'
import { hasPermission } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'
import { isOutletScoped, outletHomePath, outletNavLabel, shopCustomersPath } from '@/lib/outlet'
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt'
import { usePwaInstall } from '@/hooks/usePwaInstall'
import { AnnouncementBanner } from '@/components/AnnouncementBanner'
import { BrandMark } from '@/components/BrandMark'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MENU_PAGES, userHasMenuKey, type MenuPage } from '@/lib/menuAccess'
import { useTranslation } from '@/i18n/LanguageContext'
export type NavItem = {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  end?: boolean
  permission?: string
  badge?: number
  menuKey?: string
}

export function canAccessNavItem(
  user: ReturnType<typeof useAuthStore.getState>['user'],
  item: NavItem,
): boolean {
  if (!user) return false
  // Overview and personal Payment Requisition are accessible to all logged-in factory roles
  if (item.to === '/') return true
  if (item.to === '/requisitions') {
    return user.organization?.enablePaymentVouchers !== false
  }
  if (item.menuKey === 'processing_money' && user.organization?.enableWallet === false) {
    return false
  }
  if (item.menuKey === 'payment_vouchers' && user.organization?.enablePaymentVouchers === false) {
    return false
  }
  if (
    item.menuKey === 'dashboard' &&
    (user.roleCode === 'ADMIN' || user.roleCode === 'FACTORY_MANAGER' || user.permissions?.includes('*'))
  ) {
    return false
  }
  if (
    item.menuKey === 'announcements' &&
    user.roleCode !== 'ADMIN' &&
    user.roleCode !== 'FACTORY_MANAGER' &&
    !user.isPlatformAdmin
  ) {
    return false
  }
  if (item.menuKey === 'second_grade' && user.organization?.enableSecondGrade === false) {
    return false
  }
  const fType = user.organization?.factoryType
  if (fType === 'PRODUCTION') {
    if (['receiving', 'crushing', 'washing', 'second_grade', 'recycle_store', 'recrushing', 'recycling', 'tolling'].includes(item.menuKey || '')) {
      return false
    }
  } else if (fType === 'RECYCLING') {
    if (['production_store', 'production', 'damaged'].includes(item.menuKey || '')) {
      return false
    }
  } else if (fType === 'WASH_ONLY') {
    if (['recrushing', 'recycling', 'tolling', 'production_store', 'production', 'damaged'].includes(item.menuKey || '')) {
      return false
    }
  }
  if (
    item.menuKey &&
    user.factoryMenuAccess &&
    user.factoryMenuAccess.length > 0 &&
    !userHasMenuKey(user.factoryMenuAccess, item.menuKey)
  ) {
    return false
  }
  // Admin has full access to everything the factory was given
  if (user.roleCode === 'ADMIN' || user.permissions?.includes('*')) return true

  // Explicit menuAccess strictly controls which sidebar items this staff member sees.
  if (user.menuAccess && Array.isArray(user.menuAccess) && user.menuAccess.length > 0) {
    if (item.menuKey) {
      if (userHasMenuKey(user.menuAccess, item.menuKey)) return true
      // Shop staff are scoped to one stall — always allow their shop book / customers.
      if (
        item.menuKey === 'distributors' &&
        isOutletScoped(user) &&
        (hasPermission(user, 'sales.view') || hasPermission(user, 'outlet.sell'))
      ) {
        return true
      }
      return false
    }
    if (item.permission) {
      return hasPermission(user, item.permission)
    }
    return true
  }

  if (item.menuKey === 'security') {
    if (user.roleCode === 'STOREKEEPER' || user.roleCode === 'FACTORY_MANAGER') return true
    return false
  }

  if (item.permission) {
    return hasPermission(user, item.permission)
  }
  return true
}

function resolveNavItem(
  item: NavItem,
  user: ReturnType<typeof useAuthStore.getState>['user'],
): NavItem {
  // Factory Distributors link → this user's shop book when outlet-scoped.
  // Keep an explicit label (e.g. "Customers & book") if the nav item already set one.
  if (item.menuKey !== 'distributors' || !isOutletScoped(user)) return item
  const defaultLabel = outletNavLabel(user)
  return {
    ...item,
    to: outletHomePath(user),
    label:
      item.label && item.label !== 'Distributors' ? item.label : defaultLabel,
  }
}

const MENU_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  receiving: PackagePlus,
  crushing: Hammer,
  washing: Droplets,
  second_grade: Layers,
  // drying: Sun, // retired stage
  recycle_store: Recycle,
  recrushing: RotateCcw,
  tolling: Recycle,
  recycling: Recycle,
  production_store: Warehouse,
  store_labels: Tag,
  store_purchase: PackagePlus,
  production: Play,
  damaged: AlertTriangle,
  qc: ShieldCheck,
  inventory: Boxes,
  security: Shield,
  sales: Truck,
  pricing: Tag,
  distributors: Store,
  batches: Search,
  masters: Boxes,
  processing_money: Wallet,
  payment_vouchers: Receipt,
  bank_accounts: Landmark,
  expenses: Receipt,
  attendance: ClipboardCheck,
  staff: Users,
  operators: HardHat,
  payroll: Wallet,
  dashboard: LayoutDashboard,
  machines: Gauge,
  sales_margins: TrendingUp,
  costs: Calculator,
  analytics: BarChart2,
  reports: BarChart2,
  overhead: Layers,
  alerts: Bell,
  announcements: Megaphone,
}

function navItemsFor(slot: MenuPage['nav']): NavItem[] {
  return MENU_PAGES.filter((page) => page.nav === slot).map((page) => ({
    to: page.to,
    label: page.label,
    icon: MENU_ICONS[page.key] || Boxes,
    end: page.end,
    permission: page.permission,
    menuKey: page.key,
  }))
}

const mainNavTop: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
]

const processingNav = navItemsFor('processing')
const recyclingNav = navItemsFor('processingMore')
const productionNav = navItemsFor('production')
const operationsAll = navItemsFor('operations')
const productionOpsNav = operationsAll.filter((item) =>
  ['batches', 'security', 'distributors'].includes(item.menuKey || ''),
)
const salesStockNav = operationsAll.filter((item) =>
  ['inventory', 'pricing', 'sales'].includes(item.menuKey || ''),
)
const financeAll = navItemsFor('finance')
const financeOnlyNav: NavItem[] = [
  { to: '/requisitions', label: 'Payment requisition', icon: FileText },
  ...financeAll.filter((item) =>
    ['payment_vouchers', 'processing_money', 'expenses', 'overhead', 'bank_accounts'].includes(item.menuKey || ''),
  ),
]
const intelligenceAll = navItemsFor('intelligence')
const overviewExtraNav = intelligenceAll.filter((item) => item.menuKey === 'dashboard')
const intelligenceNav = intelligenceAll.filter((item) =>
  ['reports', 'analytics', 'machines'].includes(item.menuKey || ''),
)
const systemNav: NavItem[] = [
  ...intelligenceAll.filter((item) => item.menuKey === 'alerts'),
  { to: '/announcements', label: 'Announcements', icon: Megaphone, menuKey: 'announcements' },
  ...operationsAll.filter((item) => item.menuKey === 'masters'),
  { to: '/billing', label: 'Billing & invoices', icon: Receipt, permission: 'settings.manage' },
  { to: '/account', label: 'Security', icon: ShieldCheck },
]

function NavList({
  items,
  onNavigate,
  user,
  nested = false,
}: {
  items: NavItem[]
  onNavigate?: () => void
  user: ReturnType<typeof useAuthStore.getState>['user']
  nested?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1">
      {items.map((raw) => {
        const item = resolveNavItem(raw, user)
        if (!canAccessNavItem(user, item)) return null
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl text-sm font-medium transition-colors',
                nested ? 'px-3 py-2' : 'px-3 py-2.5',
                isActive
                  ? 'bg-[var(--bg-sidebar-active)] text-white shadow-inner'
                  : 'text-zinc-300 hover:bg-[var(--bg-sidebar-hover)] hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex items-center justify-center rounded-lg',
                    nested ? 'size-7' : 'size-8',
                    isActive ? 'bg-[var(--accent)] text-[#1a1205]' : 'bg-white/5 text-zinc-300',
                  )}
                >
                  <Icon className={nested ? 'size-3.5' : 'size-4'} />
                </span>
                {t(item.label)}
                {item.badge != null && item.badge > 0 && (
                  <span
                    className={cn(
                      'ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold',
                      isActive ? 'bg-[var(--accent)] text-[#1a1205]' : 'bg-red-500 text-white',
                    )}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
        )
      })}
    </div>
  )
}

export function AppShell() {
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const exitImpersonation = useAuthStore((s) => s.exitImpersonation)
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [switchingFactory, setSwitchingFactory] = useState(false)
  const [exitingImp, setExitingImp] = useState(false)
  const canSwitchFactory = (user?.accessibleFactories?.length || 0) > 1

  const handleSwitchFactory = async (rawId: string) => {
    const nextId = Number(rawId)
    const prevId = Number(user?.organization?.id || 0)
    if (!nextId || nextId === prevId || switchingFactory) return
    const chosen = user?.accessibleFactories?.find((f) => f.id === nextId)
    setSwitchingFactory(true)
    const prevStored = localStorage.getItem('dgn_active_org_id')
    await queryClient.cancelQueries()
    queryClient.clear()
    localStorage.setItem('dgn_active_org_id', String(nextId))
    try {
      await useAuthStore.getState().refreshSession()
      queryClient.clear()
      setMobileOpen(false)
      navigate(chosen?.factoryType === 'GROUP' ? '/group' : '/')
    } catch {
      if (prevStored) localStorage.setItem('dgn_active_org_id', prevStored)
      else localStorage.removeItem('dgn_active_org_id')
    } finally {
      setSwitchingFactory(false)
    }
  }

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dgn_active_org_id' || e.key === 'dgn_token') {
        void queryClient.cancelQueries()
        queryClient.clear()
        if (e.key === 'dgn_active_org_id') {
          void useAuthStore.getState().refreshSession().catch(() => {})
        }
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission(),
  )
  const { isInstallable, isInstalled, promptInstall } = usePwaInstall()
  const prevOpenAlerts = useRef<number | null>(null)
  const prevPvActions = useRef<number | null>(null)

  const canSeeAlerts = hasPermission(user, 'alert.view')
  const alertSummary = useQuery({
    queryKey: ['alerts-summary'],
    queryFn: async () => {
      const { data } = await api.get('/alerts/summary')
      return data.data as { total: number; unacknowledged: number; bySeverity: Record<string, number> }
    },
    enabled: canSeeAlerts,
    refetchInterval: 30_000,
  })

  const openCount = alertSummary.data?.total ?? 0
  const criticalCount = alertSummary.data?.bySeverity.CRITICAL ?? 0

  const canPollPv =
    Boolean(user) &&
    !isOutletScoped(user) &&
    user?.organization?.enablePaymentVouchers !== false &&
    (!user?.factoryMenuAccess?.length || user.factoryMenuAccess.includes('payment_vouchers'))

  const pvSummary = useQuery({
    queryKey: ['pv-summary', user?.id, user?.organization?.id],
    queryFn: async () => {
      const { data } = await api.get('/payment-vouchers/summary')
      return data.data as {
        myActionCount: number
        requisitionActionCount?: number
        voucherActionCount?: number
      }
    },
    enabled: canPollPv,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  })
  const requisitionActionCount = pvSummary.data?.requisitionActionCount ?? 0
  const pvActionCount = pvSummary.data?.voucherActionCount ?? pvSummary.data?.myActionCount ?? 0

  useEffect(() => {
    if (notifPermission !== 'granted') return
    if (canSeeAlerts && alertSummary.data) {
      const next = alertSummary.data.total ?? 0
      if (prevOpenAlerts.current !== null && next > prevOpenAlerts.current) {
        const added = next - prevOpenAlerts.current
        showBrowserNotification({
          title: 'New factory alert',
          body: `${added} new alert${added === 1 ? '' : 's'} need attention.`,
          url: '/alerts',
          tag: 'fm-alert-summary',
        })
      }
      prevOpenAlerts.current = next
    }
  }, [alertSummary.data, canSeeAlerts, notifPermission])

  useEffect(() => {
    if (notifPermission !== 'granted') return
    if (pvSummary.data) {
      const next = pvActionCount
      if (prevPvActions.current !== null && next > prevPvActions.current) {
        const added = next - prevPvActions.current
        showBrowserNotification({
          title: 'Payment voucher needs attention',
          body: `${added} payment voucher${added === 1 ? '' : 's'} waiting for your review.`,
          url: '/payment-vouchers',
          tag: 'fm-pv-summary',
        })
      }
      prevPvActions.current = next
    }
  }, [pvSummary.data, pvActionCount, notifPermission])

  const handleEnableNotifications = async () => {
    const result = await enableNotifications()
    setNotifPermission(result.permission)
    if (result.permission === 'granted') {
      showBrowserNotification({
        title: 'Notifications enabled',
        body: result.pushSubscribed
          ? 'You will receive alerts, approvals, sales, and memos even when the app is closed.'
          : 'You will receive alerts, approvals, sales, and memos in your browser.',
        url: '/alerts',
        tag: 'fm-notif-enabled',
      })
    }
  }

  const overviewItems: NavItem[] = [
    ...mainNavTop,
    ...overviewExtraNav.map((item) =>
      item.menuKey === 'alerts' ? { ...item, badge: openCount } : item,
    ),
  ]

  const financeItems: NavItem[] = financeOnlyNav.map((item) =>
    item.to === '/requisitions'
      ? { ...item, badge: requisitionActionCount }
      : item.menuKey === 'payment_vouchers'
        ? { ...item, badge: pvActionCount }
        : item,
  )

  const intelligenceItems: NavItem[] = intelligenceNav
  const intelligenceItemsWithReport: NavItem[] = intelligenceItems
  const peopleNav: NavItem[] = [
    ...financeAll.filter((item) => ['staff', 'operators', 'attendance'].includes(item.menuKey || '')),
    { to: '/staff-loans', label: 'Loans & advances', icon: Wallet, permission: 'labour.view' },
    ...financeAll.filter((item) => item.menuKey === 'payroll'),
  ]

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg-sidebar)] text-white">
      <div className="shrink-0 border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <BrandMark
            size={44}
            src={user?.organization?.logoUrl}
            alt={user?.organization?.name || 'Factory'}
            className="rounded-full bg-white ring-1 ring-white/20"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">{user?.organization?.name || 'Factory'}</p>
            <p className="truncate text-xs text-zinc-400">
              {user?.organization?.parentId
                ? (user.accessibleFactories?.find((f) => f.id === user.organization?.parentId)?.name || 'Factory Manager')
                : 'Factory Manager'}
            </p>
          </div>
        </div>

        {canSwitchFactory && (
          <div className="mt-3.5">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              {t('Switch factory')}
            </p>
            <Select
              value={String(user?.organization?.id || '')}
              onValueChange={handleSwitchFactory}
            >
              <SelectTrigger
                aria-label={t('Switch factory')}
                disabled={switchingFactory}
                className="h-9 w-full rounded-xl border-white/10 bg-white/5 px-3 text-xs font-medium text-white shadow-none hover:bg-white/10 focus:border-white/25 disabled:opacity-60"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Building2 className="size-3.5 shrink-0 text-zinc-400" />
                  <SelectValue placeholder={t('Select factory')} className="text-left text-white" />
                </span>
              </SelectTrigger>
              <SelectContent className="border-white/10 bg-zinc-900 p-1.5 text-zinc-100 shadow-xl">
                {(user?.accessibleFactories || []).map((f) => (
                  <SelectItem
                    key={f.id}
                    value={String(f.id)}
                    className={cn(
                      'rounded-lg px-2.5 py-2 text-xs text-zinc-200 hover:bg-white/10 hover:text-white active:bg-white/15',
                      String(user?.organization?.id) === String(f.id) &&
                        'bg-white/10 font-semibold text-white'
                    )}
                  >
                    {f.factoryType === 'GROUP' ? `${f.name} (Group)` : f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
          {t(user?.organization?.factoryType === 'GROUP' ? 'Group' : isOutletScoped(user) ? 'Shop' : 'Overview')}
        </p>
        {user?.organization?.factoryType === 'GROUP' ? (
          <div className="space-y-4">
            <NavList
              items={[
                { to: '/group', label: 'Overview', icon: LayoutDashboard, end: true },
                { to: '/analytics', label: 'Factory analytics', icon: BarChart2 },
                { to: '/group/inventory', label: 'Factory stock', icon: Warehouse },
                { to: '/group/sales', label: 'Sales & balances', icon: Truck },
                { to: '/group/expenses', label: 'Expenses & approvals', icon: Receipt },
                { to: '/group/staff', label: 'Staff', icon: Users },
                { to: '/group/directory/operators', label: 'Operators', icon: HardHat },
                { to: '/group/people', label: 'Payroll & attendance', icon: ClipboardCheck },
                { to: '/group/alerts', label: 'Alerts', icon: Bell },
                { to: '/group/reports', label: 'Reports', icon: BarChart2 },
                { to: '/group/orders', label: 'Factory orders', icon: ArrowLeftRight },
              ]}
              user={user}
              onNavigate={() => setMobileOpen(false)}
            />
            <div>
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                {t('System')}
              </p>
              <NavList
                items={[
                  { to: '/announcements', label: 'Announcements', icon: Megaphone },
                  { to: '/billing', label: 'Billing & invoices', icon: Receipt },
                  { to: '/account', label: 'Security', icon: ShieldCheck },
                ]}
                user={user}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </div>
        ) : isOutletScoped(user) ? (
          <NavList
            items={[
              { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
              { to: '/shop/sales/new', label: 'Record sale', icon: Truck, permission: 'outlet.sell' },
              {
                to: shopCustomersPath(),
                label: 'Customers',
                icon: Users,
                permission: 'outlet.sell',
              },
              {
                to: outletHomePath(user),
                label: 'Book',
                icon: Store,
                permission: 'sales.view',
              },
            ]}
            user={user}
            onNavigate={() => setMobileOpen(false)}
          />
        ) : (
          <div className="space-y-4">
            <NavList
              items={
                user?.isGroupAdmin || (user?.accessibleFactories?.length || 0) > 1
                  ? [{ to: '/group', label: 'Group overview', icon: Building2 }, ...overviewItems]
                  : overviewItems
              }
              user={user}
              onNavigate={() => setMobileOpen(false)}
            />

            {(() => {
              const recycleFlowItems: NavItem[] = [
                ...processingNav,
                ...recyclingNav,
                ...(user?.organization?.factoryType === 'RECYCLING' ||
                Boolean(user?.organization?.allowRawMaterialSale) ||
                Boolean(user?.organization?.allowPelletSaleToProduction) ||
                Boolean(user?.organization?.allowCrushedMaterialSale)
                  ? [
                      {
                        to: '/pellet-sales',
                        label:
                          user?.organization?.allowRawMaterialSale ||
                          user?.organization?.allowPelletSaleToProduction
                            ? 'Pellet / raw sales'
                            : 'Crushed sales',
                        icon: Truck,
                        permission: 'sales.view',
                      },
                    ]
                  : []),
              ]
              const showRecycleFlow = recycleFlowItems.some((i) => canAccessNavItem(user, i))
              const showProdFlow = productionNav.some((i) => canAccessNavItem(user, i))
              const isGroupMember = Boolean(
                user?.isGroupAdmin ||
                  user?.organization?.parentId ||
                  (user?.accessibleFactories?.length || 0) > 1,
              )
              const opsItems: NavItem[] = [
                ...(isGroupMember
                  ? [{ to: '/inter-company', label: 'Factory orders', icon: ArrowLeftRight }]
                  : []),
                ...productionOpsNav,
              ]
              const showOps = opsItems.some((i) => canAccessNavItem(user, i))
              return (
                <>
                  {showRecycleFlow && (
                    <div>
                      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                        {t('Recycling flow')}
                      </p>
                      <div className="space-y-1">
                        <NavList items={recycleFlowItems} user={user} onNavigate={() => setMobileOpen(false)} />
                      </div>
                    </div>
                  )}

                  {showProdFlow && (
                    <div>
                      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                        {t('Production flow')}
                      </p>
                      <div className="space-y-1">
                        <NavList items={productionNav} user={user} onNavigate={() => setMobileOpen(false)} />
                      </div>
                    </div>
                  )}

                  {showOps && (
                    <div>
                      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                        {t('Operations')}
                      </p>
                      <div className="space-y-1">
                        <NavList items={opsItems} user={user} onNavigate={() => setMobileOpen(false)} />
                      </div>
                    </div>
                  )}
                </>
              )
            })()}

            {(salesStockNav.some((i) => canAccessNavItem(user, i)) ||
              ((Boolean(user?.organization?.allowRawMaterialSale) ||
                Boolean(user?.organization?.allowPelletSaleToProduction) ||
                Boolean(user?.organization?.allowCrushedMaterialSale)) &&
                user?.organization?.factoryType !== 'RECYCLING' &&
                user?.organization?.factoryType !== 'WASH_ONLY' &&
                hasPermission(user, 'sales.view'))) && (
              <div>
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  {t('Sales & stock')}
                </p>
                <NavList
                  items={[
                    ...salesStockNav,
                    ...((Boolean(user?.organization?.allowRawMaterialSale) ||
                      Boolean(user?.organization?.allowPelletSaleToProduction) ||
                      Boolean(user?.organization?.allowCrushedMaterialSale)) &&
                    user?.organization?.factoryType !== 'RECYCLING' &&
                    user?.organization?.factoryType !== 'WASH_ONLY'
                      ? [
                          {
                            to: '/pellet-sales',
                            label:
                              user?.organization?.allowRawMaterialSale ||
                              user?.organization?.allowPelletSaleToProduction
                                ? 'Pellet / raw sales'
                                : 'Crushed sales',
                            icon: Truck,
                            permission: 'sales.view',
                            menuKey: 'sales',
                          },
                        ]
                      : []),
                  ]}
                  user={user}
                  onNavigate={() => setMobileOpen(false)}
                />
              </div>
            )}

            {financeItems.some((i) => canAccessNavItem(user, i)) && (
              <div>
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  {t('Finance')}
                </p>
                <NavList items={financeItems} user={user} onNavigate={() => setMobileOpen(false)} />
              </div>
            )}

            {peopleNav.some((i) => canAccessNavItem(user, i)) && (
              <div>
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  {t('People & payroll')}
                </p>
                <NavList items={peopleNav} user={user} onNavigate={() => setMobileOpen(false)} />
              </div>
            )}

            {intelligenceItemsWithReport.some((i) => canAccessNavItem(user, i)) && (
              <div>
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  {t('Intelligence')}
                </p>
                <NavList items={intelligenceItemsWithReport} user={user} onNavigate={() => setMobileOpen(false)} />
              </div>
            )}

            <div>
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                {t('System')}
              </p>
              <NavList
                items={systemNav.filter((item) => !(item.to === '/billing' && user?.organization?.parentId))}
                user={user}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-white/10 p-3">
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2">
          <p className="truncate text-xs font-medium text-white">
            {user?.firstname} {user?.lastname}
          </p>
          <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-300">
            {user?.roleCode}
          </span>
        </div>

        <button
          type="button"
          className="dgn-btn dgn-btn-ghost w-full justify-start text-zinc-300 hover:bg-white/5 hover:text-white"
          onClick={() => {
            const loginPath = factoryLoginPath(user?.organization?.loginSlug || user?.organization?.slug)
            logout()
            navigate(loginPath)
          }}
        >
          <LogOut className="size-4" />
          {t('Sign out')}
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[280px_1fr] print:block print:min-h-0">
      <aside className="sticky top-0 hidden h-svh overflow-hidden bg-[var(--bg-sidebar)] lg:block pt-safe print:hidden">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-80 overflow-hidden bg-[var(--bg-sidebar)] shadow-2xl pt-safe pb-safe">
            {sidebar}
          </div>
        </div>
      )}

      <div className="min-w-0 pb-safe print:pb-0">
        <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-white/80 backdrop-blur-md pt-safe print:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-xl border border-[var(--line)] bg-white p-2 lg:hidden"
                onClick={() => setMobileOpen(true)}
              >
                {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
              </button>
             {/* <BrandMark size={32} className="lg:hidden" /> */}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight">
                  {user?.organization?.name || t('Factory Manager')}
                </p>
                <p className="truncate text-xs text-[var(--ink-muted)]">
                  {user?.organization?.factoryType === 'GROUP'
                    ? `${t('Group control')} · ${t('All sub-factories')}`
                    : String(user?.organization?.factoryType || 'FACTORY')
                        .toLowerCase()
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, (c) => c.toUpperCase())}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {notificationsSupported() && notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  className="flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
                  title="Turn on browser & PWA notifications"
                >
                  <BellRing className="size-3.5" />
                  <span className="hidden sm:inline">{t('Enable alerts')}</span>
                </button>
              )}
              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  className="flex items-center gap-1.5 rounded-full bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/80 px-2.5 py-1 text-xs font-bold transition-colors hover:bg-violet-100 shadow-xs"
                  onClick={() => promptInstall()}
                  title="Install Factory Manager"
                >
                  <Download className="size-3.5 text-violet-600 dark:text-violet-400" />
                  <span className="hidden sm:inline">{t('Install App')}</span>
                </button>
              )}
              {canSeeAlerts && openCount > 0 && (
                <button
                  type="button"
                  className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold sm:flex ${
                    criticalCount > 0
                      ? 'bg-red-50 text-red-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                  onClick={() => navigate('/alerts')}
                >
                  <Bell className="size-3.5" />
                  {t(openCount === 1 ? '{count} alert' : '{count} alerts', { count: openCount })}
                </button>
              )}
              <div className="hidden items-center gap-2 rounded-full bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-strong)] sm:flex">
                <GitBranch className="size-3.5" />
                {t('Traceable batches')}
              </div>
            </div>
          </div>
        </header>

        {user?.impersonation?.active ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-100/95 px-4 py-2 text-xs text-amber-950 sm:px-6 print:hidden">
            <div className="flex items-center gap-2 font-medium">
              <ShieldAlert className="size-4 shrink-0 text-amber-800" />
              <span>
                Support mode · Viewing <strong>{user.organization?.name}</strong>
                {user.impersonation.targetEmail ? ` as ${user.impersonation.targetEmail}` : ' (Admin view)'}
                {' · '}Signed in by {user.impersonation.byEmail}
              </span>
            </div>
            <button
              type="button"
              disabled={exitingImp}
              onClick={async () => {
                setExitingImp(true)
                const backTo = await exitImpersonation()
                setExitingImp(false)
                navigate(backTo)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/80 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 shadow-xs hover:bg-amber-50 disabled:opacity-60"
            >
              <ArrowLeft className="size-3.5" />
              {exitingImp ? 'Exiting…' : 'Exit to Platform Admin'}
            </button>
          </div>
        ) : null}
        {user?.subscription && !user.subscription.paid ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 sm:px-6">
            Subscription {user.subscription.label.toLowerCase()}
            {user.subscription.planName ? ` · ${user.subscription.planName}` : ''}
          </div>
        ) : null}
        <main className="px-0 py-0">
          <AnnouncementBanner />
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      <PwaInstallPrompt />
    </div>
  )
}
