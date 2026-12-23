/** Working product identity. Rename here when the public brand is chosen. */
export const PRODUCT = {
  name: 'Recova',
  shortName: 'Recova',
  tagline: 'Factory control for recycling plants',
  logoSrc: '/product-logo.svg',
} as const

export type OrganizationBrand = {
  id: number
  name: string
  slug: string
  legalName?: string | null
  logoUrl?: string | null
  address?: string | null
  city?: string | null
  country?: string | null
  phone?: string | null
  email?: string | null
  currency?: string | null
  timezone?: string | null
  isActive?: boolean
}

export function factoryDisplayName(org?: OrganizationBrand | null) {
  return org?.name?.trim() || 'Factory'
}

export function factoryInitials(org?: OrganizationBrand | null) {
  const name = factoryDisplayName(org)
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase()
}
