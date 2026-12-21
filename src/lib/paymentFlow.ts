export type PaymentActions = {
  canAdminApprove: boolean
  canRaisePv: boolean
  canManagerApprove: boolean
  canProcessPayment: boolean
  needsMyAction: boolean
  needsRequisitionAction?: boolean
  needsVoucherAction?: boolean
}

export type PaymentRecord = {
  id: number
  requestNumber: string
  pvNumber: string | null
  category: string
  title: string
  description: string | null
  items?: Array<{
    id?: number
    category?: string | null
    description: string
    quantity?: number
    unit?: string | null
    unitPrice?: number
    amount: number
  }>
  requestedAmount: number
  approvedAmount: number
  status: string
  businessDate?: string | null
  createdAt: string
  requesterUserId?: number
  requesterName: string | null
  beneficiaryUserId?: number
  beneficiaryName: string | null
  assignedAdminId?: number | null
  assignedAdminName: string | null
  adminDecidedByName: string | null
  adminDecidedAt: string | null
  adminNote: string | null
  accountantUserId?: number | null
  accountantName?: string | null
  pvRaisedByName: string | null
  pvRaisedAt: string | null
  pvNote: string | null
  assignedManagerId?: number | null
  assignedManagerName: string | null
  managerDecidedByName: string | null
  managerDecidedAt: string | null
  managerNote: string | null
  bankAccountId?: number | null
  bankAccountLabel: string | null
  paymentMethod: string | null
  paymentReference: string | null
  paidByName: string | null
  paidAt: string | null
  walletTxnId?: number | null
  rejectedByName: string | null
  rejectedAt?: string | null
  rejectionReason: string | null
  actions?: PaymentActions
}

export type PaymentSummary = {
  myActionCount: number
  requisitionActionCount?: number
  voucherActionCount?: number
  pendingAdmin: number
  pendingPv: number
  pendingManager: number
  readyToPay: number
  paidCount: number
  paidTotal: number
}

export type PaymentUserOpt = { id: number; name: string; username: string; roleCode: string }
export type PaymentBankOpt = {
  id: number
  bankName: string
  accountName: string
  accountNumber: string
  label: string
}
export type PaymentSetup = {
  adminApproverId: number | null
  accountantUserId: number | null
  managerApproverId: number | null
  defaultBankAccountId: number | null
  adminApproverName: string | null
  accountantUserName: string | null
  managerApproverName: string | null
  defaultBankAccountLabel: string | null
}
export type PaymentOptions = {
  categories: Array<{ code: string; label: string }>
  paymentMethods: string[]
  firstApprovers?: PaymentUserOpt[]
  admins: PaymentUserOpt[]
  accountants: PaymentUserOpt[]
  managers: PaymentUserOpt[]
  staff: PaymentUserOpt[]
  bankAccounts: PaymentBankOpt[]
  setup?: PaymentSetup
}

export const PAYMENT_STATUS_META: Record<string, { label: string; cls: string }> = {
  PENDING_ADMIN: {
    label: 'Pending manager',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PENDING_PV: {
    label: 'Awaiting PV',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  PENDING_MANAGER: {
    label: 'Pending admin approval',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  APPROVED_FOR_PAYMENT: {
    label: 'Ready to pay',
    cls: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  PAID: {
    label: 'Paid to wallet',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
}

export const LIVE_PAYMENT_QUERY = {
  staleTime: 0,
  gcTime: 0,
  refetchOnMount: 'always' as const,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
}

export function money(n: number | null | undefined) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

export function formatMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '')
  if (!cleaned) return ''
  const [intPart, ...decParts] = cleaned.split('.')
  const intFormatted = intPart ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''
  return decParts.length > 0 ? `${intFormatted}.${decParts.join('').slice(0, 2)}` : intFormatted
}

export function parseMoneyInput(val: string): number {
  const n = Number(String(val || '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

export function categoryLabel(code: string, categories?: Array<{ code: string; label: string }>) {
  return categories?.find((c) => c.code === code)?.label || code.replace(/_/g, ' ')
}

export function recordCategoryLabel(
  row: Pick<PaymentRecord, 'category' | 'items'>,
  categories?: Array<{ code: string; label: string }>,
) {
  const codes = [...new Set((row.items || []).map((item) => item.category).filter(Boolean))] as string[]
  if (codes.length > 1) return codes.map((code) => categoryLabel(code, categories)).join(', ')
  return categoryLabel(codes[0] || row.category, categories)
}

export function paymentAmount(row: Pick<PaymentRecord, 'approvedAmount' | 'requestedAmount'>) {
  return Number(row.approvedAmount || row.requestedAmount || 0)
}

export function isPaymentVoucher(row: Pick<PaymentRecord, 'pvNumber'>) {
  return Boolean(row.pvNumber)
}

export function isVoucherStage(row: Pick<PaymentRecord, 'pvNumber' | 'status'>) {
  return Boolean(row.pvNumber) || row.status === 'PENDING_PV'
}
