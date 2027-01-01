export type PlanRow = {
  id: number
  code: string
  name: string
  description?: string | null
  price: number
  currency: string
  interval: string
  menuAccess: string[]
  isActive: boolean
}

export type FactoryBilling = {
  status: string
  label: string
  paid: boolean
  amount: number
  interval: string
  currentPeriodStart?: string | null
  currentPeriodEnd?: string | null
  paidThrough?: string | null
}

export type FactoryRow = {
  id: number
  name: string
  slug: string
  isActive: boolean
  parentId?: number | null
  parent?: { id: number; name: string; slug: string } | null
  childCount?: number
  factoryType?: 'FULL' | 'GROUP' | 'RECYCLING' | 'WASH_ONLY' | 'PRODUCTION' | string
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
  allowSalesDiscount?: boolean
  maxDiscountPercent?: number
  allowRawMaterialSale?: boolean
  allowPelletSaleToProduction?: boolean
  mergeRecycleStoreByColor?: boolean
  allowCrushedMaterialSale?: boolean
  allowDeleteScrapAnyStage?: boolean
  enableMultiPricing?: boolean
  masterbatchInGrams?: boolean
  enableWorkTargets?: boolean
  approvalMode?: 'ADMIN_OR_MANAGER' | 'MANAGER_THEN_ADMIN' | 'ADMIN_ONLY' | string
  currency?: string | null
  timezone?: string | null
  legalName?: string | null
  address?: string | null
  city?: string | null
  country?: string | null
  phone?: string | null
  email?: string | null
  menuAccess?: string[]
  plan?: PlanRow | null
  billing?: FactoryBilling
  admin?: { name: string; email: string; isActive: boolean } | null
  counts?: { users: number }
  createdAt?: string
  logoUrl?: string | null
  invoiceId?: number
  invoiceNumber?: string
}

export function placeLine(factory: Pick<FactoryRow, 'city' | 'country' | 'slug'>) {
  return [factory.city, factory.country].filter(Boolean).join(', ') || factory.slug
}

export function periodLine(factory: FactoryRow) {
  if (factory.billing?.paidThrough) return `Paid through ${factory.billing.paidThrough}`
  if (factory.billing?.status === 'COMPLIMENTARY' && factory.billing.currentPeriodEnd) {
    return `Through ${factory.billing.currentPeriodEnd}`
  }
  if (factory.billing?.currentPeriodEnd && factory.billing.paid) return `Through ${factory.billing.currentPeriodEnd}`
  return 'Not paid'
}

export type Overview = {
  factoryCount: number
  activeFactoryCount: number
  unpaidCount: number
  factories: FactoryRow[]
}

export type InvoiceItem = {
  description: string
  quantity: number
  unitAmount: number
  lineTotal: number
}

export type BillingProfile = {
  companyName: string
  tagline?: string
  email?: string
  phone?: string
  address?: string
  bankName?: string
  accountName?: string
  accountNumber?: string
  paymentNote?: string
}

export type InvoiceRow = {
  id: number
  organizationId: number
  invoiceNumber: string
  status: string
  issuedAt: string
  dueAt: string | null
  paidAt: string | null
  currency: string
  items: InvoiceItem[]
  amount: number
  notes: string | null
  coversSubscription: boolean
  planId?: number | null
  billingMonths?: number | null
  periodStart: string | null
  periodEnd: string | null
  method: string | null
  reference: string | null
  paymentDetails?: BillingProfile
  factory: {
    id: number
    name: string
    legalName: string | null
    address: string | null
    city: string | null
    country: string | null
    phone: string | null
    email: string | null
  } | null
}

export type PaymentRow = {
  id: number
  organizationId: number
  factoryName: string
  factorySlug?: string | null
  factoryLogoUrl?: string | null
  amount: number
  currency: string
  status: string
  paidAt: string | null
  periodStart: string | null
  periodEnd: string | null
  method: string | null
  reference: string | null
}

export type PaymentReceipt = PaymentRow & {
  notes?: string | null
  invoiceId?: number | null
  invoiceNumber?: string | null
  factory?: {
    id: number
    name: string
    legalName: string | null
    address: string | null
    city: string | null
    country: string | null
    phone: string | null
    email: string | null
  } | null
}

export type AdminRow = {
  id: number
  name: string
  email: string
  isActive: boolean
  createdAt?: string
}

export function money(amount: number, currency = 'NGN') {
  return `${currency} ${Number(amount || 0).toLocaleString()}`
}
