import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Plus, Eye, CreditCard, ArrowRightLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import CustomTable1 from '@/components/CustomTable1'
import { hasPermission, getEffectiveOrgId } from '@/lib/auth'
import { formatBusinessDate } from '@/lib/dates'
import { useAuthStore } from '@/stores/auth-store'
import { useTranslation } from '@/i18n/LanguageContext'
import { cn } from '@/lib/utils'

type SaleRow = {
  id: number
  saleNumber: string
  customerId: number
  customerName: string | null
  customerCode: string | null
  customerType: string | null
  saleType: string
  saleKind?: string | null
  status: string
  businessDate: string | null
  totalAmount: number
  amountPaid: number
  balanceDue: number
  paymentStatus: string
  soldBy: string | null
  qty?: number | null
  pricePerKg?: number | null
}

type ReceivableRow = {
  saleNumber: string
  customerName: string | null
  customerCode: string | null
  customerType: string | null
  saleType: string
  paymentStatus: string
  totalAmount: number
  amountPaid: number
  balanceDue: number
  businessDate: string | null
}

type MainTab = 'sales' | 'transfers'
type SalesFilter = 'all' | 'unpaid' | 'paid'
type MaterialKindFilter = 'all' | 'pellet' | 'crushed'

function isCrushedSaleRow(sale: { saleKind?: string | null; saleNumber?: string | null }) {
  return (
    String(sale.saleKind || '').toUpperCase() === 'MATERIAL' ||
    String(sale.saleNumber || '').startsWith('SL-CRUSH-')
  )
}

function isPelletSaleRow(sale: { saleNumber?: string | null }) {
  return String(sale.saleNumber || '').startsWith('SL-RAW-')
}

function isMaterialSaleRow(sale: { saleKind?: string | null; saleNumber?: string | null }) {
  return isCrushedSaleRow(sale) || isPelletSaleRow(sale)
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function saleTypeKey(saleType?: string | null) {
  return String(saleType || '').toUpperCase()
}

function isShopTransfer(saleType?: string | null) {
  const t = saleTypeKey(saleType)
  return t === 'SHOP_TRANSFER' || t === 'TRANSFER'
}

function isCommercialSale(saleType?: string | null) {
  const t = saleTypeKey(saleType)
  return t !== 'SHOP_TRANSFER' && t !== 'TRANSFER' && t !== 'OPENING_BALANCE'
}

function saleTypeLabel(saleType?: string | null) {
  const t = saleTypeKey(saleType)
  if (t === 'OPENING_BALANCE') return 'Opening'
  if (t === 'PRODUCTION_TRANSFER') return 'To Production'
  if (t === 'CASH') return 'Cash'
  if (t === 'CREDIT') return 'Credit'
  return (saleType || 'Sale').toLowerCase()
}

function paymentTone(status: string) {
  const s = String(status || '').toUpperCase()
  if (s === 'PAID' || s === 'SETTLED') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
  }
  if (s === 'PARTIAL') return 'bg-amber-50 text-amber-800 border-amber-200/80'
  return 'bg-red-50 text-red-700 border-red-200/80'
}

export function SalesPage() {
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const canSell = hasPermission(user, 'sales.create')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const isPelletSales =
    location.pathname.startsWith('/pellet-sales') ||
    location.pathname.startsWith('/crushed-sales') ||
    user?.organization?.factoryType === 'RECYCLING'
  const salesBasePath = isPelletSales ? '/pellet-sales' : '/sales'
  const allowRawMaterialSale =
    Boolean(user?.organization?.allowRawMaterialSale) ||
    Boolean(user?.organization?.allowPelletSaleToProduction)
  const allowCrushedMaterialSale = Boolean(user?.organization?.allowCrushedMaterialSale)
  const [mainTab, setMainTab] = useState<MainTab>('sales')
  const [salesFilter, setSalesFilter] = useState<SalesFilter>('all')
  const [materialKind, setMaterialKind] = useState<MaterialKindFilter>('all')

  useEffect(() => {
    const d = searchParams.get('distributor') || searchParams.get('customer')
    if (d) {
      navigate(`${salesBasePath}/new?${searchParams.toString()}`, { replace: true })
    }
  }, [searchParams, navigate, salesBasePath])

  const orgId = getEffectiveOrgId(user)
  const sales = useQuery({
    queryKey: ['sales', orgId],
    queryFn: async () => {
      const { data } = await api.get('/sales')
      return data.data as SaleRow[]
    },
  })

  const overview = useQuery({
    queryKey: ['sales-overview', orgId],
    queryFn: async () => {
      const { data } = await api.get('/sales/overview')
      return data.data as {
        totals: {
          revenue: number
          receivablesTotal: number
        }
        receivables: ReceivableRow[]
      }
    },
  })

  const totals = overview.data?.totals
  const receivables = useMemo(() => {
    const rows = overview.data?.receivables ?? []
    if (!isPelletSales) return rows.filter((s) => !isMaterialSaleRow(s))
    return rows.filter((s) => {
      if (!isMaterialSaleRow(s)) return false
      if (materialKind === 'crushed') return isCrushedSaleRow(s)
      if (materialKind === 'pellet') return isPelletSaleRow(s)
      return true
    })
  }, [overview.data?.receivables, isPelletSales, materialKind])

  const commercialSales = useMemo(
    () =>
      (sales.data || []).filter((s) => {
        if (!(isCommercialSale(s.saleType) || saleTypeKey(s.saleType) === 'OPENING_BALANCE')) return false
        if (!isPelletSales) return !isMaterialSaleRow(s)
        if (!isMaterialSaleRow(s)) return false
        if (materialKind === 'crushed') return isCrushedSaleRow(s)
        if (materialKind === 'pellet') return isPelletSaleRow(s)
        return true
      }),
    [sales.data, isPelletSales, materialKind],
  )

  const transfers = useMemo(
    () => (sales.data || []).filter((s) => isShopTransfer(s.saleType)),
    [sales.data],
  )

  const paidSales = useMemo(
    () =>
      commercialSales.filter(
        (s) => s.paymentStatus === 'PAID' || s.paymentStatus === 'SETTLED',
      ),
    [commercialSales],
  )

  const salesTableData = useMemo(() => {
    if (salesFilter === 'unpaid') return receivables as unknown as SaleRow[]
    if (salesFilter === 'paid') return paidSales
    return commercialSales
  }, [salesFilter, receivables, paidSales, commercialSales])

  const salesColumns = useMemo<ColumnDef<SaleRow>[]>(
    () => [
      {
        id: 'saleNumber',
        header: () => t('Sale'),
        cell: ({ row }) => {
          const sale = row.original
          return (
            <div className="min-w-[140px] py-0.5">
              <Link
                to={`${salesBasePath}/${sale.saleNumber}`}
                className="font-mono text-xs font-semibold text-zinc-900 hover:text-[var(--accent-strong)] hover:underline"
              >
                {sale.saleNumber}
              </Link>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="inline-flex rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                  {t(saleTypeLabel(sale.saleType))}
                </span>
                {isPelletSales ? (
                  <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    {isCrushedSaleRow(sale) ? 'Crushed' : 'Pellet / raw'}
                  </span>
                ) : null}
                {sale.soldBy ? (
                  <span className="truncate text-[10px] text-zinc-400">{sale.soldBy}</span>
                ) : null}
              </div>
            </div>
          )
        },
      },
      {
        id: 'date',
        header: () => t('Date'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs tabular-nums text-zinc-600">
            {formatBusinessDate(row.original.businessDate)}
          </span>
        ),
      },
      {
        id: 'customer',
        header: () => t('Customer'),
        cell: ({ row }) => {
          const sale = row.original
          return sale.customerCode ? (
            <Link
              to={`/distributors/${sale.customerCode}`}
              className="text-xs font-semibold text-zinc-800 hover:text-[var(--accent-strong)] hover:underline"
            >
              {sale.customerName}
            </Link>
          ) : (
            <span className="text-xs font-medium text-zinc-800">{sale.customerName || '—'}</span>
          )
        },
      },
      ...(isPelletSales
        ? ([
            {
              id: 'pricePerKg',
              header: () => <div className="text-right">Price / kg</div>,
              cell: ({ row }) => (
                <div className="text-right text-xs font-semibold tabular-nums text-zinc-800">
                  {row.original.pricePerKg != null
                    ? `${money(Number(row.original.pricePerKg))}/kg`
                    : '—'}
                </div>
              ),
            },
          ] as ColumnDef<SaleRow>[])
        : []),
      {
        id: 'totalAmount',
        header: () => <div className="text-right">{t('Amount')}</div>,
        cell: ({ row }) => (
          <div className="text-right leading-tight">
            <p className="text-xs font-semibold tabular-nums text-zinc-900">
              {money(row.original.totalAmount)}
            </p>
            {Number(row.original.balanceDue || 0) > 0.01 ? (
              <p className="text-[10px] font-medium tabular-nums text-red-600">
                {t('Due')} {money(row.original.balanceDue)}
              </p>
            ) : (
              <p className="text-[10px] text-zinc-400">{t('Paid')}</p>
            )}
          </div>
        ),
      },
      {
        id: 'paymentStatus',
        header: () => <div className="text-center">{t('Status')}</div>,
        cell: ({ row }) => {
          const sale = row.original
          return (
            <div className="flex justify-center">
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide',
                  paymentTone(sale.paymentStatus),
                )}
              >
                {sale.paymentStatus || 'UNPAID'}
              </span>
            </div>
          )
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-right">{t('Action')}</div>,
        cell: ({ row }) => {
          const due = Number(row.original.balanceDue || 0) > 0.01
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs font-medium border-zinc-200 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors"
              >
                <Link to={`${salesBasePath}/${row.original.saleNumber}`}>
                  <Eye className="size-3" />
                  <span className="ml-1">{t('View')}</span>
                </Link>
              </Button>
              {due && (
                <Button
                  asChild
                  size="sm"
                  className="h-7 px-2.5 text-xs font-semibold"
                >
                  <Link to={`${salesBasePath}/${row.original.saleNumber}`}>
                    <CreditCard className="size-3" />
                    <span className="ml-1">{t('Pay')}</span>
                  </Link>
                </Button>
              )}
            </div>
          )
        },
      },
    ],
    [salesBasePath, isPelletSales, t],
  )

  const receivablesColumns = useMemo<ColumnDef<ReceivableRow>[]>(
    () => [
      {
        id: 'saleNumber',
        header: 'Sale',
        cell: ({ row }) => (
          <Link
            to={`${salesBasePath}/${row.original.saleNumber}`}
            className="font-mono text-xs font-semibold text-[var(--accent-strong)] hover:underline"
          >
            {row.original.saleNumber}
          </Link>
        ),
      },
      {
        id: 'date',
        header: 'Date',
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-zinc-600">
            {formatBusinessDate(row.original.businessDate)}
          </span>
        ),
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: ({ row }) => {
          const r = row.original
          return r.customerCode ? (
            <Link
              to={`/distributors/${r.customerCode}`}
              className="text-xs font-medium text-[var(--accent-strong)] hover:underline"
            >
              {r.customerName}
            </Link>
          ) : (
            <span className="text-xs font-medium text-zinc-800">{r.customerName || '—'}</span>
          )
        },
      },
      {
        id: 'balanceDue',
        header: 'Still owed',
        cell: ({ row }) => (
          <span className="text-xs font-bold tabular-nums text-red-700">
            {money(row.original.balanceDue)}
          </span>
        ),
      },
      {
        id: 'paid',
        header: 'Paid / invoice',
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-zinc-600">
            {money(row.original.amountPaid)}
            <span className="text-zinc-400"> / {money(row.original.totalAmount)}</span>
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Action</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs font-medium border-zinc-200 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors"
            >
              <Link to={`${salesBasePath}/${row.original.saleNumber}`}>
                <Eye className="size-3" />
                <span className="ml-1">View</span>
              </Link>
            </Button>
            <Button asChild size="sm" className="h-7 px-2.5 text-xs font-semibold">
              <Link to={`${salesBasePath}/${row.original.saleNumber}`}>
                <CreditCard className="size-3" />
                <span className="ml-1">Pay</span>
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [salesBasePath],
  )

  const transferColumns = useMemo<ColumnDef<SaleRow>[]>(
    () => [
      {
        id: 'saleNumber',
        header: 'Transfer',
        cell: ({ row }) => (
          <div>
            <Link
              to={`/sales/${row.original.saleNumber}`}
              className="font-mono text-xs font-semibold text-[var(--accent-strong)] hover:underline"
            >
              {row.original.saleNumber}
            </Link>
            <p className="text-[11px] text-zinc-500">Factory → shop</p>
          </div>
        ),
      },
      {
        id: 'date',
        header: 'Date',
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-zinc-600">
            {formatBusinessDate(row.original.businessDate)}
          </span>
        ),
      },
      {
        id: 'shop',
        header: 'Shop',
        cell: ({ row }) => {
          const sale = row.original
          return sale.customerCode ? (
            <Link
              to={`/distributors/${sale.customerCode}`}
              className="text-xs font-medium text-[var(--accent-strong)] hover:underline"
            >
              {sale.customerName}
            </Link>
          ) : (
            <span className="text-xs font-medium text-zinc-800">{sale.customerName || '—'}</span>
          )
        },
      },
      {
        id: 'note',
        header: '',
        cell: () => (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700">
            <ArrowRightLeft className="size-3" />
            Stock issue · not a sale
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs font-semibold">
            <Link to={`${salesBasePath}/${row.original.saleNumber}`}>
              <Eye className="size-3.5" />
              <span className="ml-1">View</span>
            </Link>
          </Button>
        ),
      },
    ],
    [isPelletSales, salesBasePath],
  )

  const shopsEnabled = user?.organization?.enableMarketShops !== false

  return (
    <PageLayout
      title={t(
        isPelletSales
          ? allowRawMaterialSale
            ? 'Pellet / raw sales'
            : 'Crushed sales'
          : 'Sales & distribution',
      )}
      description={
        isPelletSales
          ? t(
              allowRawMaterialSale && allowCrushedMaterialSale
                ? 'Pellet, raw, and crushed material invoices, customer credit, and receipts.'
                : allowCrushedMaterialSale
                  ? 'Crushed material invoices, material customer credit, and receipts.'
                  : 'Pellet & raw material invoices, customer credit, and receipts.',
            )
          : shopsEnabled
            ? 'Invoices and shop stock issues'
            : 'Invoices and sales'
      }
      actions={
        canSell ? (
          <Button asChild size="sm" className="h-8 gap-1.5 px-3 text-xs font-semibold">
            <Link to={isPelletSales ? '/pellet-sales/new' : '/sales/new'}>
              <Plus className="size-3.5" />
              {t(isPelletSales ? 'New material sale' : 'New sale')}
            </Link>
          </Button>
        ) : null
      }
    >
      <div className="space-y-2.5">
        {totals ? (
          <div className="grid grid-cols-3 divide-x divide-zinc-200/80 overflow-hidden rounded-lg border border-zinc-200/90 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="px-2.5 py-2 sm:px-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                {t('Revenue')}
              </p>
              <p className="text-sm font-bold tabular-nums text-zinc-900 sm:text-base dark:text-white">
                {money(commercialSales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0))}
              </p>
              <p className="text-[10px] text-zinc-400">{commercialSales.length} {t('Sales').toLowerCase()}</p>
            </div>
            <div className="px-2.5 py-2 sm:px-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                {t('Unpaid')}
              </p>
              <p
                className={cn(
                  'text-sm font-bold tabular-nums sm:text-base',
                  receivables.reduce((sum, s) => sum + Number(s.balanceDue || 0), 0) > 0.001
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-zinc-900 dark:text-white',
                )}
              >
                {money(receivables.reduce((sum, s) => sum + Number(s.balanceDue || 0), 0))}
              </p>
              <p className="text-[10px] text-zinc-400">{receivables.length} invoices</p>
            </div>
            <div className="px-2.5 py-2 sm:px-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                {t('Paid')}
              </p>
              <p className="text-sm font-bold tabular-nums text-zinc-900 sm:text-base dark:text-white">
                {paidSales.length}
              </p>
              <p className="text-[10px] text-zinc-400">{t('Fully settled')}</p>
            </div>
          </div>
        ) : null}

        {/* Toolbar: show Sales / Shop transfers tab only when shops are enabled and not on pellet sales */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {shopsEnabled && !isPelletSales ? (
            <div className="flex items-end gap-4 border-b border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setMainTab('sales')}
                className={cn(
                  '-mb-px border-b-2 pb-1.5 text-xs font-semibold transition-colors',
                  mainTab === 'sales'
                    ? 'border-zinc-900 text-zinc-900 dark:border-white dark:text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-700',
                )}
              >
                Sales
                <span className="ml-1.5 text-[11px] font-medium tabular-nums text-zinc-400">
                  {commercialSales.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMainTab('transfers')}
                className={cn(
                  '-mb-px border-b-2 pb-1.5 text-xs font-semibold transition-colors',
                  mainTab === 'transfers'
                    ? 'border-zinc-900 text-zinc-900 dark:border-white dark:text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-700',
                )}
              >
                Shop transfers
                <span className="ml-1.5 text-[11px] font-medium tabular-nums text-zinc-400">
                  {transfers.length}
                </span>
              </button>
            </div>
          ) : (
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Invoices <span className="ml-1 font-normal tabular-nums text-zinc-400">{commercialSales.length}</span>
            </p>
          )}

          {mainTab === 'sales' || !shopsEnabled || isPelletSales ? (
            <div className="flex flex-wrap items-center gap-2">
            {isPelletSales && allowRawMaterialSale && allowCrushedMaterialSale ? (
              <Select value={materialKind} onValueChange={(v) => setMaterialKind(v as MaterialKindFilter)}>
                <SelectTrigger className="h-8 w-[150px] bg-white text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All material</SelectItem>
                  <SelectItem value="pellet" className="text-xs">Pellet / raw</SelectItem>
                  <SelectItem value="crushed" className="text-xs">Crushed</SelectItem>
                </SelectContent>
              </Select>
            ) : null}
            <Select value={salesFilter} onValueChange={(v) => setSalesFilter(v as SalesFilter)}>
              <SelectTrigger className="h-8 w-[150px] bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  All ({commercialSales.length})
                </SelectItem>
                <SelectItem value="unpaid" className="text-xs">
                  Unpaid ({receivables.length})
                </SelectItem>
                <SelectItem value="paid" className="text-xs">
                  Paid ({paidSales.length})
                </SelectItem>
              </SelectContent>
            </Select>
            </div>
          ) : null}
        </div>

        {mainTab === 'sales' || !shopsEnabled || isPelletSales ? (
          <>

            <div className="md:hidden space-y-1.5">
              {(salesFilter === 'unpaid' ? overview.isLoading : sales.isLoading) ? (
                <p className="py-6 text-center text-xs text-zinc-500">Loading…</p>
              ) : (salesFilter === 'unpaid' ? receivables : salesTableData).length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">No sales found.</p>
              ) : (
                (salesFilter === 'unpaid' ? (receivables as unknown as SaleRow[]) : salesTableData).map((s) => (
                  <Link
                    key={s.saleNumber}
                    to={`${salesBasePath}/${s.saleNumber}`}
                    className="block rounded-lg border border-zinc-200 bg-white px-2.5 py-2 active:bg-zinc-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--accent-strong)]">
                        {s.saleNumber}
                      </span>
                      <span className={cn('rounded border px-1.5 py-0.5 text-[10px] font-semibold', paymentTone(s.paymentStatus))}>
                        {s.paymentStatus}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-zinc-800">{s.customerName || 'Walk-in'}</span>
                      <span className="shrink-0 font-bold tabular-nums text-zinc-900">{money(s.totalAmount)}</span>
                    </div>
                    {isPelletSales && s.pricePerKg != null ? (
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-zinc-600">
                        <span className="tabular-nums">
                          {Number(s.qty || 0).toLocaleString()} kg
                        </span>
                        <span className="font-semibold tabular-nums text-zinc-800">
                          {money(Number(s.pricePerKg))}/kg
                        </span>
                      </div>
                    ) : null}
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                      <span>{formatBusinessDate(s.businessDate)} · {saleTypeLabel(s.saleType)}</span>
                      {Number(s.balanceDue || 0) > 0.001 ? (
                        <span className="font-semibold text-amber-700 tabular-nums">Due {money(s.balanceDue)}</span>
                      ) : null}
                    </div>
                  </Link>
                ))
              )}
            </div>

            <div className="hidden md:block">
              {salesFilter === 'unpaid' ? (
                <CustomTable1
                  data={receivables}
                  columns={receivablesColumns}
                  loading={overview.isLoading}
                  card
                />
              ) : (
                <CustomTable1
                  data={salesTableData}
                  columns={salesColumns}
                  loading={sales.isLoading}
                  card
                />
              )}
            </div>
          </>
        ) : (
          <>
            <div className="md:hidden space-y-1.5">
              {sales.isLoading ? (
                <p className="py-6 text-center text-xs text-zinc-500">Loading…</p>
              ) : transfers.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">No shop transfers.</p>
              ) : (
                transfers.map((t) => (
                  <Link
                    key={t.saleNumber}
                    to={`/sales/${t.saleNumber}`}
                    className="block rounded-lg border border-zinc-200 bg-white px-2.5 py-2 active:bg-zinc-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--accent-strong)]">
                        {t.saleNumber}
                      </span>
                      <span className="text-[10px] text-zinc-500 tabular-nums">{formatBusinessDate(t.businessDate)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-zinc-800">{t.customerName || 'Shop'}</span>
                      <span className="shrink-0 font-bold tabular-nums text-zinc-900">{money(t.totalAmount)}</span>
                    </div>
                  </Link>
                ))
              )}
            </div>
            <div className="hidden md:block">
              <CustomTable1
                data={transfers}
                columns={transferColumns}
                loading={sales.isLoading}
                card
              />
            </div>
          </>
        )}
      </div>
    </PageLayout>
  )
}
