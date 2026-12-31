import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LogIn, RefreshCw } from 'lucide-react'
import { api } from '@/lib/api'
import { EnterFactoryDialog, type EnterFactoryTarget } from './EnterFactoryDialog'
import { ToggleCard } from '@/components/ui/toggle-card'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FACTORY_TYPE_DEFAULT_MENU_ACCESS, SIDEBAR_MENU_ACCESS } from '@/lib/menuAccess'
import { MenuGrantPicker } from './MenuGrantPicker'
import { BillingPill } from './status'
import { mediaUrl } from '@/lib/maintenanceForm'
import { money, periodLine, type FactoryRow } from './types'

export function PlatformFactoryDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [enterTarget, setEnterTarget] = useState<EnterFactoryTarget>(null)
  const factoryQuery = useQuery({
    queryKey: ['platform-factory', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/organizations/${id}`)
      return data.data as FactoryRow
    },
  })
  const factory = factoryQuery.data
  const [form, setForm] = useState({
    name: '',
    slug: '',
    legalName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    country: '',
  })
  const [resetOpen, setResetOpen] = useState(false)
  const [resetPw, setResetPw] = useState('')
  const [resetSendEmail, setResetSendEmail] = useState(true)
  const [deleteSlug, setDeleteSlug] = useState('')
  const [menuAccess, setMenuAccess] = useState<string[]>([])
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
  const [allowDeleteScrapAnyStage, setAllowDeleteScrapAnyStage] = useState(false)
  const [enableMultiPricing, setEnableMultiPricing] = useState(false)
  const [masterbatchInGrams, setMasterbatchInGrams] = useState(false)
  const [showAddSub, setShowAddSub] = useState(false)
  const [subForm, setSubForm] = useState({
    name: '',
    factoryType: 'RECYCLING',
    scrapBuyMode: 'MULTI_PRICE_EXCLUDE_WASTE',
    enableWallet: false,
    enablePaymentVouchers: false,
    requireScrapGpsPhoto: false,
    enableBulkProcessing: true,
    enableOpenCrushing: false,
    enableSieving: true,
    enableSecondGrade: false,
    skipRecycleTransfer: false,
    enableMarketShops: true,
    enableTeams: false,
    allowRawMaterialSale: true,
    allowPelletSaleToProduction: false,
    allowCrushedMaterialSale: false,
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
        enableOpenCrushing: false,
        enableSieving: true,
        enableSecondGrade: false,
        skipRecycleTransfer: false,
    enableMarketShops: true,
    enableTeams: false,
        allowRawMaterialSale: true,
        allowPelletSaleToProduction: false,
        allowCrushedMaterialSale: false,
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
      slug: factory.slug || '',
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
    setAllowPelletSaleToProduction(Boolean(factory.allowPelletSaleToProduction))
    setAllowCrushedMaterialSale(Boolean(factory.allowCrushedMaterialSale))
    setEnableWorkTargets(Boolean(factory.enableWorkTargets))
    setApprovalMode(factory.approvalMode || 'ADMIN_OR_MANAGER')
    setFactoryType(factory.factoryType || 'FULL')
    setParentId(factory.parentId ? String(factory.parentId) : '')
    setEnableWallet(factory.enableWallet !== false)
    setEnablePaymentVouchers(factory.enablePaymentVouchers !== false)
    setScrapBuyMode(factory.scrapBuyMode || 'STANDARD')
    setRequireScrapGpsPhoto(factory.requireScrapGpsPhoto !== false)
    setEnableBulkProcessing(Boolean(factory.enableBulkProcessing))
    setEnableOpenCrushing(Boolean(factory.enableOpenCrushing))
    setEnableSieving(Boolean(factory.enableSieving))
    setEnableSecondGrade(factory.enableSecondGrade !== false)
    setSkipRecycleTransfer(Boolean(factory.skipRecycleTransfer))
    setEnableMarketShops(factory.enableMarketShops !== false)
    setEnableTeams(Boolean(factory.enableTeams))
    setAllowDeleteScrapAnyStage(Boolean(factory.allowDeleteScrapAnyStage))
    setEnableMultiPricing(Boolean(factory.enableMultiPricing))
    setMasterbatchInGrams(Boolean(factory.masterbatchInGrams))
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
        allowDeleteScrapAnyStage,
        enableMultiPricing,
        masterbatchInGrams,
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

  const setChildStatus = useMutation({
    mutationFn: async ({ childId, isActive }: { childId: number; isActive: boolean }) => {
      await api.patch(`/platform/organizations/${childId}/status`, { isActive })
    },
    onSuccess: refresh,
  })

  const syncChildren = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/platform/organizations/${id}/sync-children`)
      return data.data as { updatedCount: number }
    },
    onSuccess: async (res) => {
      setError('')
      setMessage(`Synced settings to ${res.updatedCount} sub-factor${res.updatedCount === 1 ? 'y' : 'ies'}.`)
      await refresh()
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not sync settings.')
    },
  })

  const resetAdminPw = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/platform/organizations/${id}/reset-admin-password`, {
        password: resetPw,
        sendEmail: resetSendEmail,
        mustChangePassword: true,
      })
      return data.data as { email: string; inviteEmailSent: boolean }
    },
    onSuccess: (res) => {
      setResetOpen(false)
      setError('')
      setMessage(`Password reset for ${res.email}${res.inviteEmailSent ? ' (email sent).' : '.'}`)
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not reset password.')
    },
  })

  const reconcileFactory = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/platform/organizations/${id}/reconcile`)
      return data.data as {
        audit?: { mismatchCount: number }
      }
    },
    onSuccess: (res) => {
      setError('')
      const count = res?.audit?.mismatchCount ?? 0
      setMessage(
        count === 0
          ? 'Balances & snapshots reconciled — 0 mismatches.'
          : `Snapshots rebuilt (${count} ledger/inventory mismatch${count === 1 ? '' : 'es'} still need review in DB Health).`,
      )
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not reconcile balances.')
    },
  })

  const deleteOrg = useMutation({
    mutationFn: async () => {
      await api.delete(`/platform/organizations/${id}`, { data: { confirmSlug: deleteSlug } })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platform-factories'] })
      await qc.invalidateQueries({ queryKey: ['platform-overview'] })
      navigate('/platform/factories')
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not delete factory.')
    },
  })

  const isSubFactory = Boolean(factory?.parentId)

  const allMenuKeys = SIDEBAR_MENU_ACCESS.map((item) => item.key)
  const allowedMenuKeys = allMenuKeys.filter((key) => {
    if (!enableWallet && key === 'processing_money') return false
    if (!enablePaymentVouchers && key === 'payment_vouchers') return false
    if (!enableSecondGrade && key === 'second_grade') return false
    if (factoryType === 'PRODUCTION') {
      if (['receiving', 'crushing', 'washing', 'second_grade', 'recycle_store', 'recrushing', 'recycling', 'tolling'].includes(key)) return false
    } else if (factoryType === 'RECYCLING') {
      if (['production_store', 'store_labels', 'store_purchase', 'production', 'damaged', 'inventory', 'sales', 'pricing'].includes(key)) return false
      if (!allowRawMaterialSale && !allowCrushedMaterialSale && key === 'distributors') return false
    } else if (factoryType === 'WASH_ONLY') {
      if (['recrushing', 'recycling', 'tolling', 'production_store', 'store_labels', 'store_purchase', 'production', 'damaged', 'inventory', 'sales', 'pricing'].includes(key)) return false
      if (!allowRawMaterialSale && !allowCrushedMaterialSale && key === 'distributors') return false
    }
    return true
  })

  return (
    <PageLayout
      back
      backTo={isSubFactory && factory?.parentId ? `/platform/factories/${factory.parentId}` : '/platform/factories'}
      backLabel={isSubFactory && factory?.parent?.name ? factory.parent.name : 'Factories'}
      title={factory?.name || 'Factory'}
      actions={
        factory ? (
          <div className="flex flex-wrap gap-2">
            {factory.isActive ? (
              <Button
                size="sm"
                className="gap-1.5"
                onClick={() => setEnterTarget({ id: factory.id, name: factory.name, slug: factory.slug })}
              >
                <LogIn className="size-3.5" />
                Enter factory
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={reconcileFactory.isPending}
              onClick={() => reconcileFactory.mutate()}
            >
              <RefreshCw className={`size-3.5 ${reconcileFactory.isPending ? 'animate-spin' : ''}`} />
              {reconcileFactory.isPending ? 'Reconciling…' : 'Reconcile balances'}
            </Button>
            {!isSubFactory ? (
              <Button variant="outline" size="sm" asChild>
                <Link to={`/platform/billing/subscriptions/${factory.id}`}>Subscription</Link>
              </Button>
            ) : null}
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
          {isSubFactory && factory.parent ? (
            <p className="text-xs text-slate-600">
              Part of{' '}
              <Link to={`/platform/factories/${factory.parent.id}`} className="font-semibold text-slate-900 underline">
                {factory.parent.name}
              </Link>
            </p>
          ) : null}

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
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
              <Field label="Slug" value={form.slug} onChange={(slug) => setForm((s) => ({ ...s, slug: slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-') }))} />
              <Field label="Legal name" value={form.legalName} onChange={(legalName) => setForm((s) => ({ ...s, legalName }))} />
              <Field label="Email" value={form.email} onChange={(email) => setForm((s) => ({ ...s, email }))} />
              <Field label="Phone" value={form.phone} onChange={(phone) => setForm((s) => ({ ...s, phone }))} />
              <Field label="Address" value={form.address} onChange={(address) => setForm((s) => ({ ...s, address }))} />
              <Field label="City" value={form.city} onChange={(city) => setForm((s) => ({ ...s, city }))} />
              <Field label="Country" value={form.country} onChange={(country) => setForm((s) => ({ ...s, country }))} />
              {!isSubFactory && (
                <div className="sm:col-span-2 lg:col-span-4 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Factory admin</p>
                    <p className="text-xs font-semibold text-slate-900">
                      {factory.admin?.name || '—'} · <span className="font-normal text-slate-600">{factory.admin?.email || 'No admin'}</span>
                    </p>
                  </div>
                  {factory.admin && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
                        let pw = ''
                        for (let i = 0; i < 10; i++) pw += chars[Math.floor(Math.random() * chars.length)]
                        setResetPw(`${pw}1`)
                        setResetOpen((v) => !v)
                      }}
                    >
                      Reset admin password
                    </Button>
                  )}
                </div>
              )}
              {resetOpen && (
                <div className="sm:col-span-2 lg:col-span-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 flex flex-wrap items-end gap-2">
                  <label className="flex-1 min-w-[200px] space-y-1">
                    <Label className="text-xs">New temporary password</Label>
                    <Input className="h-8 bg-white font-mono text-xs" value={resetPw} onChange={(e) => setResetPw(e.target.value)} />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs pb-1.5 cursor-pointer">
                    <input type="checkbox" checked={resetSendEmail} onChange={(e) => setResetSendEmail(e.target.checked)} className="size-3.5 accent-slate-900" />
                    Email invite
                  </label>
                  <Button size="sm" disabled={resetAdminPw.isPending || !resetPw} onClick={() => resetAdminPw.mutate()}>
                    {resetAdminPw.isPending ? 'Saving…' : 'Save & reset'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button>
                </div>
              )}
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
                <div className="flex flex-wrap gap-2">
                  {childFactories.length > 0 && (
                    <Button size="sm" variant="outline" disabled={syncChildren.isPending} onClick={() => syncChildren.mutate()}>
                      {syncChildren.isPending ? 'Syncing…' : 'Sync settings to all'}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setShowAddSub((v) => !v)}>
                    {showAddSub ? 'Close' : '+ Add sub-factory'}
                  </Button>
                </div>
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
                        ['enableOpenCrushing', 'Open crushing'],
                        ['enableSieving', 'Sieving stage'],
                        ['enableSecondGrade', 'Second grade'],
                        ['skipRecycleTransfer', 'Washing → Recycling → Store'],
                        ['enableMarketShops', 'Market shops'],
                        ['enableTeams', 'Teams & multi-operator'],
                        ['allowRawMaterialSale', 'Raw / pellet sales'],
                        ['allowPelletSaleToProduction', 'Sell pellets to production'],
                        ['allowCrushedMaterialSale', 'Sell crushed material'],
                      ] as const
                    ).map(([key, label]) => (
                      <ToggleCard
                        key={key}
                        checked={Boolean(subForm[key])}
                        onChange={(checked) => setSubForm((s) => ({ ...s, [key]: checked }))}
                        title={label}
                      />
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
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={setChildStatus.isPending}
                          onClick={() => setChildStatus.mutate({ childId: child.id, isActive: !child.isActive })}
                        >
                          {child.isActive ? 'Suspend' : 'Reactivate'}
                        </Button>
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/platform/factories/${child.id}`}>Configure</Link>
                        </Button>
                      </div>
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
              <ToggleCard
                checked={allowDeleteScrapAnyStage}
                onChange={setAllowDeleteScrapAnyStage}
                title="Delete scrap at any stage"
                description="Allow admins to delete a scrap buy even after it has moved to crushing or later stages. Off = only deletable while still on scrap."
              />
              <ToggleCard
                checked={enableMultiPricing}
                onChange={setEnableMultiPricing}
                title="Multiple price tiers per product"
                description="Allow setting several named prices per product (e.g. Retail, Wholesale, Distributor). The salesperson picks the tier when creating a sale."
              />
              <ToggleCard
                checked={masterbatchInGrams}
                onChange={setMasterbatchInGrams}
                title="Masterbatch in grams"
                description="Record and display masterbatch material quantities in grams instead of kilograms."
              />
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <h2 className="text-sm font-semibold">Factory rules & approval flow</h2>
              <p className="text-xs text-zinc-500">
                Control discounts, optional shift/daily targets, and who approves sensitive actions.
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
                  Applies to approvals like payment vouchers, expenses, and payroll actions.
                </p>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">Sidebar access</h2>
                <button
                  type="button"
                  onClick={() => {
                    const defaults = FACTORY_TYPE_DEFAULT_MENU_ACCESS[factoryType] || allowedMenuKeys
                    setMenuAccess(defaults.filter((k) => allowedMenuKeys.includes(k)))
                  }}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Apply {factoryType.toLowerCase().replace('_', ' ')} defaults
                </button>
              </div>
              <p className="text-[11px] text-zinc-500">
                {menuAccess.filter((k) => allowedMenuKeys.includes(k)).length} pages · synced with enabled modules
              </p>
            </div>
            <MenuGrantPicker
              value={menuAccess.filter((k) => allowedMenuKeys.includes(k))}
              allowed={allowedMenuKeys}
              onChange={setMenuAccess}
            />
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

          {!isSubFactory && (
            <section className={`rounded-xl border p-4 ${
              factory.billing?.label === 'Complimentary'
                ? 'border-sky-100 bg-sky-50/50'
                : factory.isActive
                  ? 'border-slate-200 bg-slate-50/70'
                  : 'border-rose-100 bg-rose-50/50'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">Subscription & billing</h2>
                    <BillingPill factory={factory} />
                    <span className="text-xs font-medium text-slate-700">{factory.plan?.name || 'No plan'}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {money(factory.billing?.amount || 0, factory.currency || 'NGN')}
                    <span className="mx-2 text-slate-300">·</span>
                    {periodLine(factory)}
                    {factory.admin?.email ? (
                      <>
                        <span className="mx-2 text-slate-300">·</span>
                        {factory.admin.email}
                      </>
                    ) : null}
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/platform/billing/subscriptions/${factory.id}`}>Manage subscription</Link>
                </Button>
              </div>
            </section>
          )}
          {factory.slug !== 'dgn' && (
            <section className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/40 p-4">
              <h2 className="text-sm font-semibold text-rose-900">Danger zone · Delete factory</h2>
              <p className="text-xs text-rose-800/90">
                Permanently delete this test factory and its logins. Type <strong>{factory.slug}</strong> to confirm.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  className="h-8 max-w-xs bg-white text-xs"
                  placeholder={factory.slug}
                  value={deleteSlug}
                  onChange={(e) => setDeleteSlug(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleteOrg.isPending || deleteSlug.trim().toLowerCase() !== factory.slug.toLowerCase()}
                  onClick={() => deleteOrg.mutate()}
                >
                  {deleteOrg.isPending ? 'Deleting…' : 'Delete factory'}
                </Button>
              </div>
            </section>
          )}
        </div>
      )}
      <EnterFactoryDialog factory={enterTarget} onClose={() => setEnterTarget(null)} />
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
