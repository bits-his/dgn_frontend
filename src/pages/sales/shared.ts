export type SaleCustomer = {
  id: number
  name: string
  code: string | null
  customerType: string | null
  contactPerson: string | null
  phone: string | null
  minOrderQty?: number
  priceTier?: string
  creditLimit?: number
  paymentTermsDays?: number
  distributorKind?: string | null
  siblingOrganizationId?: number | null
  isMaterialCustomer?: boolean
  materialCreditLimit?: number
  materialCredit?: {
    creditLimit: number
    outstanding: number
    available: number
    utilizationPercent: number
    atLimit: boolean
  } | null
}

export function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}
