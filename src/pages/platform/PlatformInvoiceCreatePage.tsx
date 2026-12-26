import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { money, type FactoryRow, type PlanRow } from './types'

type Line = { description: string; quantity: string; unitAmount: string }
type InvoiceKind = 'service' | 'subscription'

const STANDARD_SERVICE_LINES: Line[] = [
  { description: 'Software onboarding, training & customization', quantity: '1', unitAmount: '200000' },
  { description: 'Monthly software support & subscription', quantity: '1', unitAmount: '25000' },
]

const MONTH_OPTIONS = [
  ['1', '1 month'],
  ['2', '2 months'],
  ['3', '3 months'],
  ['6', '6 months'],
  ['12', '12 months'],
] as const

function todayInput() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function emptyLine(): Line {
  return { description: '', quantity: '1', unitAmount: '' }
}

function lineTotal(line: Line) {
  return Number(line.quantity || 0) * Number(line.unitAmount || 0)
}

export function PlatformInvoiceCreatePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const kindParam = params.get('kind')
  const kind: InvoiceKind | null = kindParam === 'subscription' ? 'subscription' : kindParam === 'service' ? 'service' : null
  const initialFactory = params.get('factory') || ''
  const [organizationId, setOrganizationId] = useState(initialFactory)
  const [planId, setPlanId] = useState('')
  const [months, setMonths] = useState('1')
  const [monthlyAmount, setMonthlyAmount] = useState('')
  const [issuedAt, setIssuedAt] = useState(todayInput)
  const [dueAt, setDueAt] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<Line[]>(kind === 'subscription' ? [] : kind === 'service' ? STANDARD_SERVICE_LINES : [emptyLine()])
  const [error, setError] = useState('')

  const factories = useQuery({
    queryKey: ['platform-factories'],
    queryFn: async () => {
      const { data } = await api.get('/platform/organizations')
      return data.data as FactoryRow[]
    },
  })
  const plans = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => {
      const { data } = await api.get('/platform/plans')
      return (data.data as PlanRow[]).filter((plan) => plan.isActive !== false)
    },
  })

  const factory = (factories.data || []).find((row) => String(row.id) === organizationId)
  const selectedPlan = (plans.data || []).find((plan) => String(plan.id) === planId)
  const monthCount = Number(months || 1)
  const planTotal = kind === 'subscription' ? monthCount * Number(monthlyAmount || 0) : 0
  const extraTotal = useMemo(() => lines.reduce((sum, line) => sum + lineTotal(line), 0), [lines])
  const total = planTotal + extraTotal

  useEffect(() => {
    if (!factory) return
    const nextPlanId = factory.plan ? String(factory.plan.id) : ''
    setPlanId((current) => current || nextPlanId)
    setMonthlyAmount((current) => current || String(factory.billing?.amount || factory.plan?.price || ''))
  }, [factory])

  const choosePlan = (plan: PlanRow) => {
    setPlanId(String(plan.id))
    const factoryAmount = factory?.plan?.id === plan.id ? factory.billing?.amount : null
    setMonthlyAmount(String(factoryAmount && factoryAmount > 0 ? factoryAmount : plan.price))
  }

  const chooseFactory = (value: string) => {
    setOrganizationId(value)
    const next = (factories.data || []).find((row) => String(row.id) === value)
    if (!next) return
    if (next.plan) {
      setPlanId(String(next.plan.id))
      setMonthlyAmount(String(next.billing?.amount && next.billing.amount > 0 ? next.billing.amount : next.plan.price))
    }
  }

  const create = useMutation({
    mutationFn: async () => {
      const extras = lines
        .filter((line) => line.description.trim() || line.unitAmount)
        .map((line) => ({
          description: line.description,
          quantity: Number(line.quantity || 0),
          unitAmount: Number(line.unitAmount || 0),
        }))
      const { data } = await api.post('/platform/invoices', {
        organizationId: Number(organizationId),
        issuedAt,
        dueAt: dueAt || null,
        notes,
        coversSubscription: kind === 'subscription',
        planId: kind === 'subscription' ? Number(planId) : undefined,
        billingMonths: kind === 'subscription' ? monthCount : undefined,
        billingAmount: kind === 'subscription' ? Number(monthlyAmount || 0) : undefined,
        extraItems: kind === 'subscription' ? extras : undefined,
        items: kind === 'service'
          ? lines.map((line) => ({
              description: line.description,
              quantity: Number(line.quantity || 0),
              unitAmount: Number(line.unitAmount || 0),
            }))
          : undefined,
      })
      return data.data as { id: number }
    },
    onSuccess: (invoice) => navigate(`/platform/billing/invoices/${invoice.id}`),
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not create the invoice.')
    },
  })

  useEffect(() => {
    setLines(kind === 'subscription' ? [] : kind === 'service' ? STANDARD_SERVICE_LINES : [emptyLine()])
    setError('')
  }, [kind])

  if (!kind) {
    return (
      <PageLayout back backTo="/platform/billing?tab=invoices" backLabel="Billing" title="Create invoice">
        <div className="grid w-full gap-2 md:grid-cols-2">
          <Link
            to={`/platform/billing/invoices/new?kind=subscription${initialFactory ? `&factory=${initialFactory}` : ''}`}
            className="rounded-lg border border-[var(--line)] bg-white px-4 py-4 hover:bg-zinc-50"
          >
            <p className="text-sm font-semibold">Subscription invoice</p>
            <p className="mt-1 text-xs text-slate-700">Bill a factory for a number of months on the monthly support plan. ₦25,000/month.</p>
          </Link>
          <Link
            to={`/platform/billing/invoices/new?kind=service${initialFactory ? `&factory=${initialFactory}` : ''}`}
            className="rounded-lg border border-[var(--line)] bg-white px-4 py-4 hover:bg-zinc-50"
          >
            <p className="text-sm font-semibold">Onboarding & services invoice</p>
            <p className="mt-1 text-xs text-slate-700">Bill onboarding, training, and customization (₦200,000) or any other professional service.</p>
          </Link>
        </div>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      back
      backTo={kind === 'subscription' ? '/platform/billing' : '/platform/billing?tab=invoices'}
      backLabel="Billing"
      title={kind === 'subscription' ? 'Subscription invoice' : 'Service invoice'}
    >
      <form
        className="flex w-full flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setError('')
          if (kind === 'subscription' && !planId) {
            setError('Choose a plan.')
            return
          }
          create.mutate()
        }}
      >
        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1">
            <Label className="text-xs font-medium">Factory</Label>
            <Select value={organizationId} onValueChange={chooseFactory}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose factory" />
              </SelectTrigger>
              <SelectContent>
                {(factories.data || []).map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {row.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <label className="space-y-1">
            <Label className="text-xs font-medium">Issued</Label>
            <Input type="date" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} />
          </label>
          <label className="space-y-1">
            <Label className="text-xs font-medium">Due</Label>
            <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </label>
        </div>

        {kind === 'subscription' ? (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Plan</h2>
            {plans.isLoading ? (
              <p className="text-sm text-zinc-500">Loading plans…</p>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {(plans.data || []).map((plan) => {
                  const selected = String(plan.id) === planId
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => choosePlan(plan)}
                      className={`flex min-h-9 flex-col items-start justify-center rounded-md border px-2 py-1.5 text-left sm:h-9 sm:flex-row sm:items-center sm:justify-between sm:py-0 ${selected ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-[var(--line)] bg-white text-zinc-800'}`}
                    >
                      <span className="text-xs font-semibold">{plan.name}</span>
                      <span className="text-[11px] tabular-nums">{money(plan.price, plan.currency || 'NGN')}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-3">
              <label className="space-y-1">
                <Label className="text-xs font-medium">Monthly amount</Label>
                <Input value={monthlyAmount} onChange={(e) => setMonthlyAmount(e.target.value)} />
              </label>
              <label className="space-y-1">
                <Label className="text-xs font-medium">Months</Label>
                <Select value={months} onValueChange={setMonths}>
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
                <Label className="text-xs font-medium">Plan total</Label>
                <p className="flex h-9 items-center text-sm font-semibold tabular-nums">
                  {money(planTotal, factory?.currency || selectedPlan?.currency || 'NGN')}
                </p>
              </div>
            </div>
            {selectedPlan ? (
              <p className="text-xs text-slate-700">
                {selectedPlan.name} · {monthCount} {monthCount === 1 ? 'month' : 'months'} · {money(Number(monthlyAmount || 0), factory?.currency || 'NGN')} each
              </p>
            ) : (
              <p className="text-xs text-slate-700">Choose a factory to load its plan, or pick a plan above.</p>
            )}
          </section>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{kind === 'subscription' ? 'Other items' : 'Items'}</h2>
            <div className="flex gap-2">
              {kind === 'service' && (
                <Button type="button" size="sm" variant="outline" onClick={() => setLines(STANDARD_SERVICE_LINES)}>
                  Reset to defaults
                </Button>
              )}
              <Button type="button" size="sm" variant="outline" onClick={() => setLines((current) => [...current, emptyLine()])}>
                Add item
              </Button>
            </div>
          </div>
          {lines.length === 0 ? (
            <p className="rounded-lg border border-[var(--line)] bg-white px-3 py-3 text-sm text-zinc-600">
              No other items. Add setup, training, or any extra charge if needed.
            </p>
          ) : null}
          {lines.map((line, index) => (
            <div key={index} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_96px_160px_auto]">
              <Input
                value={line.description}
                placeholder={kind === 'subscription' ? 'Setup, training, or other charge' : 'Onboarding, setup, or service'}
                onChange={(e) => setLines((current) => current.map((row, i) => (i === index ? { ...row, description: e.target.value } : row)))}
              />
              <Input
                value={line.quantity}
                placeholder="Qty"
                onChange={(e) => setLines((current) => current.map((row, i) => (i === index ? { ...row, quantity: e.target.value } : row)))}
              />
              <Input
                value={line.unitAmount}
                placeholder="Amount"
                onChange={(e) => setLines((current) => current.map((row, i) => (i === index ? { ...row, unitAmount: e.target.value } : row)))}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>

        <label className="block space-y-1">
          <Label className="text-xs font-medium">Notes</Label>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note on the invoice" />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
          <p className="text-sm font-semibold tabular-nums">Total {money(total, factory?.currency || 'NGN')}</p>
          <Button type="submit" disabled={create.isPending || !organizationId || (kind === 'subscription' && !planId)}>
            {create.isPending ? 'Creating…' : 'Create invoice'}
          </Button>
        </div>
      </form>
    </PageLayout>
  )
}
