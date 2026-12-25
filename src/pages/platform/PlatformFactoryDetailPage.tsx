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
  const [logo, setLogo] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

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
