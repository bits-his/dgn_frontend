import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MenuGrantPicker } from './MenuGrantPicker'
import { money, type FactoryRow, type PlanRow } from './types'

const MONTH_OPTIONS = [
  ['1', '1 month'],
  ['2', '2 months'],
  ['3', '3 months'],
  ['6', '6 months'],
  ['12', '12 months'],
] as const

const emptyForm = {
  name: '',
  slug: '',
  legalName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  country: 'Nigeria',
  currency: 'NGN',
  timezone: 'Africa/Lagos',
  adminFirstname: '',
  adminLastname: '',
  adminEmail: '',
  adminPassword: '',
  planId: '',
  billingAmount: '',
  billingMonths: '1',
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

export function PlatformCreateFactoryPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [form, setForm] = useState(emptyForm)
  const [slugTouched, setSlugTouched] = useState(false)
  const [logo, setLogo] = useState('')
  const [menuAccess, setMenuAccess] = useState<string[]>([])
  const [allowSalesDiscount, setAllowSalesDiscount] = useState(false)
  const [maxDiscountPercent, setMaxDiscountPercent] = useState('0')
  const [allowRawMaterialSale, setAllowRawMaterialSale] = useState(false)
  const [enableWorkTargets, setEnableWorkTargets] = useState(false)
  const [approvalMode, setApprovalMode] = useState('ADMIN_OR_MANAGER')
  const [factoryType, setFactoryType] = useState('FULL')
  const [parentId, setParentId] = useState('')
  const [enableWallet, setEnableWallet] = useState(true)
  const [enablePaymentVouchers, setEnablePaymentVouchers] = useState(true)
  const [scrapBuyMode, setScrapBuyMode] = useState('STANDARD')
  const [requireScrapGpsPhoto, setRequireScrapGpsPhoto] = useState(true)
  const [enableBulkProcessing, setEnableBulkProcessing] = useState(false)
  const [enableSieving, setEnableSieving] = useState(false)
  const [enableSecondGrade, setEnableSecondGrade] = useState(true)
  const [skipRecycleTransfer, setSkipRecycleTransfer] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const allFactories = useQuery({
    queryKey: ['platform-factories'],
    queryFn: async () => {
      const { data } = await api.get('/platform/organizations')
      return data.data as FactoryRow[]
    },
  })
  const groupOptions = (allFactories.data || []).filter((f) => f.factoryType === 'GROUP')

  const plans = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => {
      const { data } = await api.get('/platform/plans')
      return data.data as PlanRow[]
    },
  })

  const selectedPlan = (plans.data || []).find((plan) => String(plan.id) === form.planId) || plans.data?.[0]
  const months = Number(form.billingMonths || 1)
  const monthlyAmount = Number(form.billingAmount || selectedPlan?.price || 0)
  const invoiceTotal = monthlyAmount * months

  useEffect(() => {
    if (!selectedPlan) return
    setForm((current) =>
      current.planId
        ? current
        : {
            ...current,
            planId: String(selectedPlan.id),
            billingAmount: String(selectedPlan.price),
          },
    )
    setMenuAccess((current) => (current.length ? current : selectedPlan.menuAccess))
  }, [selectedPlan])

  const createFactory = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/platform/organizations', {
        ...form,
        currency: 'NGN',
        logo: logo || undefined,
        planId: Number(form.planId || selectedPlan?.id),
        billingAmount: monthlyAmount,
        billingMonths: months,
        billingInterval: months >= 12 ? 'YEARLY' : 'MONTHLY',
        allowSalesDiscount,
        maxDiscountPercent: allowSalesDiscount ? Number(maxDiscountPercent) || 0 : 0,
        allowRawMaterialSale,
        enableWorkTargets,
        approvalMode,
        factoryType,
        parentId: factoryType !== 'GROUP' && parentId ? Number(parentId) : null,
        enableWallet,
        enablePaymentVouchers,
        scrapBuyMode,
        requireScrapGpsPhoto,
        enableBulkProcessing,
        enableSieving,
        enableSecondGrade,
        skipRecycleTransfer,
        menuAccess,
      })
      return data.data as FactoryRow
    },
    onSuccess: async (factory) => {
      await qc.invalidateQueries({ queryKey: ['platform-overview'] })
      await qc.invalidateQueries({ queryKey: ['platform-factories'] })
      await qc.invalidateQueries({ queryKey: ['platform-invoices'] })
      navigate(factory.invoiceId ? `/platform/billing/invoices/${factory.invoiceId}` : `/platform/billing/subscriptions/${factory.id}`)
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
        'Could not create factory.'
      const lower = msg.toLowerCase()
      const next: Record<string, string> = {}
      if (lower.includes('slug')) next.slug = msg
      else if (lower.includes('email')) next.adminEmail = msg
      else if (lower.includes('password')) next.adminPassword = msg
      else if (lower.includes('factory name') || lower.includes('name')) next.name = msg
      if (Object.keys(next).length) setFieldErrors((prev) => ({ ...prev, ...next }))
      setError(msg)
    },
  })

  const set = (key: keyof typeof emptyForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const copy = { ...prev }
      delete copy[key]
      return copy
    })
  }

  const choosePlan = (plan: PlanRow) => {
    setForm((current) => ({
      ...current,
      planId: String(plan.id),
      billingAmount: String(plan.price),
    }))
    setMenuAccess(plan.menuAccess)
  }

  return (
    <PageLayout back backTo="/platform/factories" backLabel="Factories" title="Create factory">
      <form
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          setError('')
          const errs: Record<string, string> = {}
          if (!form.name.trim()) errs.name = 'Factory name is required.'
          if (!form.slug.trim()) errs.slug = 'Slug is required.'
          if (!form.adminFirstname.trim()) errs.adminFirstname = 'Admin first name is required.'
          if (!form.adminEmail.trim() || !form.adminEmail.includes('@')) {
            errs.adminEmail = 'Enter a valid email address.'
          }
          if (
            form.adminPassword.length < 10 ||
            !/[A-Za-z]/.test(form.adminPassword) ||
            !/[0-9]/.test(form.adminPassword)
          ) {
            errs.adminPassword = 'Use at least 10 characters with a letter and a number.'
          }
          if (Object.keys(errs).length) {
            setFieldErrors(errs)
            setError('Please fix the highlighted fields below.')
            return
          }
          setFieldErrors({})
          createFactory.mutate()
        }}
      >
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Factory</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex size-16 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-white">
              {logo ? (
                <img src={logo} alt="Factory logo" className="size-full object-contain" />
              ) : (
                <span className="px-1 text-center text-[11px] text-zinc-500">Logo</span>
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  const reader = new FileReader()
                  reader.onload = () => setLogo(String(reader.result || ''))
                  reader.readAsDataURL(file)
                }}
              />
            </label>
            <p className="text-xs text-zinc-500">Upload the factory logo. It shows in that factory’s sidebar after login.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <Field
              label="Factory name"
              value={form.name}
              error={fieldErrors.name}
              onChange={(value) => {
                set('name', value)
                if (!slugTouched) set('slug', slugify(value))
              }}
            />
            <Field
              label="Slug"
              value={form.slug}
              error={fieldErrors.slug}
              onChange={(value) => {
                setSlugTouched(true)
                set('slug', slugify(value))
              }}
            />
            <Field label="Legal name" value={form.legalName} onChange={(value) => set('legalName', value)} required={false} />
            <Field label="Email" type="email" value={form.email} onChange={(value) => set('email', value)} required={false} />
            <Field label="Phone" value={form.phone} onChange={(value) => set('phone', value)} required={false} />
            <Field label="Address" value={form.address} onChange={(value) => set('address', value)} required={false} />
            <Field label="City" value={form.city} onChange={(value) => set('city', value)} required={false} />
            <Field label="Country" value={form.country} onChange={(value) => set('country', value)} required={false} />
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">First admin</h2>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="First name" value={form.adminFirstname} error={fieldErrors.adminFirstname} onChange={(value) => set('adminFirstname', value)} />
            <Field label="Last name" value={form.adminLastname} onChange={(value) => set('adminLastname', value)} required={false} />
            <Field label="Login email" type="email" value={form.adminEmail} error={fieldErrors.adminEmail} onChange={(value) => set('adminEmail', value)} />
            <Field label="Temporary password" type="password" value={form.adminPassword} error={fieldErrors.adminPassword} onChange={(value) => set('adminPassword', value)} />
            <p className="text-xs text-zinc-500">The admin is emailed the app link and this password, and must change it after signing in.</p>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Plan</h2>
          <div className="grid grid-cols-3 gap-1.5">
            {(plans.data || []).map((plan) => {
              const selected = String(plan.id) === form.planId
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => choosePlan(plan)}
                  className={`flex min-h-9 flex-col items-start justify-center gap-0 rounded-md border px-2 py-1.5 text-left sm:h-9 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-2.5 sm:py-0 ${selected ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-[var(--line)] bg-white text-zinc-800'}`}
                >
                  <span className="text-xs font-semibold">{plan.name}</span>
                  <span className="text-[11px] tabular-nums">{money(plan.price, plan.currency || 'NGN')}</span>
                </button>
              )
            })}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Monthly amount" value={form.billingAmount} onChange={(value) => set('billingAmount', value)} />
            <label className="space-y-1">
              <Label className="text-xs font-medium">Pay for</Label>
              <Select value={form.billingMonths} onValueChange={(value) => set('billingMonths', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_OPTIONS.map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <div className="space-y-1">
              <Label className="text-xs font-medium">Invoice total</Label>
              <p className="flex h-9 items-center text-sm font-semibold tabular-nums">{money(invoiceTotal, 'NGN')}</p>
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="text-sm font-semibold">Factory type & workflow modules</h2>
            <p className="text-xs text-zinc-500">
              Choose whether this is a standalone factory, a parent group, or a specialized sub-factory, and turn modules on or off.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Factory type</Label>
              <Select
                value={factoryType}
                onValueChange={(v) => {
                  setFactoryType(v)
                  if (v === 'GROUP') setParentId('')
                  if (v === 'WASH_ONLY') setEnableSieving(true)
                }}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FULL">Full single factory (scrap → finished goods)</SelectItem>
                  <SelectItem value="GROUP">Parent company (Group holding)</SelectItem>
                  <SelectItem value="RECYCLING">Recycling only (scrap → pellets)</SelectItem>
                  <SelectItem value="WASH_ONLY">Wash / Sieve branch (sends for tolling)</SelectItem>
                  <SelectItem value="PRODUCTION">Production only (pellets → finished goods)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {factoryType !== 'GROUP' ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Parent company (optional)</Label>
                <Select value={parentId || 'none'} onValueChange={(v) => setParentId(v === 'none' ? '' : v)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Standalone (no parent)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Standalone (no parent)</SelectItem>
                    {groupOptions.map((g) => (
                      <SelectItem key={g.id} value={String(g.id)}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {factoryType !== 'PRODUCTION' && factoryType !== 'GROUP' ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Scrap buying mode</Label>
                <Select value={scrapBuyMode} onValueChange={setScrapBuyMode}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="STANDARD">Standard (single price)</SelectItem>
                    <SelectItem value="MULTI_PRICE_EXCLUDE_WASTE">Multi-price (exclude waste from pay)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>
          <div className="grid gap-2 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enableWallet} onChange={(e) => setEnableWallet(e.target.checked)} className="size-4 rounded border-slate-300 accent-slate-900" />
              Enable processing wallet
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enablePaymentVouchers} onChange={(e) => setEnablePaymentVouchers(e.target.checked)} className="size-4 rounded border-slate-300 accent-slate-900" />
              Enable payment vouchers (PV)
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input type="checkbox" checked={requireScrapGpsPhoto} onChange={(e) => setRequireScrapGpsPhoto(e.target.checked)} className="size-4 rounded border-slate-300 accent-slate-900" />
              Require GPS & photo on scrap buying
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enableBulkProcessing} onChange={(e) => setEnableBulkProcessing(e.target.checked)} className="size-4 rounded border-slate-300 accent-slate-900" />
              Enable bulk crushing / washing
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enableSieving} onChange={(e) => setEnableSieving(e.target.checked)} className="size-4 rounded border-slate-300 accent-slate-900" />
              Enable sieving stage
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enableSecondGrade} onChange={(e) => setEnableSecondGrade(e.target.checked)} className="size-4 rounded border-slate-300 accent-slate-900" />
              Enable second grade
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input type="checkbox" checked={skipRecycleTransfer} onChange={(e) => setSkipRecycleTransfer(e.target.checked)} className="size-4 rounded border-slate-300 accent-slate-900" />
              Direct Washing → Recycling → Recycle store (skip manual transfer)
            </label>
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="text-sm font-semibold">Factory rules & approval flow</h2>
            <p className="text-xs text-zinc-500">
              Set defaults for discounts, raw material sales, shift targets, and approvals. You can change these anytime later.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSalesDiscount}
                  onChange={(e) => setAllowSalesDiscount(e.target.checked)}
                  className="size-4 rounded border-slate-300 accent-slate-900"
                />
                Allow sales staff to give discounts
              </label>
              {allowSalesDiscount ? (
                <div className="max-w-xs space-y-1 pl-6">
                  <Label className="text-xs font-medium">Max discount % (0 = no cap)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    className="h-8 text-xs"
                    value={maxDiscountPercent}
                    onChange={(e) => setMaxDiscountPercent(e.target.value)}
                  />
                </div>
              ) : null}
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowRawMaterialSale}
                  onChange={(e) => setAllowRawMaterialSale(e.target.checked)}
                  className="size-4 rounded border-slate-300 accent-slate-900"
                />
                Allow selling raw materials directly
              </label>
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableWorkTargets}
                  onChange={(e) => setEnableWorkTargets(e.target.checked)}
                  className="size-4 rounded border-slate-300 accent-slate-900"
                />
                Enable shift / daily targets & bonuses
              </label>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Approval flow</Label>
              <Select value={approvalMode} onValueChange={setApprovalMode}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADMIN_OR_MANAGER">Admin or Manager (single step)</SelectItem>
                  <SelectItem value="MANAGER_THEN_ADMIN">Manager first, then Admin (two step)</SelectItem>
                  <SelectItem value="ADMIN_ONLY">Admin only</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-zinc-500">
                Applies to payment vouchers, expenses, and payroll actions.
              </p>
            </div>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold">Sidebar access</h2>
          <MenuGrantPicker value={menuAccess} allowed={selectedPlan?.menuAccess} onChange={setMenuAccess} />
        </section>

        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={createFactory.isPending}>
            {createFactory.isPending ? 'Creating…' : 'Create factory'}
          </Button>
          <p className="text-xs text-zinc-500">
            This creates an unpaid invoice. Record the payment later to activate the subscription.
          </p>
        </div>
      </form>
    </PageLayout>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = true,
  error,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  required?: boolean
  error?: string
}) {
  return (
    <label className="space-y-1">
      <Label className={`text-xs font-medium ${error ? 'text-red-700' : ''}`}>{label}</Label>
      <Input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        aria-invalid={Boolean(error)}
        className={error ? 'border-red-500 bg-red-50/40 focus-visible:ring-red-500' : ''}
      />
      {error ? <p className="text-[11px] font-medium text-red-600">{error}</p> : null}
    </label>
  )
}
