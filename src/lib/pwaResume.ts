const LAST_PATH_KEY = 'dgn_last_app_path'
const BOOT_KEY = 'dgn_pwa_booted'

const AUTH_PATHS = ['/login', '/forgot-password', '/reset-password', '/platform/login']

export function isStandalonePwa() {
  if (typeof window === 'undefined') return false
  const media = window.matchMedia?.('(display-mode: standalone)')?.matches
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  return Boolean(media || iosStandalone)
}

function isAuthPath(pathname: string) {
  return AUTH_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}

function isStartPath(pathname: string) {
  if (pathname === '/') return true
  const parts = pathname.split('/').filter(Boolean)
  return parts.length === 1
}

export function rememberAppPath(pathname: string, search = '') {
  if (typeof window === 'undefined') return
  if (isAuthPath(pathname) || pathname.startsWith('/v/')) return
  localStorage.setItem(LAST_PATH_KEY, `${pathname}${search}`)
}

export function consumePwaResumePath(currentPathname: string, currentSearch = '') {
  if (typeof window === 'undefined') return null
  const alreadyBooted = sessionStorage.getItem(BOOT_KEY) === '1'
  sessionStorage.setItem(BOOT_KEY, '1')
  if (alreadyBooted) return null
  if (!isStandalonePwa()) return null
  if (!isStartPath(currentPathname)) return null
  const last = localStorage.getItem(LAST_PATH_KEY)
  if (!last || last === `${currentPathname}${currentSearch}`) return null
  const lastPath = last.split('?')[0] || '/'
  if (isAuthPath(lastPath) || lastPath.startsWith('/v/')) return null
  return last
}

export function clearRememberedAppPath() {
  localStorage.removeItem(LAST_PATH_KEY)
}
