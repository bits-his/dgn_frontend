import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { SIDEBAR_MENU_ACCESS } from '@/lib/menuAccess'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  DEFAULT_FACTORY_FLAGS,
  FactoryFlagsSection,
  getPresetForFactoryType,
  type FactoryFlagsState,
} from './FactoryFlagsSection'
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
  const [factoryType, setFactoryType] = useState('FULL')
  const [parentId, setParentId] = useState('')
  const [scrapBuyMode, setScrapBuyMode] = useState('STANDARD')
  const [flags, setFlags] = useState<FactoryFlagsState>(DEFAULT_FACTORY_FLAGS)
  const updateFlags = (patch: Partial<FactoryFlagsState>) =>
    setFlags((prev) => ({ ...prev, ...patch }))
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
        factoryType,
        parentId: factoryType !== 'GROUP' && parentId ? Number(parentId) : null,
        scrapBuyMode,
        ...flags,
        maxDiscountPercent: flags.allowSalesDiscount ? Number(flags.maxDiscountPercent) || 0 : 0,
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
                  updateFlags(getPresetForFactoryType(v))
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
          <FactoryFlagsSection
            factoryType={factoryType}
            flags={flags}
            onChange={updateFlags}
            onApplyPreset={() => updateFlags(getPresetForFactoryType(factoryType))}
          />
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
