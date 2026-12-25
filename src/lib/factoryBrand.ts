export type FactoryBrand = {
  name: string
  slug: string
  logoUrl: string | null
  isActive: boolean
}

const KEY_PREFIX = 'dgn_factory_brand_'

export function getCachedFactoryBrand(slug?: string | null): FactoryBrand | null {
  if (!slug) return null
  try {
    const raw = localStorage.getItem(`${KEY_PREFIX}${slug}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<FactoryBrand>
    if (!parsed || typeof parsed.name !== 'string' || parsed.slug !== slug) return null
    return {
      name: parsed.name,
      slug: parsed.slug,
      logoUrl: typeof parsed.logoUrl === 'string' ? parsed.logoUrl : null,
      isActive: parsed.isActive !== false,
    }
  } catch {
    return null
  }
}

export function cacheFactoryBrand(brand: FactoryBrand | null) {
  if (!brand?.slug) return
  try {
    localStorage.setItem(`${KEY_PREFIX}${brand.slug}`, JSON.stringify(brand))
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

export function clearCachedFactoryBrand(slug?: string | null) {
  if (!slug) return
  try {
    localStorage.removeItem(`${KEY_PREFIX}${slug}`)
  } catch {
    // Ignore storage errors.
  }
}
