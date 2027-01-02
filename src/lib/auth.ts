export type FactoryType = 'FULL' | 'GROUP' | 'RECYCLING' | 'WASH_ONLY' | 'PRODUCTION'

export type AccessibleFactory = {
  id: number
  name: string
  slug: string
  logoUrl?: string | null
  factoryType: FactoryType | string
  parentId?: number | null
  isHome?: boolean
}

export type AuthUser = {
  id: number
  firstname: string
  lastname: string
  username: string
  email: string
  roleCode: string
  employeeId?: number | null
  menuAccess?: string[]
  factoryMenuAccess?: string[]
  subscription?: {
    status: string
    label: string
    paid: boolean
    planName?: string | null
    paidThrough?: string | null
    currentPeriodEnd?: string | null
  } | null
  outletCustomerId?: number | null
  outlet?: {
    id: number
    code: string
    name: string
    kind?: string | null
  } | null
  organizationId?: number | null
  organization?: {
    id: number
    name: string
    slug: string
    loginSlug?: string | null
    legalName?: string | null
    logoUrl?: string | null
    currency?: string | null
    timezone?: string | null
    isActive?: boolean
    parentId?: number | null
    factoryType?: FactoryType | string
    enableWallet?: boolean
    enablePaymentVouchers?: boolean
    scrapBuyMode?: 'STANDARD' | 'MULTI_PRICE_EXCLUDE_WASTE' | string
    requireScrapGpsPhoto?: boolean
    enableBulkProcessing?: boolean
    enableOpenCrushing?: boolean
    enableSieving?: boolean
    enableSecondGrade?: boolean
    skipRecycleTransfer?: boolean
    enableMarketShops?: boolean
    enableTeams?: boolean
    enableMultiPricing?: boolean
    allowSalesDiscount?: boolean
    maxDiscountPercent?: number
    allowRawMaterialSale?: boolean
    allowPelletSaleToProduction?: boolean
    mergeRecycleStoreByColor?: boolean
    allowCrushedMaterialSale?: boolean
    enableWorkTargets?: boolean
    approvalMode?: 'ADMIN_OR_MANAGER' | 'MANAGER_THEN_ADMIN' | 'ADMIN_ONLY' | string
  } | null
  accessibleFactories?: AccessibleFactory[]
  isGroupAdmin?: boolean
  isPlatformAdmin?: boolean
  impersonation?: {
    active: boolean
    byUserId: number
    byEmail: string
    byName?: string
    factoryId: number
    factoryName: string
    targetUserId?: number | null
    targetEmail?: string | null
  } | null
  mustChangePassword?: boolean
  twoFactorEnabled?: boolean
  mustActivateTwoFactor?: boolean
  permissions: string[]
}

const TOKEN_KEY = 'dgn_token'
const USER_KEY = 'dgn_user'
const ACTIVE_ORG_KEY = 'dgn_active_org_id'
const PLATFORM_RETURN_KEY = 'dgn_platform_return'

export type PlatformReturnState = {
  token: string
  user: AuthUser
  returnPath: string
}

export function storePlatformReturn(state: PlatformReturnState) {
  localStorage.setItem(PLATFORM_RETURN_KEY, JSON.stringify(state))
}

export function getPlatformReturn(): PlatformReturnState | null {
  const raw = localStorage.getItem(PLATFORM_RETURN_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as PlatformReturnState
  } catch {
    return null
  }
}

export function clearPlatformReturn() {
  localStorage.removeItem(PLATFORM_RETURN_KEY)
}

export function getActiveOrgId(): number | null {
  const raw = localStorage.getItem(ACTIVE_ORG_KEY)
  const n = Number(raw || 0)
  return n > 0 ? n : null
}

export function getEffectiveOrgId(user?: AuthUser | null): number {
  return getActiveOrgId() || Number(user?.organization?.id || 0) || 0
}

export function setActiveOrgId(orgId: number | null) {
  if (orgId && orgId > 0) {
    localStorage.setItem(ACTIVE_ORG_KEY, String(orgId))
  } else {
    localStorage.removeItem(ACTIVE_ORG_KEY)
  }
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as AuthUser
  } catch {
    return null
  }
}

export function storeSession(token: string, user: AuthUser) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(ACTIVE_ORG_KEY)
  localStorage.removeItem(PLATFORM_RETURN_KEY)
  try {
    sessionStorage.clear()
  } catch {
    // ignore storage errors
  }
}

export function hasPermission(user: AuthUser | null, permission: string) {
  return Boolean(
    user?.permissions?.includes('*') || user?.permissions?.includes(permission),
  )
}
