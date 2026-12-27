/** Single source of truth for sidebar pages, staff access checkboxes, and role defaults. */

export type MenuAccessItem = {
  key: string
  label: string
  group: string
}

export type MenuPage = MenuAccessItem & {
  to: string
  permission: string
  end?: boolean
  nav: 'processing' | 'processingMore' | 'production' | 'operations' | 'finance' | 'intelligence'
}

export const MENU_PAGES: MenuPage[] = [
  // Recycling flow
  { group: 'Recycling flow', key: 'receiving', label: 'Scrap buying', to: '/receiving', permission: 'receiving.create', nav: 'processing' },
  { group: 'Recycling flow', key: 'crushing', label: 'Crushing', to: '/process/crushing', permission: 'batch.create', nav: 'processing' },
  { group: 'Recycling flow', key: 'washing', label: 'Washing', to: '/process/washing', permission: 'batch.create', nav: 'processing' },
  { group: 'Recycling flow', key: 'second_grade', label: 'Second grade', to: '/process/second-grade', permission: 'batch.view', nav: 'processing' },
  { group: 'Recycling flow', key: 'recrushing', label: 'Re-crushing', to: '/process/recrushing', permission: 'batch.create', nav: 'processingMore' },
  { group: 'Recycling flow', key: 'recycling', label: 'Recycling', to: '/process/recycling', permission: 'batch.create', nav: 'processingMore' },
  { group: 'Recycling flow', key: 'recycle_store', label: 'Recycle store', to: '/recycle-store', permission: 'batch.view', nav: 'processingMore' },
  { group: 'Recycling flow', key: 'tolling', label: 'Recycling jobs', to: '/tolling', permission: 'batch.view', nav: 'processingMore' },
  // Production flow
  { group: 'Production flow', key: 'production_store', label: 'Material store', to: '/production/store', permission: 'batch.view', end: true, nav: 'production' },
  { group: 'Production flow', key: 'store_labels', label: 'Store labels', to: '/production/store/labels', permission: 'batch.view', nav: 'production' },
  { group: 'Production flow', key: 'store_purchase', label: 'Buy additives', to: '/production/store/purchase', permission: 'batch.create', nav: 'production' },
  { group: 'Production flow', key: 'production', label: 'Production', to: '/production', permission: 'batch.view', end: true, nav: 'production' },
  { group: 'Production flow', key: 'damaged', label: 'Damaged', to: '/production/damaged', permission: 'batch.view', nav: 'production' },
  // Operations (shared)
  { group: 'Operations', key: 'batches', label: 'Batches', to: '/batches', permission: 'batch.view', nav: 'operations' },
  { group: 'Operations', key: 'security', label: 'Security Post', to: '/security', permission: 'batch.view', nav: 'operations' },
  { group: 'Operations', key: 'distributors', label: 'Customers', to: '/distributors', permission: 'sales.view', nav: 'operations' },
  // Sales & stock
  { group: 'Sales & stock', key: 'inventory', label: 'Inventory', to: '/inventory', permission: 'inventory.view', nav: 'operations' },
  { group: 'Sales & stock', key: 'sales', label: 'Sales & dispatch', to: '/sales', permission: 'sales.view', end: true, nav: 'operations' },
  { group: 'Sales & stock', key: 'pricing', label: 'Product pricing', to: '/pricing', permission: 'sales.create', nav: 'operations' },
  // Finance
  { group: 'Finance', key: 'processing_money', label: 'Wallet', to: '/wallet', permission: 'float.spend', nav: 'finance' },
  { group: 'Finance', key: 'payment_vouchers', label: 'Payment vouchers', to: '/payment-vouchers', permission: 'pv.request', nav: 'finance' },
  { group: 'Finance', key: 'bank_accounts', label: 'Bank accounts', to: '/bank-accounts', permission: 'float.give', nav: 'finance' },
  { group: 'Finance', key: 'expenses', label: 'Expenses', to: '/expenses', permission: 'expense.view', nav: 'finance' },
  // People & payroll
  { group: 'People & payroll', key: 'attendance', label: 'Attendance', to: '/attendance', permission: 'labour.view', nav: 'finance' },
  { group: 'People & payroll', key: 'payroll', label: 'Payroll', to: '/payroll', permission: 'labour.view', nav: 'finance' },
  { group: 'People & payroll', key: 'staff', label: 'Staff', to: '/staff', permission: 'labour.view', nav: 'finance' },
  { group: 'People & payroll', key: 'operators', label: 'Operators', to: '/operators', permission: 'labour.view', nav: 'finance' },
  // Intelligence
  { group: 'Intelligence', key: 'dashboard', label: 'Command centre', to: '/dashboard', permission: 'dashboard.executive', nav: 'intelligence' },
  { group: 'Intelligence', key: 'machines', label: 'Machines & maintenance', to: '/machines', permission: 'batch.view', nav: 'intelligence' },
  { group: 'Intelligence', key: 'costs', label: 'Intelligence', to: '/intelligence', permission: 'costs.view', end: true, nav: 'intelligence' },
  { group: 'Intelligence', key: 'analytics', label: 'Factory analytics', to: '/analytics', permission: 'dashboard.executive', nav: 'intelligence' },
  { group: 'Intelligence', key: 'reports', label: 'Pipeline report', to: '/reports', permission: 'dashboard.executive', nav: 'intelligence' },
  { group: 'Intelligence', key: 'alerts', label: 'Alerts', to: '/alerts', permission: 'alert.view', nav: 'intelligence' },
  // System
  { group: 'System', key: 'announcements', label: 'Announcements', to: '/announcements', permission: 'batch.view', nav: 'operations' },
  { group: 'System', key: 'masters', label: 'Masters', to: '/masters', permission: 'masters.manage', nav: 'operations' },
]

export const SIDEBAR_MENU_ACCESS: MenuAccessItem[] = MENU_PAGES.map(({ key, label, group }) => ({
  key,
  label,
  group,
}))

export const DEPARTMENT_OPTIONS = [
  'Scrap Buying',
  'Crushing',
  'Washing',
  'Re-crushing',
  'Recycling',
  'Production',
  'Material Store',
  'Production Store',
  'Quality Control',
  'Inventory & Store',
  'Sales',
  'Security',
  'Cleaning',
  'Engineering',
  'Maintenance',
  'Finance & Accounts',
  'Administration',
] as const

export const ROLE_OPTIONS = [
  { code: 'WORKER', label: 'Worker' },
  { code: 'OPERATOR', label: 'Operator' },
  { code: 'STAFF', label: 'Staff' },
  { code: 'PROD_SUPERVISOR', label: 'Supervisor' },
  { code: 'QC_OFFICER', label: 'QC Officer' },
  { code: 'INVENTORY_OFFICER', label: 'Inventory Officer' },
  { code: 'SALES_OFFICER', label: 'Sales Officer' },
  { code: 'OUTLET_SELLER', label: 'Shop / distributor seller' },
  { code: 'STOREKEEPER', label: 'Storekeeper' },
  { code: 'SECURITY', label: 'Security' },
  { code: 'CLEANER', label: 'Cleaner' },
  { code: 'ENGINEER', label: 'Engineer' },
  { code: 'FINANCE_OFFICER', label: 'Finance Officer' },
  { code: 'FACTORY_MANAGER', label: 'Manager' },
  { code: 'ADMIN', label: 'Administrator' },
] as const

const ALL_KEYS = SIDEBAR_MENU_ACCESS.map((i) => i.key)

export const FACTORY_TYPE_DEFAULT_MENU_ACCESS: Record<string, string[]> = {
  FULL: ALL_KEYS,
  GROUP: ALL_KEYS,
  RECYCLING: [
    'receiving', 'crushing', 'washing', 'second_grade', 'recycle_store', 'recrushing', 'recycling', 'tolling',
    'batches', 'security', 'distributors', 'processing_money', 'payment_vouchers', 'bank_accounts', 'expenses',
    'attendance', 'payroll', 'staff', 'operators', 'dashboard', 'machines', 'costs', 'alerts',
    'announcements', 'masters',
  ],
  WASH_ONLY: [
    'receiving', 'crushing', 'washing', 'recycle_store', 'batches',
    'expenses', 'attendance', 'payroll', 'staff', 'operators',
    'machines', 'alerts', 'announcements', 'masters',
  ],
  PRODUCTION: [
    'production_store', 'store_labels', 'store_purchase', 'production', 'damaged',
    'batches', 'security', 'inventory', 'sales', 'pricing', 'distributors',
    'processing_money', 'payment_vouchers', 'bank_accounts', 'expenses',
    'attendance', 'payroll', 'staff', 'operators', 'dashboard', 'machines', 'costs', 'alerts',
    'announcements', 'masters',
  ],
}

export const ROLE_DEFAULT_MENU_ACCESS: Record<string, string[]> = {
  WORKER: [
    'crushing',
    'washing',
    'second_grade',
    /* 'drying', */
    'recycle_store',
    'recrushing',
    'recycling',
    'processing_money',
    'expenses',
  ],
  OPERATOR: [
    'receiving',
    'crushing',
    'washing',
    'second_grade',
    // 'drying',
    'recycle_store',
    'recrushing',
    'recycling',
    'production',
    'production_store',
    'store_labels',
    'store_purchase',
    'damaged',
    'processing_money',
    'expenses',
  ],
  STAFF: [
    'receiving',
    'crushing',
    'washing',
    'second_grade',
    // 'drying',
    'recycle_store',
    'recrushing',
    'recycling',
    'production',
    'production_store',
    'store_labels',
    'store_purchase',
    'damaged',
    'inventory',
    'batches',
    'processing_money',
    'expenses',
  ],
  PROD_SUPERVISOR: [
    'receiving',
    'crushing',
    'washing',
    'second_grade',
    // 'drying',
    'recycle_store',
    'recrushing',
    'recycling',
    'production',
    'production_store',
    'store_labels',
    'store_purchase',
    'damaged',
    // 'qc',
    'inventory',
    'batches',
    'machines',
    'attendance',
    'alerts',
    'processing_money',
    'expenses',
  ],
  QC_OFFICER: [
    // 'qc',
    'batches',
    'production',
    'recycle_store',
    'production_store',
    'store_labels',
    'inventory',
    'alerts',
  ],
  INVENTORY_OFFICER: [
    'inventory',
    'receiving',
    'batches',
    'production',
    'recycle_store',
    'production_store',
    'store_labels',
    'store_purchase',
    'alerts',
  ],
  STOREKEEPER: [
    'inventory',
    'receiving',
    'production',
    'recycle_store',
    'production_store',
    'store_labels',
    'store_purchase',
    'damaged',
    'batches',
    'processing_money',
    'expenses',
    'security',
  ],
  SALES_OFFICER: [
    'sales',
    'pricing',
    'distributors',
    'inventory',
    'recycle_store',
    'production_store',
    'store_labels',
    'sales_margins',
    'alerts',
  ],
  OUTLET_SELLER: ['distributors'],
  SECURITY: ['security', 'batches', 'alerts'],
  CLEANER: ['announcements'],
  ENGINEER: ['machines', 'batches', 'alerts', 'processing_money', 'expenses'],
  FINANCE_OFFICER: [
    'expenses',
    'payment_vouchers',
    'processing_money',
    'bank_accounts',
    'attendance',
    'payroll',
    'staff',
    'operators',
    'costs',
    'overhead',
    'sales',
    'pricing',
    'distributors',
    'sales_margins',
    'alerts',
  ],
  FACTORY_MANAGER: ALL_KEYS,
  ADMIN: ALL_KEYS,
}

/** Older grants still unlock the matching new page. */
export const MENU_KEY_ALIASES: Record<string, string[]> = {
  second_grade: ['washing'],
  damaged: ['production'],
  store_labels: ['production_store'],
  store_purchase: ['production_store'],
  recycle_store: ['production_store', 'washing'],
  operators: ['staff'],
  attendance: ['staff'],
  recrushing: ['crushing'],
  distributors: ['sales'],
  processing_money: [],
  payment_vouchers: ['processing_money', 'expenses', 'receiving'],
}

export function userHasMenuKey(keys: string[] | undefined, menuKey: string | undefined) {
  if (!menuKey) return false
  if (!keys?.length) return false
  if (keys.includes(menuKey)) return true
  return (MENU_KEY_ALIASES[menuKey] || []).some((alias) => keys.includes(alias))
}
