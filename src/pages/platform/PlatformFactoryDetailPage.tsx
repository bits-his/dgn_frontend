import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MenuGrantPicker } from './MenuGrantPicker'
import { BillingPill, StatusPill } from './status'
import { mediaUrl } from '@/lib/maintenanceForm'
import { money, periodLine, type FactoryRow, type PlanRow } from './types'
import { factoryHostLabel } from '@/lib/tenantHost'

export function PlatformFactoryDetailPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const factoryQuery = useQuery({
    queryKey: ['platform-factory', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/organizations/${id}`)
      return data.data as FactoryRow
    },
  })
  const plans = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => {
      const { data } = await api.get('/platform/plans')
      return data.data as PlanRow[]
    },
  })
  const factory = factoryQuery.data
  const [form, setForm] = useState({
    name: '',
    legalName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    country: '',
  })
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
  const [showAddSub, setShowAddSub] = useState(false)
  const [subForm, setSubForm] = useState({
    name: '',
    factoryType: 'RECYCLING',
    scrapBuyMode: 'MULTI_PRICE_EXCLUDE_WASTE',
    enableWallet: false,
    enablePaymentVouchers: false,
    requireScrapGpsPhoto: false,
    enableBulkProcessing: true,
    enableSieving: true,
    enableSecondGrade: false,
    allowRawMaterialSale: true,
  })
  const [logo, setLogo] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const allFactories = useQuery({
    queryKey: ['platform-factories'],
    queryFn: async () => {
      const { data } = await api.get('/platform/organizations')
      return data.data as FactoryRow[]
    },
  })
  const groupOptions = (allFactories.data || []).filter((f) => f.factoryType === 'GROUP' && f.id !== Number(id))
  const childFactories = (allFactories.data || []).filter((f) => f.parentId === Number(id))

  const addSubFactory = useMutation({
    mutationFn: async () => {
      await api.post(`/platform/organizations/${id}/sub-factories`, subForm)
    },
    onSuccess: async () => {
      setShowAddSub(false)
      setSubForm({
        name: '',
        factoryType: 'RECYCLING',
        scrapBuyMode: 'MULTI_PRICE_EXCLUDE_WASTE',
        enableWallet: false,
        enablePaymentVouchers: false,
        requireScrapGpsPhoto: false,
        enableBulkProcessing: true,
        enableSieving: true,
        enableSecondGrade: false,
        allowRawMaterialSale: true,
      })
      setMessage('Sub-factory created.')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not create sub-factory.')
    },
  })

  useEffect(() => {
    if (!factory) return
    setForm({
      name: factory.name || '',
      legalName: factory.legalName || '',
      email: factory.email || '',
      phone: factory.phone || '',
      address: factory.address || '',
      city: factory.city || '',
      country: factory.country || '',
    })
    setMenuAccess(factory.menuAccess || [])
    setAllowSalesDiscount(Boolean(factory.allowSalesDiscount))
    setMaxDiscountPercent(String(factory.maxDiscountPercent ?? 0))
    setAllowRawMaterialSale(Boolean(factory.allowRawMaterialSale))
    setEnableWorkTargets(Boolean(factory.enableWorkTargets))
    setApprovalMode(factory.approvalMode || 'ADMIN_OR_MANAGER')
    setFactoryType(factory.factoryType || 'FULL')
    setParentId(factory.parentId ? String(factory.parentId) : '')
    setEnableWallet(factory.enableWallet !== false)
    setEnablePaymentVouchers(factory.enablePaymentVouchers !== false)
    setScrapBuyMode(factory.scrapBuyMode || 'STANDARD')
    setRequireScrapGpsPhoto(factory.requireScrapGpsPhoto !== false)
    setEnableBulkProcessing(Boolean(factory.enableBulkProcessing))
    setEnableSieving(Boolean(factory.enableSieving))
    setEnableSecondGrade(factory.enableSecondGrade !== false)
    setLogo('')
  }, [factory])

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['platform-factory', id] })
    await qc.invalidateQueries({ queryKey: ['platform-factories'] })
    await qc.invalidateQueries({ queryKey: ['platform-overview'] })
  }

  const save = useMutation({
    mutationFn: async () => {
      await api.patch(`/platform/organizations/${id}`, {
        ...form,
        menuAccess,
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
        logo: logo || undefined,
      })
    },
    onSuccess: async () => {
      setMessage('Factory saved.')
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not save factory.')
    },
  })

  const setStatus = useMutation({
    mutationFn: async (isActive: boolean) => {
      await api.patch(`/platform/organizations/${id}/status`, { isActive })
    },
    onSuccess: refresh,
  })

  const selectedPlan = (plans.data || []).find((plan) => plan.id === factory?.plan?.id)

  return (
    <PageLayout
      back
      backTo="/platform/factories"
      backLabel="Factories"
      title={factory?.name || 'Factory'}
      actions={
        factory ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to={`/platform/billing/subscriptions/${factory.id}`}>Subscription</Link>
            </Button>
            {factory.slug !== 'dgn' ? (
              <Button variant="outline" size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate(!factory.isActive)}>
                {factory.isActive ? 'Suspend' : 'Reactivate'}
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {factoryQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : factoryQuery.isError || !factory ? (
        <p className="py-6 text-sm text-red-600">Could not load this factory.</p>
      ) : (
        <div className="space-y-4">
          <div className={`rounded-lg border px-3 py-3 ${
            factory.billing?.label === 'Complimentary'
              ? 'border-sky-100 bg-sky-50/60'
              : factory.isActive
                ? 'border-teal-100 bg-teal-50/50'
                : 'border-rose-100 bg-rose-50/60'
          }`}>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill active={factory.isActive} />
            <BillingPill factory={factory} />
            <span className="text-sm font-semibold text-zinc-900">{factory.plan?.name || 'No plan'}</span>
          </div>
          <p className="mt-2 text-sm text-slate-700">
            {money(factory.billing?.amount || 0, factory.currency || 'NGN')}
            <span className="mx-2 text-slate-300">·</span>
            {periodLine(factory)}
            <span className="mx-2 text-slate-300">·</span>
            <span className="whitespace-nowrap">{factory.counts?.users ?? 0} {(factory.counts?.users ?? 0) === 1 ? 'user' : 'users'}</span>
            <span className="mx-2 text-slate-300">·</span>
            {factory.admin?.email || 'No admin'}
            <span className="mx-2 text-slate-300">·</span>
            {factoryHostLabel(factory.slug)}
          </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Factory details</h2>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex size-16 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-white">
                {logo || factory.logoUrl ? (
                  <img
                    src={logo || (factory.logoUrl?.startsWith('/uploads/') ? mediaUrl(factory.logoUrl) : factory.logoUrl || '')}
                    alt="Factory logo"
                    className="size-full object-contain"
                  />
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
              <p className="text-xs text-zinc-500">Change the factory logo. It shows in that factory’s sidebar after login.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Name" value={form.name} onChange={(name) => setForm((s) => ({ ...s, name }))} />
              <Field label="Legal name" value={form.legalName} onChange={(legalName) => setForm((s) => ({ ...s, legalName }))} />
              <Field label="Email" value={form.email} onChange={(email) => setForm((s) => ({ ...s, email }))} />
              <Field label="Phone" value={form.phone} onChange={(phone) => setForm((s) => ({ ...s, phone }))} />
              <Field label="Address" value={form.address} onChange={(address) => setForm((s) => ({ ...s, address }))} />
              <Field label="City" value={form.city} onChange={(city) => setForm((s) => ({ ...s, city }))} />
              <Field label="Country" value={form.country} onChange={(country) => setForm((s) => ({ ...s, country }))} />
              <div>
                <p className="text-xs font-medium">Admin</p>
                <p className="mt-2 text-sm">{factory.admin?.name || '—'}</p>
                <p className="text-xs text-zinc-500">{factory.admin?.email || 'No admin'}</p>
              </div>
            </div>
          </section>

          {factory.factoryType === 'GROUP' && (
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Sub-factories ({childFactories.length})</h2>
                  <p className="text-xs text-zinc-500">
                    All sub-factories share this company’s login slug (<strong>/login/{factory.slug}</strong>) and billing.
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setShowAddSub((v) => !v)}>
                  {showAddSub ? 'Close' : '+ Add sub-factory'}
                </Button>
              </div>
              {showAddSub && (
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <Label className="text-xs font-medium">Sub-factory name</Label>
                      <Input
                        placeholder="e.g. Revoplast Recycle"
                        value={subForm.name}
                        onChange={(e) => setSubForm((s) => ({ ...s, name: e.target.value }))}
                      />
                    </label>
                    <label className="space-y-1">
                      <Label className="text-xs font-medium">Type</Label>
                      <Select value={subForm.factoryType} onValueChange={(v) => setSubForm((s) => ({ ...s, factoryType: v }))}>
                        <SelectTrigger className="h-9 text-xs bg-white"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="RECYCLING">Recycling (scrap → pellets)</SelectItem>
                          <SelectItem value="WASH_ONLY">Wash / Sieve branch (tolling)</SelectItem>
                          <SelectItem value="PRODUCTION">Production (pellets → finished goods)</SelectItem>
                        </SelectContent>
                      </Select>
                    </label>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    {(
                      [
                        ['enableWallet', 'Wallet'],
                        ['enablePaymentVouchers', 'Payment vouchers (PV)'],
                        ['requireScrapGpsPhoto', 'Require GPS & photo'],
                        ['enableBulkProcessing', 'Bulk crushing / washing'],
                        ['enableSieving', 'Sieving stage'],
                        ['enableSecondGrade', 'Second grade'],
                        ['allowRawMaterialSale', 'Raw / pellet sales'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(subForm[key])}
                          onChange={(e) => setSubForm((s) => ({ ...s, [key]: e.target.checked }))}
                          className="size-3.5 accent-slate-900"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  <Button size="sm" disabled={addSubFactory.isPending || !subForm.name.trim()} onClick={() => addSubFactory.mutate()}>
                    {addSubFactory.isPending ? 'Creating…' : 'Create sub-factory'}
                  </Button>
                </div>
              )}
              {childFactories.length === 0 ? (
                <p className="text-xs text-zinc-500">No sub-factories yet. Click “+ Add sub-factory” to add one.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {childFactories.map((child) => (
                    <div key={child.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{child.name}</p>
                        <p className="text-[11px] text-slate-500">{child.factoryType} · {child.counts?.users ?? 0} users</p>
                      </div>
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/platform/factories/${child.id}`}>Configure</Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <h2 className="text-sm font-semibold">Factory type & workflow modules</h2>
              <p className="text-xs text-zinc-500">
                Assign this factory’s role inside a parent group and toggle optional modules.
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
                  <Label className="text-xs font-medium">Parent company</Label>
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
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <h2 className="text-sm font-semibold">Factory rules & approval flow</h2>
              <p className="text-xs text-zinc-500">
                Control discounts, optional shift/daily targets, and who approves sensitive actions.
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
                  Applies to approvals like payment vouchers, expenses, and payroll actions.
                </p>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-sm font-semibold">Sidebar access</h2>
              <p className="text-[11px] text-zinc-500">
                {menuAccess.length} pages · limited to {selectedPlan?.name || 'the plan'}
              </p>
            </div>
            <MenuGrantPicker value={menuAccess} allowed={selectedPlan?.menuAccess || factory.plan?.menuAccess} onChange={setMenuAccess} />
          </section>

          {error && <p className="text-xs text-red-600">{error}</p>}
          {message && <p className="text-xs text-emerald-800">{message}</p>}
          <Button
            disabled={save.isPending}
            onClick={() => {
              setError('')
              setMessage('')
              save.mutate()
            }}
          >
            {save.isPending ? 'Saving…' : 'Save factory'}
          </Button>
        </div>
      )}
    </PageLayout>
  )
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="space-y-1">
      <Label className="text-xs font-medium">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
