import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { factoryHostLabel } from '@/lib/tenantHost'
import { BillingPill, InvoiceKindPill, InvoicePill, StatusPill } from './status'
import { money, periodLine, type FactoryRow, type InvoiceRow, type Overview } from './types'

export function PlatformOverviewPage() {
  const overview = useQuery({
    queryKey: ['platform-overview'],
    queryFn: async () => {
      const { data } = await api.get('/platform/overview')
      return data.data as Overview
    },
  })
  const invoices = useQuery({
    queryKey: ['platform-invoices'],
    queryFn: async () => {
      const { data } = await api.get('/platform/invoices')
      return data.data as InvoiceRow[]
    },
  })

  const factories = overview.data?.factories || []
  const unpaidFactories = factories.filter((factory) => !factory.billing?.paid)
  const suspendedFactories = factories.filter((factory) => !factory.isActive)
  const unpaidInvoices = (invoices.data || []).filter((invoice) => invoice.status !== 'PAID')
  const users = factories.reduce((sum, factory) => sum + (factory.counts?.users || 0), 0)
  const unpaidInvoiceTotal = unpaidInvoices.reduce((sum, invoice) => sum + Number(invoice.amount || 0), 0)
  const loading = overview.isLoading || invoices.isLoading
  const failed = overview.isError || invoices.isError

  return (
    <PageLayout
      title="Overview"
      actions={
        <Button size="sm" asChild>
          <Link to="/platform/factories/new">Create factory</Link>
        </Button>
      }
    >
      {failed ? (
        <p className="py-4 text-sm text-red-600">Could not load the overview.</p>
      ) : loading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
            <Stat label="Factories" value={overview.data?.factoryCount ?? factories.length} note={`${users} users`} tone="navy" />
            <Stat label="Active" value={overview.data?.activeFactoryCount ?? 0} note="Accounts open" tone="teal" />
            <Stat label="Unpaid" value={unpaidFactories.length} note="Subscriptions" tone="amber" />
            <Stat label="Suspended" value={suspendedFactories.length} note="Accounts closed" tone="rose" />
            <Stat label="Unpaid invoices" value={unpaidInvoices.length} note={money(unpaidInvoiceTotal)} tone="amber" />
            <Stat label="Users" value={users} note="Across factories" tone="sky" />
          </div>

          <AttentionSection title="Unpaid factories" count={unpaidFactories.length}>
            {unpaidFactories.map((factory) => (
              <FactoryAttentionRow
                key={factory.id}
                factory={factory}
                detail={`${factory.billing?.label || 'Unpaid'} · ${money(factory.billing?.amount || 0, factory.currency || 'NGN')} · ${periodLine(factory)}`}
                actionTo={`/platform/billing/subscriptions/${factory.id}`}
                actionLabel="Open subscription"
              />
            ))}
          </AttentionSection>

          <AttentionSection title="Suspended factories" count={suspendedFactories.length}>
            {suspendedFactories.map((factory) => (
              <FactoryAttentionRow
                key={factory.id}
                factory={factory}
                detail={`${factory.plan?.name || 'No plan'} · ${factory.admin?.email || 'No admin'}`}
                actionTo={`/platform/factories/${factory.id}`}
                actionLabel="Open factory"
              />
            ))}
          </AttentionSection>

          <AttentionSection title="Unpaid invoices" count={unpaidInvoices.length}>
            {unpaidInvoices.map((invoice) => (
              <article key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 bg-amber-50/50 px-3 py-3 last:border-0">
                <div className="min-w-0">
                  <Link to={`/platform/billing/invoices/${invoice.id}`} className="text-sm font-semibold hover:underline">
                    {invoice.invoiceNumber}
                  </Link>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-amber-900">
                    <InvoiceKindPill coversSubscription={invoice.coversSubscription} />
                    <InvoicePill status={invoice.status} />
                    {invoice.factory?.name || 'Factory'} · {money(invoice.amount, invoice.currency)} · Issued {invoice.issuedAt}
                    {invoice.dueAt ? ` · Due ${invoice.dueAt}` : ''}
                  </p>
                </div>
                <Button size="sm" asChild>
                  <Link to={`/platform/billing/invoices/${invoice.id}`}>Mark paid</Link>
                </Button>
              </article>
            ))}
          </AttentionSection>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Factories</h2>
              <Link to="/platform/factories" className="text-xs font-medium text-zinc-600 hover:underline">
                View all
              </Link>
            </div>
            <div className="overflow-hidden rounded-lg border border-[var(--line)] bg-white">
              {factories.map((factory) => (
                <article key={factory.id} className={`flex flex-wrap items-center justify-between gap-3 border-b px-3 py-3 last:border-0 ${
                  factory.billing?.label === 'Complimentary'
                    ? 'border-sky-100 bg-sky-50/50'
                    : factory.isActive
                      ? 'border-teal-100 bg-teal-50/40'
                      : 'border-rose-100 bg-rose-50/50'
                }`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/platform/factories/${factory.id}`} className="text-sm font-semibold hover:underline">
                        {factory.name}
                      </Link>
                      <BillingPill factory={factory} />
                      <StatusPill active={factory.isActive} />
                    </div>
                    <p className="mt-1 text-xs text-slate-700">
                      {factory.plan?.name || 'No plan'}
                    </p>
                    <p className="text-xs text-slate-600">
                      {factory.admin?.email || 'No admin'} · {factoryHostLabel(factory.slug)} · {periodLine(factory)}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/platform/factories/${factory.id}`}>Edit</Link>
                  </Button>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </PageLayout>
  )
}

function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: number
  note: string
  tone: 'navy' | 'teal' | 'amber' | 'rose' | 'sky'
}) {
  const tones = {
    navy: 'border-slate-200 bg-slate-50 text-slate-900',
    teal: 'border-teal-100 bg-teal-50 text-teal-950',
    amber: 'border-amber-100 bg-amber-50 text-amber-950',
    rose: 'border-rose-100 bg-rose-50 text-rose-950',
    sky: 'border-sky-100 bg-sky-50 text-sky-950',
  }
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${tones[tone]}`}>
      <p className="text-xs font-medium">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-[11px] opacity-80">{note}</p>
    </div>
  )
}

function AttentionSection({
  title,
  count,
  children,
}: {
  title: string
  count: number
  children: ReactNode
}) {
  return (
    <section>
      <h2 className="text-sm font-semibold">
        {title}
        <span className="ml-2 font-normal text-zinc-500">{count}</span>
      </h2>
      {count === 0 ? (
        <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">None</p>
      ) : (
        <div className="mt-1 overflow-hidden rounded-lg border border-slate-200">{children}</div>
      )}
    </section>
  )
}

function FactoryAttentionRow({
  factory,
  detail,
  actionTo,
  actionLabel,
}: {
  factory: FactoryRow
  detail: string
  actionTo: string
  actionLabel: string
}) {
  return (
    <article className={`flex flex-wrap items-center justify-between gap-3 border-b px-3 py-3 last:border-0 ${factory.isActive ? 'border-amber-100 bg-amber-50/40' : 'border-rose-100 bg-rose-50/50'}`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/platform/factories/${factory.id}`} className="text-sm font-semibold hover:underline">
            {factory.name}
          </Link>
          <BillingPill factory={factory} />
          <StatusPill active={factory.isActive} />
        </div>
        <p className="mt-1 text-xs text-slate-700">{detail}</p>
        <p className="text-xs text-slate-600">
          {factory.admin?.email || 'No admin'} · {factoryHostLabel(factory.slug)}
        </p>
      </div>
      <Button size="sm" variant="outline" asChild>
        <Link to={actionTo}>{actionLabel}</Link>
      </Button>
    </article>
  )
}
