const RESERVED = new Set([
  'www',
  'platform',
  'api',
  'admin',
  'app',
  'login',
  'forgot-password',
  'reset-password',
  'v',
  'dashboard',
  'alerts',
  'group',
  'floor',
  'receiving',
  'process',
  'production',
  'security',
  'machines',
  'inventory',
  'qc',
  'sales',
  'analytics',
  'reports',
  'intelligence',
  'pricing',
  'distributors',
  'shop',
  'batches',
  'expenses',
  'requisitions',
  'payment-vouchers',
  'wallet',
  'processing-money',
  'bank-accounts',
  'attendance',
  'staff',
  'operators',
  'labour',
  'payroll',
  'costs',
  'suppliers',
  'masters',
  'account',
])

const SLUG_KEY = 'dgn_factory_slug'

function validSlug(value: string | null | undefined) {
  const slug = String(value || '').trim().toLowerCase()
  if (!slug || RESERVED.has(slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null
  return slug
}

export function factorySlugFromHost(hostname = window.location.hostname) {
  const host = String(hostname || '').toLowerCase()
  if (!host || host === 'localhost' || host === '127.0.0.1') return null

  if (host.endsWith('.localhost')) {
    const slug = host.slice(0, -'.localhost'.length)
    if (!slug || slug.includes('.')) return null
    return validSlug(slug)
  }

  const root = String(import.meta.env.VITE_APP_ROOT_DOMAIN || '').toLowerCase()
  if (root && host.endsWith(`.${root}`)) {
    const slug = host.slice(0, -(root.length + 1))
    if (!slug || slug.includes('.')) return null
    return validSlug(slug)
  }

  return null
}

export function factorySlugFromPath(pathname = window.location.pathname) {
  const parts = String(pathname || '').split('/').filter(Boolean)
  if ((parts[0] === 'login' || parts[0] === 'forgot-password' || parts[0] === 'reset-password') && parts[1]) {
    return validSlug(parts[1])
  }
  if (
    parts.length === 1 ||
    (parts.length === 2 && (parts[1] === 'login' || parts[1] === 'forgot-password' || parts[1] === 'reset-password'))
  ) {
    return validSlug(parts[0])
  }
  return null
}

export function currentFactorySlug(routeSlug?: string | null) {
  return factorySlugFromHost() || validSlug(routeSlug) || factorySlugFromPath()
}

export function rememberFactorySlug(slug?: string | null) {
  const next = validSlug(slug)
  if (next) localStorage.setItem(SLUG_KEY, next)
  else localStorage.removeItem(SLUG_KEY)
}

export function rememberedFactorySlug() {
  return validSlug(localStorage.getItem(SLUG_KEY))
}

export function factoryLoginPath(slug?: string | null) {
  if (factorySlugFromHost()) return '/login'
  const next = validSlug(slug) || factorySlugFromPath() || rememberedFactorySlug()
  return next ? `/${next}` : '/login'
}

export function factoryForgotPasswordPath(slug?: string | null) {
  if (factorySlugFromHost()) return '/forgot-password'
  const next = validSlug(slug) || factorySlugFromPath() || rememberedFactorySlug()
  return next ? `/${next}/forgot-password` : '/forgot-password'
}

export function factoryHostLabel(slug: string) {
  const root = String(import.meta.env.VITE_APP_ROOT_DOMAIN || '')
  if (root) return `${slug}.${root}`
  if (typeof window === 'undefined') return `/${slug}`
  return `${window.location.host}/${slug}`
}
