import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { ToggleCard } from '@/components/ui/toggle-card'
import { SIDEBAR_MENU_ACCESS } from '@/lib/menuAccess'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MenuGrantPicker } from './MenuGrantPicker'
import type { FactoryRow } from './types'

const ALL_MENU_KEYS = SIDEBAR_MENU_ACCESS.map((item) => item.key)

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
  const [menuAccess, setMenuAccess] = useState<string[]>(ALL_MENU_KEYS)
  const [allowSalesDiscount, setAllowSalesDiscount] = useState(false)
  const [maxDiscountPercent, setMaxDiscountPercent] = useState('0')
  const [allowRawMaterialSale, setAllowRawMaterialSale] = useState(false)
  const [allowPelletSaleToProduction, setAllowPelletSaleToProduction] = useState(false)
  const [allowCrushedMaterialSale, setAllowCrushedMaterialSale] = useState(false)
  const [enableWorkTargets, setEnableWorkTargets] = useState(false)
  const [approvalMode, setApprovalMode] = useState('ADMIN_OR_MANAGER')
  const [factoryType, setFactoryType] = useState('FULL')
  const [parentId, setParentId] = useState('')
  const [enableWallet, setEnableWallet] = useState(true)
  const [enablePaymentVouchers, setEnablePaymentVouchers] = useState(true)
  const [scrapBuyMode, setScrapBuyMode] = useState('STANDARD')
  const [requireScrapGpsPhoto, setRequireScrapGpsPhoto] = useState(true)
  const [enableBulkProcessing, setEnableBulkProcessing] = useState(false)
  const [enableOpenCrushing, setEnableOpenCrushing] = useState(false)
  const [enableSieving, setEnableSieving] = useState(false)
  const [enableSecondGrade, setEnableSecondGrade] = useState(true)
  const [skipRecycleTransfer, setSkipRecycleTransfer] = useState(false)
  const [enableMarketShops, setEnableMarketShops] = useState(true)
  const [enableTeams, setEnableTeams] = useState(false)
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

  const createFactory = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/platform/organizations', {
        ...form,
        currency: 'NGN',
        logo: logo || undefined,
        allowSalesDiscount,
        maxDiscountPercent: allowSalesDiscount ? Number(maxDiscountPercent) || 0 : 0,
        allowRawMaterialSale,
        allowPelletSaleToProduction,
        allowCrushedMaterialSale,
        enableWorkTargets,
        approvalMode,
        factoryType,
        parentId: factoryType !== 'GROUP' && parentId ? Number(parentId) : null,
        enableWallet,
        enablePaymentVouchers,
        scrapBuyMode,
        requireScrapGpsPhoto,
        enableBulkProcessing,
        enableOpenCrushing,
        enableSieving,
        enableSecondGrade,
        skipRecycleTransfer,
        enableMarketShops,
        enableTeams,
        menuAccess,
      })
      return data.data as FactoryRow
    },
    onSuccess: async (factory) => {
      await qc.invalidateQueries({ queryKey: ['platform-overview'] })
      await qc.invalidateQueries({ queryKey: ['platform-factories'] })
      await qc.invalidateQueries({ queryKey: ['platform-invoices'] })
      navigate(factory.invoiceId ? `/platform/billing/invoices/${factory.invoiceId}` : `/platform/factories/${factory.id}`)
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
            form.adminPassword.length < 8 ||
            !/[A-Za-z]/.test(form.adminPassword) ||
            !/[0-9]/.test(form.adminPassword)
          ) {
            errs.adminPassword = 'Use at least 8 characters with a letter and a number.'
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
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="text-sm font-semibold">Factory details</h2>
            <p className="text-xs text-zinc-500">Basic identity and contact details for this factory account.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex size-16 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 transition hover:border-slate-400">
              {logo ? (
                <img src={logo} alt="Factory logo" className="size-full object-contain" />
              ) : (
                <span className="px-1 text-center text-[11px] font-medium text-zinc-500">Logo</span>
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
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="text-sm font-semibold">First admin</h2>
            <p className="text-xs text-zinc-500">The admin is emailed the app link and temporary password, and must change it after signing in.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="First name" value={form.adminFirstname} error={fieldErrors.adminFirstname} onChange={(value) => set('adminFirstname', value)} />
            <Field label="Last name" value={form.adminLastname} onChange={(value) => set('adminLastname', value)} required={false} />
            <Field label="Login email" type="email" value={form.adminEmail} error={fieldErrors.adminEmail} onChange={(value) => set('adminEmail', value)} />
            <Field label="Temporary password" type="password" value={form.adminPassword} error={fieldErrors.adminPassword} onChange={(value) => set('adminPassword', value)} />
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
          <div className="grid gap-2.5 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            <ToggleCard
              checked={enableWallet}
              onChange={setEnableWallet}
              title="Processing wallet"
              description="Track operator float and pay stages from wallet"
            />
            <ToggleCard
              checked={enablePaymentVouchers}
              onChange={setEnablePaymentVouchers}
              title="Payment vouchers (PV)"
              description="Voucher request and approval workflow"
            />
            <ToggleCard
              checked={requireScrapGpsPhoto}
              onChange={setRequireScrapGpsPhoto}
              title="Scrap GPS & photo"
              description="Require live location and photo on buying"
            />
            <ToggleCard
              checked={enableBulkProcessing}
              onChange={setEnableBulkProcessing}
              title="Bulk crushing / washing"
              description="Merge multiple scrap lots before processing"
            />
            <ToggleCard
              checked={enableOpenCrushing}
              onChange={setEnableOpenCrushing}
              title="Open crushing"
              description="Keep a crush open, add more scrap lots, wash and recycle the same bat, then close the bat"
            />
            <ToggleCard
              checked={enableSieving}
              onChange={setEnableSieving}
              title="Sieving stage"
              description="Allow Wash or Sieve selection per lot"
            />
            <ToggleCard
              checked={enableSecondGrade}
              onChange={setEnableSecondGrade}
              title="Second grade"
              description="Track and separate second-grade material"
            />
            <ToggleCard
              checked={skipRecycleTransfer}
              onChange={setSkipRecycleTransfer}
              title="Direct Washing → Recycling"
              description="Skip manual transfer to Recycle store"
            />
            <ToggleCard
              checked={enableMarketShops}
              onChange={setEnableMarketShops}
              title="Market shops"
              description="Track internal shops, stock transfers, and shop sellers"
            />
            <ToggleCard
              checked={enableTeams}
              onChange={setEnableTeams}
              title="Teams & multi-operator"
              description="Allow selecting a team or 2+ operators per run"
            />
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="text-sm font-semibold">Factory rules & approval flow</h2>
            <p className="text-xs text-zinc-500">
              Set defaults for discounts, raw material sales, shift targets, and approvals. You can change these anytime later.
            </p>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:col-span-2">
              <div className="space-y-2">
                <ToggleCard
                  checked={allowSalesDiscount}
                  onChange={setAllowSalesDiscount}
                  title="Allow sales discounts"
                  description="Let sales staff apply discounts at checkout"
                />
                {allowSalesDiscount ? (
                  <div className="space-y-1 pl-1">
                    <Label className="text-xs font-medium">Max discount % (0 = no cap)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      className="h-8 max-w-[180px] text-xs"
                      value={maxDiscountPercent}
                      onChange={(e) => setMaxDiscountPercent(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>
              <ToggleCard
                checked={allowRawMaterialSale}
                onChange={setAllowRawMaterialSale}
                title="Raw material sales"
                description="Allow selling pellets or flakes directly"
              />
              <ToggleCard
                checked={allowCrushedMaterialSale}
                onChange={setAllowCrushedMaterialSale}
                title="Sell crushed material"
                description="Allow selling already crushed lots to material customers"
              />
              <ToggleCard
                checked={allowPelletSaleToProduction}
                onChange={setAllowPelletSaleToProduction}
                title="Sell pellets to production"
                description="Sell pellets to this factory's own Material Store from Pellet sales at a chosen price"
              />
              <ToggleCard
                checked={enableWorkTargets}
                onChange={setEnableWorkTargets}
                title="Shift targets & bonuses"
                description="Enable daily output targets for staff"
              />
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
          <MenuGrantPicker value={menuAccess} onChange={setMenuAccess} />
        </section>

        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={createFactory.isPending}>
            {createFactory.isPending ? 'Creating…' : 'Create factory'}
          </Button>
          <p className="text-xs text-zinc-500">
            You can set up onboarding and subscription invoices after creating the factory.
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
