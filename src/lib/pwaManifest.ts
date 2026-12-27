let currentBlobUrl: string | null = null

const RESERVED_PATHS = new Set([
  'login',
  'platform',
  'forgot-password',
  'reset-password',
  'change-password',
  'v',
  'sales',
  'shop',
  'account',
  'billing',
  'dashboard',
  'alerts',
  'group',
  'inter-company',
  'tolling',
  'announcements',
  'floor',
  'receiving',
  'process',
  'production',
  'recycle-store',
  'security',
  'machines',
  'inventory',
  'distributors',
  'pricing',
  'wallet',
  'payment-vouchers',
  'requisitions',
  'bank-accounts',
  'expenses',
  'attendance',
  'payroll',
  'staff',
  'staff-loans',
  'loans',
  'work-targets',
  'operators',
  'batches',
  'masters',
  'intelligence',
  'analytics',
  'reports',
])

function formatSlugLabel(slug: string): string {
  const clean = slug.trim().toLowerCase()
  if (!clean) return ''
  if (clean.length <= 4) return clean.toUpperCase()
  return clean
    .split('-')
    .filter(Boolean)
    .map((part) => (part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
    .join(' ')
}

export function extractSlugFromPath(pathname: string): string | null {
  const parts = pathname.split('/').filter(Boolean)
  if (!parts.length) return null
  if (parts[0] === 'login' && parts[1]) return parts[1].toLowerCase()
  if ((parts[0] === 'forgot-password' || parts[0] === 'reset-password') && parts[1]) {
    return parts[1].toLowerCase()
  }
  if (RESERVED_PATHS.has(parts[0].toLowerCase())) return null
  return parts[0].toLowerCase()
}

export function updatePwaManifest({
  slug,
  orgName,
}: {
  slug?: string | null
  orgName?: string | null
}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return

  const origin = window.location.origin
  const cleanSlug = (slug || '').trim().toLowerCase()
  const cleanName = (orgName || '').trim()
  const label = cleanName || formatSlugLabel(cleanSlug)

  const appName = label
    ? label.toLowerCase().includes('factory manager')
      ? label
      : `${label} Factory Manager`
    : 'Factory Manager'

  const shortName = label
    ? label.length <= 16
      ? label
      : `${formatSlugLabel(cleanSlug) || label.slice(0, 12)}`
    : 'Factory Manager'

  const startPath = cleanSlug ? `/${cleanSlug}` : '/'

  document.title = appName

  let appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')
  if (!appleTitle) {
    appleTitle = document.createElement('meta')
    appleTitle.name = 'apple-mobile-web-app-title'
    document.head.appendChild(appleTitle)
  }
  appleTitle.content = shortName

  let descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (descMeta) descMeta.content = appName

  const manifest = {
    id: `${origin}${startPath}`,
    name: appName,
    short_name: shortName,
    description: appName,
    start_url: `${origin}${startPath}`,
    scope: `${origin}/`,
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#12171d',
    categories: ['business', 'productivity', 'utilities'],
    icons: [
      { src: `${origin}/favicon-32x32.png`, sizes: '32x32', type: 'image/png', purpose: 'any' },
      { src: `${origin}/favicon-48x48.png`, sizes: '48x48', type: 'image/png', purpose: 'any' },
      { src: `${origin}/apple-touch-icon.png`, sizes: '180x180', type: 'image/png', purpose: 'any' },
      { src: `${origin}/pwa-192x192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${origin}/pwa-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${origin}/pwa-maskable-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }

  const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' })
  const nextUrl = URL.createObjectURL(blob)

  let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'manifest'
    document.head.appendChild(link)
  }
  link.href = nextUrl

  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl)
  }
  currentBlobUrl = nextUrl
}
