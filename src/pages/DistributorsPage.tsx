import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Users, CreditCard, Banknote, Wallet } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { NairaAmountInput } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import CustomTable1 from '@/components/CustomTable1'
import { hasPermission, getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { isOutletScoped, outletHomePath } from '@/lib/outlet'
import { type UnpaidInvoice } from '@/pages/DistributorPaymentForm'

export function CreditBar({ percent, atLimit }: { percent: number; atLimit: boolean }) {
  const width = Math.min(100, Math.max(0, percent))
  const tone =
    atLimit || percent >= 100
      ? 'bg-red-600'
      : percent >= 80
        ? 'bg-amber-500'
        : 'bg-teal-600'
  return (
    <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
    </div>
  )
}

export type DistributorCredit = {
  creditLimit: number
  outstanding: number
  available: number
  utilizationPercent: number
  atLimit: boolean
  unpaidCount?: number
  overdueCount?: number
  overdueAmount?: number
  oldestUnpaidDays?: number
  saleCount?: number
  revenue?: number
  collected?: number
  unpaid?: UnpaidInvoice[]
  advanceBalance?: number
}

export type DistributorRow = {
  id: number
  code: string
  name: string
  phone: string | null
  address: string | null
  contactPerson: string | null
  region: string | null
  paymentTermsDays: number
  creditLimit: number
  isMaterialCustomer?: boolean
  materialCreditLimit?: number
  materialCredit?: DistributorCredit | null
  advanceBalance?: number
  notes: string | null
  distributorKind: 'INTERNAL' | 'EXTERNAL' | 'BUSINESS' | 'SHOP' | 'FACTORY'
  siblingOrganizationId?: number | null
  minOrderQty?: number | null
  isActive: boolean
  outletStock?: {
    remainingQty: number
    generated: number
    creditOutstanding: number
    saleCount?: number
  }
  credit: DistributorCredit
}

type FormState = {
  name: string
  contactPerson: string
  phone: string
  region: string
  address: string
  distributorKind: 'INTERNAL' | 'EXTERNAL' | 'BUSINESS' | 'SHOP'
  minOrderQty: string
  creditLimit: string
  paymentTermsDays: string
  notes: string
  isMaterialCustomer: boolean
  materialCreditLimit: string
}

const emptyForm: FormState = {
  name: '',
  contactPerson: '',
  phone: '',
  region: '',
  address: '',
  distributorKind: 'BUSINESS',
  minOrderQty: '0',
  creditLimit: '0',
  paymentTermsDays: '14',
  notes: '',
  isMaterialCustomer: false,
  materialCreditLimit: '0',
}

export function kindLabel(kind?: string | null) {
  const k = String(kind || 'EXTERNAL').toUpperCase()
  if (k === 'INTERNAL') return 'Distributor'
  if (k === 'BUSINESS') return 'Business'
  if (k === 'SHOP') return 'Market shop'
  if (k === 'FACTORY') return 'Factory'
  return 'Customer'
}

export function money(n: number) {
  const num = Number(n || 0)
  const isNeg = num < -0.001
  const abs = Math.abs(num)
  const hasDecimals = abs % 1 !== 0
  const formatted = abs.toLocaleString(undefined, {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })
  return isNeg ? `-₦${formatted}` : `₦${formatted}`
}

export function unpaidSummary(c: DistributorCredit) {
  const count = c.unpaidCount ?? c.unpaid?.length ?? 0
  const unpaidAmt =
    c.unpaid?.reduce((s, u) => s + Number(u.balanceDue || 0), 0) ?? c.outstanding
  if (count > 0 && unpaidAmt > 0.001) {
    return `${count} unpaid · ${money(unpaidAmt)}`
  }
  if (c.outstanding > 0.001) return `Owes · ${money(c.outstanding)}`
  if ((c.advanceBalance || 0) > 0.001) return 'Invoices covered by advance'
  return 'No unpaid invoices'
}

export function DistributorsPage() {
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const canEdit = hasPermission(user, 'sales.create') || hasPermission(user, 'masters.manage')
  const canSell = hasPermission(user, 'sales.create')
  const crushedSalesOn = Boolean(user?.organization?.allowCrushedMaterialSale)
  const rawSalesOn = Boolean(user?.organization?.allowRawMaterialSale)
  const isRecycleOnlyOrg = ['RECYCLING', 'WASH_ONLY'].includes(
    String(user?.organization?.factoryType || '').toUpperCase(),
  )
  const qc = useQueryClient()
  const [form, setForm] = useState<FormState>(emptyForm)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [filter, setFilter] = useState<'all' | 'internal' | 'external' | 'shop' | 'factory' | 'owing' | 'limit' | 'material'>(
    'all',
  )
  const [addOpen, setAddOpen] = useState(false)

  const distributors = useQuery({
    queryKey: ['distributors', orgId],
    queryFn: async () => {
      const { data } = await api.get('/distributors', { params: { includeInactive: '1' } })
      return data.data as DistributorRow[]
    },
  })

  const filtered = useMemo(() => {
    const rows = distributors.data || []
    const q = query.trim().toLowerCase()
    const result = rows.filter((row) => {
      if (!showInactive && row.isActive === false) return false
      if (filter === 'internal' && String(row.distributorKind || '').toUpperCase() !== 'INTERNAL') {
        return false
      }
      if (filter === 'shop' && String(row.distributorKind || '').toUpperCase() !== 'SHOP') {
        return false
      }
      if (filter === 'factory' && String(row.distributorKind || '').toUpperCase() !== 'FACTORY') {
        return false
      }
      if (
        filter === 'external' &&
        String(row.distributorKind || '').toUpperCase() !== 'EXTERNAL'
      ) {
        return false
      }
      if (filter === 'owing') {
        const due =
          crushedSalesOn && row.isMaterialCustomer
            ? Number(row.materialCredit?.outstanding || 0)
            : Number(row.credit.outstanding || 0)
        if (!(due > 0.001)) return false
      }
      if (filter === 'limit') {
        const atLimit =
          crushedSalesOn && row.isMaterialCustomer
            ? Boolean(row.materialCredit?.atLimit)
            : Boolean(row.credit.atLimit)
        if (!atLimit) return false
      }
      if (filter === 'material' && !row.isMaterialCustomer) return false
      if (!q) return true
      return (
        row.name.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        String(row.phone || '').toLowerCase().includes(q) ||
        String(row.region || '').toLowerCase().includes(q) ||
        String(row.contactPerson || '').toLowerCase().includes(q)
      )
    })

    return result.sort((a, b) => {
      const aShop = String(a.distributorKind || '').toUpperCase() === 'SHOP' ? 0 : 1
      const bShop = String(b.distributorKind || '').toUpperCase() === 'SHOP' ? 0 : 1
      if (aShop !== bShop) return aShop - bShop
      return a.name.localeCompare(b.name)
    })
  }, [distributors.data, query, showInactive, filter, crushedSalesOn])

  const totals = useMemo(() => {
    const rows = filtered
    const active = rows.filter((r) => r.isActive !== false)
    const shops = active.filter((r) => String(r.distributorKind || '').toUpperCase() === 'SHOP')
    const isMaterial = (r: DistributorRow) => crushedSalesOn && Boolean(r.isMaterialCustomer)
    return {
      count: rows.length,
      active: active.length,
      shops: shops.length,
      outstanding: active.reduce((sum, r) => {
        if (String(r.distributorKind || '').toUpperCase() === 'SHOP') {
          return sum + Number(r.outletStock?.creditOutstanding || 0)
        }
        if (isMaterial(r)) return sum + Number(r.materialCredit?.outstanding || 0)
        return sum + Number(r.credit.outstanding || 0)
      }, 0),
      revenue: active.reduce((sum, r) => {
        if (String(r.distributorKind || '').toUpperCase() === 'SHOP') {
          return sum + Number(r.outletStock?.generated || 0)
        }
        if (isMaterial(r)) return sum + Number(r.materialCredit?.revenue || 0)
        return sum + Number(r.credit.revenue || 0)
      }, 0),
      collected: active.reduce((sum, r) => {
        if (isMaterial(r)) return sum + Number(r.materialCredit?.collected || 0)
        return sum + Number(r.credit.collected || 0)
      }, 0),
      advance: active.reduce(
        (sum, r) => sum + Number(r.credit.advanceBalance ?? r.advanceBalance ?? 0),
        0,
      ),
      saleCount: active.reduce((sum, r) => {
        if (String(r.distributorKind || '').toUpperCase() === 'SHOP') {
          return sum + Number(r.outletStock?.saleCount || 0)
        }
        if (isMaterial(r)) return sum + Number(r.materialCredit?.saleCount || 0)
        return sum + Number(r.credit.saleCount || 0)
      }, 0),
    }
  }, [filtered, crushedSalesOn])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim() || null,
        phone: form.phone.trim() || null,
        region: form.region.trim() || null,
        address: form.address.trim() || null,
        distributorKind: form.distributorKind,
        minOrderQty: form.distributorKind === 'SHOP' ? 0 : Number(form.minOrderQty),
        creditLimit: form.distributorKind === 'SHOP' || form.isMaterialCustomer ? 0 : Number(form.creditLimit),
        paymentTermsDays: form.distributorKind === 'SHOP' ? 0 : Number(form.paymentTermsDays || 14),
        notes: form.notes.trim() || null,
        isMaterialCustomer: crushedSalesOn ? form.isMaterialCustomer : false,
        materialCreditLimit: crushedSalesOn && form.isMaterialCustomer ? Number(form.materialCreditLimit || 0) : 0,
      }
      if (!payload.name) throw new Error('Name is required')
      if (form.distributorKind !== 'SHOP') {
        if (!(payload.minOrderQty >= 0) || form.minOrderQty.trim() === '') {
          throw new Error(
            form.isMaterialCustomer
              ? 'Set the minimum kg they can take on a crushed sale.'
              : 'Set the minimum quantity they can take on a sale.',
          )
        }
        if (form.isMaterialCustomer) {
          if (!(payload.materialCreditLimit >= 0) || form.materialCreditLimit.trim() === '') {
            throw new Error('Set a material credit limit. Use 0 if they must always pay in full.')
          }
          if (!(payload.minOrderQty >= 0) || form.minOrderQty.trim() === '') {
            throw new Error('Set the minimum kg they can take on a crushed sale.')
          }
        } else if (!(payload.creditLimit >= 0) || form.creditLimit.trim() === '') {
          throw new Error('Set a credit limit. Use 0 if they must always pay in full.')
        }
      }
      const { data } = await api.post('/distributors', payload)
      return data.data as DistributorRow
    },
    onSuccess: async () => {
      setMessage('Customer added successfully')
      setError('')
      setForm(emptyForm)
      setAddOpen(false)
      await qc.invalidateQueries({ queryKey: ['distributors'] })
      await qc.invalidateQueries({ queryKey: ['customers'] })
      await qc.invalidateQueries({ queryKey: ['masters', 'customers'] })
    },
    onError: (err: unknown) => {
      const axiosErr = err as {
        response?: { data?: { err?: string; errors?: Record<string, string> } }
        message?: string
      }
      const fieldErrors = axiosErr.response?.data?.errors
      setMessage('')
      setError(
        (fieldErrors && Object.values(fieldErrors).join(' · ')) ||
          axiosErr.response?.data?.err ||
          axiosErr.message ||
          'Could not save distributor',
      )
    },
  })

  useEffect(() => {
    if (!message && !error) return
    const t = window.setTimeout(() => {
      setMessage('')
      setError('')
    }, 4000)
    return () => window.clearTimeout(t)
  }, [message, error])

  const columns = useMemo<ColumnDef<DistributorRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Account',
        cell: ({ row }) => {
          const r = row.original
          return (
            <div>
              <Link
                to={`/distributors/${r.code}`}
                className="inline-flex items-center gap-1.5 font-semibold text-zinc-900 hover:text-zinc-600 hover:underline"
              >
                <span>{r.name}</span>
              </Link>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-mono text-[11px] text-zinc-400">{r.code}</span>
                {r.region ? (
                  <span className="text-[11px] text-zinc-500">· {r.region}</span>
                ) : null}
                {r.phone ? (
                  <span className="text-[11px] text-zinc-500">· {r.phone}</span>
                ) : null}
                {r.isActive === false ? (
                  <span className="rounded bg-zinc-100 px-1.5 text-[10px] font-semibold text-zinc-600">
                    Inactive
                  </span>
                ) : null}
                {crushedSalesOn && r.isMaterialCustomer ? (
                  <span className="rounded bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-800">
                    Material
                  </span>
                ) : null}
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: 'distributorKind',
        header: 'Type',
        cell: ({ row }) => (
          <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700">
            {kindLabel(row.original.distributorKind)}
          </span>
        ),
      },
      {
        id: 'owes',
        header: 'Owes',
        cell: ({ row }) => {
          const isShop = String(row.original.distributorKind || '').toUpperCase() === 'SHOP'
          const amt = isShop
            ? Number(row.original.outletStock?.creditOutstanding || 0)
            : crushedSalesOn && row.original.isMaterialCustomer
              ? Number(row.original.materialCredit?.outstanding || 0)
              : Number(row.original.credit.outstanding || 0)
          return (
            <span
              className={`text-xs font-semibold tabular-nums ${
                amt > 0.001 ? 'text-amber-700' : 'text-zinc-400'
              }`}
            >
              {amt > 0.001 ? money(amt) : '—'}
            </span>
          )
        },
      },
      {
        id: 'advance',
        header: 'Advance',
        cell: ({ row }) => {
          const adv = Number(
            row.original.credit?.advanceBalance ?? row.original.advanceBalance ?? 0,
          )
          return (
            <span
              className={`text-xs font-semibold tabular-nums ${
                adv > 0.001 ? 'text-sky-700' : 'text-zinc-400'
              }`}
            >
              {adv > 0.001 ? money(adv) : '—'}
            </span>
          )
        },
      },
      {
        id: 'sales',
        header: 'Sales',
        cell: ({ row }) => {
          const isShop = String(row.original.distributorKind || '').toUpperCase() === 'SHOP'
          const revenue = isShop
            ? Number(row.original.outletStock?.generated || 0)
            : Number(row.original.credit.revenue || 0)
          const count = isShop
            ? Number(row.original.outletStock?.saleCount || 0)
            : Number(row.original.credit.saleCount || 0)
          if (!(revenue > 0.001) && count === 0) {
            return <span className="text-xs text-zinc-400">—</span>
          }
          return (
            <span className="text-xs tabular-nums text-zinc-800">
              <span className="font-semibold">{money(revenue)}</span>
              <span className="block text-[10px] text-zinc-400">{count} orders</span>
            </span>
          )
        },
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const c = row.original.credit
          const isShop = String(row.original.distributorKind || '').toUpperCase() === 'SHOP'
          if (isShop) {
            const shopCredit = Number(row.original.outletStock?.creditOutstanding || 0)
            if (shopCredit > 0.001) {
              return (
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  Shop credit
                </span>
              )
            }
            return <span className="text-xs text-zinc-500">Active</span>
          }
          if (crushedSalesOn && row.original.isMaterialCustomer) {
            const mc = row.original.materialCredit
            if (!mc || mc.creditLimit <= 0) {
              return (
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700">
                  Cash only
                </span>
              )
            }
            return (
              <div className="min-w-[88px]">
                <CreditBar percent={mc.utilizationPercent} atLimit={mc.atLimit} />
                <span className="mt-0.5 block text-[10px] text-zinc-500">
                  Material {money(mc.available)} left
                </span>
              </div>
            )
          }
          if (c.creditLimit <= 0 && row.original.isActive !== false) {
            return (
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700">
                Cash only
              </span>
            )
          }
          if (c.atLimit && c.creditLimit > 0) {
            return (
              <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                Limit full
              </span>
            )
          }
          if ((c.overdueCount || 0) > 0) {
            return (
              <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                {c.overdueCount} overdue
              </span>
            )
          }
          if (c.outstanding > 0.001) {
            return <span className="text-xs text-amber-700">{unpaidSummary(c)}</span>
          }
          if ((c.advanceBalance || 0) > 0.001) {
            return <span className="text-xs font-medium text-sky-700">In credit</span>
          }
          return <span className="text-xs text-zinc-500">Clear</span>
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            {canSell && row.original.isActive !== false && (
              <Button
                asChild
                size="sm"
                className="h-8 px-2.5 text-xs font-semibold whitespace-nowrap"
              >
                <Link
                  to={
                    isRecycleOnlyOrg
                      ? `/pellet-sales/new?${crushedSalesOn && !rawSalesOn ? 'tab=crushed&' : ''}customer=${row.original.id}`
                      : crushedSalesOn && row.original.isMaterialCustomer
                        ? `/pellet-sales/new?tab=crushed&customer=${row.original.id}`
                        : `/sales/new?distributor=${encodeURIComponent(row.original.code)}`
                  }
                >
                  {String(row.original.distributorKind || '').toUpperCase() === 'SHOP'
                    ? 'Issue'
                    : 'Sell'}
                </Link>
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs font-semibold"
            >
              <Link to={`/distributors/${row.original.code}`}>View</Link>
            </Button>
          </div>
        ),
      },
    ],
    [canSell, crushedSalesOn, rawSalesOn, isRecycleOnlyOrg]
  )

  if (isOutletScoped(user)) {
    return <Navigate to={outletHomePath(user)} replace />
  }

  return (
    <PageLayout
      title="Customers"
      description="Businesses, distributors, direct customers, credit limits, and payments."
      actions={
        canEdit ? (
          <Button
            size="sm"
            className="h-8 px-3 text-xs font-semibold gap-1.5"
            onClick={() => setAddOpen(true)}
          >
            <Plus className="size-3.5" />
            Add customer
          </Button>
        ) : null
      }
    >
      <div className="space-y-4">
        {/* Compact sales KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2">
          <div className="rounded-lg border border-zinc-200/90 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                Accounts
              </span>
              <Users className="size-3 text-zinc-400" />
            </div>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-zinc-900 dark:text-white">
              {totals.active}
              <span className="ml-1 text-[10px] font-medium text-zinc-400">
                · {totals.shops} shop{totals.shops === 1 ? '' : 's'}
              </span>
            </p>
          </div>

          <div className="rounded-lg border border-zinc-200/90 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                Sales
              </span>
              <Banknote className="size-3 text-teal-600" />
            </div>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-zinc-900 dark:text-white">
              {money(totals.revenue)}
            </p>
            <p className="text-[10px] text-zinc-400">{totals.saleCount} orders</p>
          </div>

          <div className="rounded-lg border border-zinc-200/90 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                Outstanding
              </span>
              <CreditCard
                className={`size-3 ${totals.outstanding > 0.001 ? 'text-amber-600' : 'text-zinc-400'}`}
              />
            </div>
            <p
              className={`mt-0.5 text-sm font-bold tabular-nums ${
                totals.outstanding > 0.001
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-zinc-900 dark:text-white'
              }`}
            >
              {money(totals.outstanding)}
            </p>
            <p className="text-[10px] text-zinc-400">They still owe</p>
          </div>

          <div className="rounded-lg border border-zinc-200/90 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                Advance held
              </span>
              <Wallet className="size-3 text-sky-600" />
            </div>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-sky-700 dark:text-sky-400">
              {money(totals.advance)}
            </p>
            <p className="text-[10px] text-zinc-400">
              Collected {money(totals.collected)}
            </p>
          </div>
        </div>

        {(message || error) && (
          <div
            className={`p-3 rounded-lg text-xs font-medium ${
              error
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            {error || message}
          </div>
        )}

        {/* Filter controls row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            {/* View filter as Select instead of tab buttons */}
            <div className="w-full sm:w-56">
              <Select
                value={filter}
                onValueChange={(val) =>
                  setFilter(val as 'all' | 'internal' | 'external' | 'shop' | 'factory' | 'owing' | 'limit' | 'material')
                }
              >
                <SelectTrigger className="w-full h-8 text-xs font-semibold">
                  <SelectValue placeholder="Filter customers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All distributors ({distributors.data?.length ?? 0})</SelectItem>
                  <SelectItem value="internal">Internal network</SelectItem>
                  {(user?.organization?.parentId ||
                    (distributors.data || []).some((d) => String(d.distributorKind || '').toUpperCase() === 'FACTORY')) && (
                    <SelectItem value="factory">Sister factories</SelectItem>
                  )}
                  {user?.organization?.enableMarketShops !== false && (
                    <SelectItem value="shop">Market shops</SelectItem>
                  )}
                  <SelectItem value="external">External dealers</SelectItem>
                  {crushedSalesOn ? (
                    <SelectItem value="material">Material customers</SelectItem>
                  ) : null}
                  <SelectItem value="owing">Owing factory</SelectItem>
                  <SelectItem value="limit">At credit limit</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
              <Input
                className="pl-8 h-8 text-xs w-full"
                placeholder="Search name, code, region…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-600 self-end sm:self-center">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              <span>Show inactive</span>
            </label>
          </div>
        </div>

        <div className="md:hidden space-y-1.5">
          {distributors.isLoading ? (
            <p className="py-6 text-center text-xs text-zinc-500">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">No customers match this filter.</p>
          ) : (
            filtered.map((row) => {
              const isShop = String(row.distributorKind || '').toUpperCase() === 'SHOP'
              const due = isShop
                ? Number(row.outletStock?.creditOutstanding || 0)
                : crushedSalesOn && row.isMaterialCustomer
                  ? Number(row.materialCredit?.outstanding || 0)
                  : Number(row.credit.outstanding || 0)
              return (
                <div key={row.id} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/distributors/${row.code}`}
                        className="block truncate text-xs font-semibold text-zinc-900 hover:underline"
                      >
                        {row.name}
                      </Link>
                      <p className="text-[10px] text-zinc-500">
                        <span className="font-mono">{row.code}</span> · {kindLabel(row.distributorKind)}
                        {crushedSalesOn && row.isMaterialCustomer ? ' · Material' : ''}
                        {row.region ? ` · ${row.region}` : ''}
                      </p>
                    </div>
                    <p
                      className={`shrink-0 text-xs font-bold tabular-nums ${
                        due > 0.001 ? 'text-amber-700' : 'text-zinc-500'
                      }`}
                    >
                      {due > 0.001 ? money(due) : 'Clear'}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    {canSell && row.isActive !== false && (
                      <Button asChild size="sm" className="h-7 px-2.5 text-[11px] font-semibold">
                        <Link
                          to={
                            isRecycleOnlyOrg
                              ? `/pellet-sales/new?${crushedSalesOn && !rawSalesOn ? 'tab=crushed&' : ''}customer=${row.id}`
                              : crushedSalesOn && row.isMaterialCustomer
                                ? `/pellet-sales/new?tab=crushed&customer=${row.id}`
                                : `/sales/new?distributor=${encodeURIComponent(row.code)}`
                          }
                        >
                          {isShop ? 'Issue' : 'Sell'}
                        </Link>
                      </Button>
                    )}
                    <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-[11px] font-semibold">
                      <Link to={`/distributors/${row.code}`}>View</Link>
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <div className="hidden md:block">
          <CustomTable1
            columns={columns}
            data={filtered}
            loading={distributors.isLoading}
            card
          />
        </div>

        {/* Add Customer Modal Dialog */}
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Add customer</DialogTitle>
              <DialogDescription>
                {form.distributorKind === 'SHOP'
                  ? 'Register a market shop location for internal stock transfers.'
                  : form.isMaterialCustomer
                    ? 'Customer code is issued automatically. Set their material credit limit in naira.'
                    : 'Customer code is issued automatically. Choose a type first, then fill in their details.'}
              </DialogDescription>
            </DialogHeader>

            <form
              className="grid gap-3 sm:grid-cols-2 mt-1"
              onSubmit={(e) => {
                e.preventDefault()
                saveMutation.mutate()
              }}
            >
              {/* 1. Customer type first */}
              <div className={crushedSalesOn && form.distributorKind !== 'SHOP' ? 'space-y-1' : 'space-y-1 sm:col-span-2'}>
                <Label className="text-xs font-medium">Customer type</Label>
                <Select
                  value={form.distributorKind}
                  onValueChange={(val) =>
                    setForm((f) => ({
                      ...f,
                      distributorKind: val as FormState['distributorKind'],
                    }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BUSINESS">Business</SelectItem>
                    <SelectItem value="INTERNAL">Distributor</SelectItem>
                    <SelectItem value="EXTERNAL">Customer</SelectItem>
                    {user?.organization?.enableMarketShops !== false && !form.isMaterialCustomer && (
                      <SelectItem value="SHOP">Market shop</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {crushedSalesOn && form.distributorKind !== 'SHOP' ? (
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.isMaterialCustomer}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          isMaterialCustomer: e.target.checked,
                          distributorKind:
                            e.target.checked && f.distributorKind === 'SHOP'
                              ? 'BUSINESS'
                              : f.distributorKind,
                        }))
                      }
                    />
                    Material customer (crushed / recycled)
                  </label>
                </div>
              ) : null}

              {/* 2. Name & Contact (2 per line) */}
              <div className="space-y-1">
                <Label className="text-xs">
                  {form.distributorKind === 'BUSINESS'
                    ? 'Business name'
                    : form.distributorKind === 'INTERNAL'
                      ? 'Distributor name'
                      : form.distributorKind === 'SHOP'
                        ? 'Shop name'
                        : 'Customer name'}
                </Label>
                <Input
                  className="h-9 text-xs"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                  placeholder={
                    form.distributorKind === 'BUSINESS'
                      ? 'e.g. Northern Plastics Ltd'
                      : form.distributorKind === 'SHOP'
                        ? 'e.g. Kano Main Shop'
                        : 'e.g. Alhaji Bello'
                  }
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Contact person</Label>
                <Input
                  className="h-9 text-xs"
                  value={form.contactPerson}
                  onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))}
                  placeholder="e.g. Musa Ibrahim"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Phone</Label>
                <Input
                  className="h-9 text-xs"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="0803 000 0000"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Region / area</Label>
                <Input
                  className="h-9 text-xs"
                  value={form.region}
                  onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                  placeholder="e.g. Kano, Kaduna"
                />
              </div>

              {/* 3. Credit & Order Terms (2 per line, hidden for shops) */}
              {form.distributorKind !== 'SHOP' && (
                <>
                  {form.isMaterialCustomer ? (
                    <div className="space-y-1">
                      <Label className="text-xs">Material credit limit (₦)</Label>
                      <NairaAmountInput
                        value={form.materialCreditLimit}
                        onChange={(value) => setForm((f) => ({ ...f, materialCreditLimit: value }))}
                        required
                        placeholder="0"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Label className="text-xs">Credit limit (₦)</Label>
                      <NairaAmountInput
                        value={form.creditLimit}
                        onChange={(value) => setForm((f) => ({ ...f, creditLimit: value }))}
                        required
                        placeholder="0"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-xs">Payment terms (days)</Label>
                    <Input
                      className="h-9 text-xs"
                      type="number"
                      min={0}
                      max={365}
                      value={form.paymentTermsDays}
                      onChange={(e) => setForm((f) => ({ ...f, paymentTermsDays: e.target.value }))}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">
                      {form.isMaterialCustomer ? 'Min. order (kg)' : 'Min. order qty'}
                    </Label>
                    <Input
                      className="h-9 text-xs"
                      type="number"
                      min={0}
                      inputMode="decimal"
                      value={form.minOrderQty}
                      onChange={(e) => setForm((f) => ({ ...f, minOrderQty: e.target.value }))}
                      required
                      placeholder="0"
                    />
                  </div>
                </>
              )}

              <div className={form.distributorKind !== 'SHOP' ? 'space-y-1' : 'space-y-1 sm:col-span-2'}>
                <Label className="text-xs">Address</Label>
                <Input
                  className="h-9 text-xs"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Store or warehouse address"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Notes (optional)</Label>
                <Input
                  className="h-9 text-xs"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional note about this customer"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 sm:col-span-2">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 sm:col-span-2 pt-3 border-t border-zinc-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 px-4 text-xs"
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 px-5 text-xs font-semibold"
                  disabled={saveMutation.isPending || !form.name.trim()}
                >
                  {saveMutation.isPending ? 'Saving…' : 'Add customer'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </PageLayout>
  )
}
