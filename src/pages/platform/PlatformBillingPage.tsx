import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import CustomTable1 from '@/components/CustomTable1'
import { BrandMark } from '@/components/BrandMark'
import { factoryHostLabel } from '@/lib/tenantHost'
import { BillingPill, InvoiceKindPill, InvoicePill, StatusPill } from './status'
import { PlatformPaymentDetailsCard } from './PlatformPaymentDetailsCard'
import { money, periodLine, type FactoryRow, type InvoiceRow, type PaymentRow } from './types'

function FactoryIdentity({
  name,
  logoUrl,
  slug,
  to,
}: {
  name: string
  logoUrl?: string | null
  slug?: string | null
  to: string
}) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {logoUrl ? (
        <BrandMark size={32} src={logoUrl} alt={name} className="rounded-lg border border-slate-200 bg-white" />
      ) : (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <Link to={to} className="block truncate text-sm font-semibold text-slate-900 hover:underline">
          {name}
        </Link>
        {slug ? <p className="truncate text-xs text-slate-500">{factoryHostLabel(slug)}</p> : null}
      </div>
    </div>
  )
}

export function PlatformBillingPage() {
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const tab = tabParam === 'invoices' ? 'invoices' : tabParam === 'payment' ? 'payment' : 'subscriptions'
  const [subscriptionFilter, setSubscriptionFilter] = useState<'all' | 'paid' | 'unpaid'>('all')
  const [subscriptionView, setSubscriptionView] = useState<'factories' | 'payments'>('factories')
  const [invoiceFilter, setInvoiceFilter] = useState<'all' | 'subscription' | 'service' | 'unpaid'>('all')

  const factories = useQuery({
    queryKey: ['platform-factories'],
    queryFn: async () => {
      const { data } = await api.get('/platform/organizations')
      return data.data as FactoryRow[]
    },
  })
  const payments = useQuery({
    queryKey: ['platform-payments'],
    queryFn: async () => {
      const { data } = await api.get('/platform/payments')
      return data.data as PaymentRow[]
    },
  })
  const invoices = useQuery({
    queryKey: ['platform-invoices'],
    queryFn: async () => {
      const { data } = await api.get('/platform/invoices')
      return data.data as InvoiceRow[]
    },
  })

  const factoryRows = useMemo(() => {
    const list = factories.data || []
    if (subscriptionFilter === 'paid') return list.filter((factory) => factory.billing?.paid)
    if (subscriptionFilter === 'unpaid') return list.filter((factory) => !factory.billing?.paid)
    return list
  }, [factories.data, subscriptionFilter])

  const invoiceRows = useMemo(() => {
    const list = invoices.data || []
    if (invoiceFilter === 'subscription') return list.filter((invoice) => invoice.coversSubscription)
    if (invoiceFilter === 'service') return list.filter((invoice) => !invoice.coversSubscription)
    if (invoiceFilter === 'unpaid') return list.filter((invoice) => invoice.status !== 'PAID')
    return list
  }, [invoiceFilter, invoices.data])

  const unpaidFactories = (factories.data || []).filter((factory) => !factory.billing?.paid).length
  const paidFactories = (factories.data || []).filter((factory) => factory.billing?.paid).length
  const allInvoices = invoices.data || []
  const unpaidInvoices = allInvoices.filter((invoice) => invoice.status !== 'PAID').length
  const subscriptionInvoices = allInvoices.filter((invoice) => invoice.coversSubscription).length
  const serviceInvoices = allInvoices.filter((invoice) => !invoice.coversSubscription).length

  const invoiceColumns = useMemo<ColumnDef<InvoiceRow>[]>(
    () => [
      {
        accessorKey: 'invoiceNumber',
        header: 'Invoice',
        cell: ({ row }) => (
          <Link to={`/platform/billing/invoices/${row.original.id}`} className="font-semibold hover:underline">
            {row.original.invoiceNumber}
          </Link>
        ),
      },
      {
        id: 'factory',
        header: 'Factory',
        cell: ({ row }) => row.original.factory?.name || 'Factory',
      },
      {
        id: 'kind',
        header: 'For',
        cell: ({ row }) => <InvoiceKindPill coversSubscription={row.original.coversSubscription} />,
      },
      {
        accessorKey: 'amount',
        header: 'Amount',
        cell: ({ row }) => money(row.original.amount, row.original.currency),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <InvoicePill status={row.original.status} />,
      },
      { accessorKey: 'issuedAt', header: 'Issued' },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/billing/invoices/${row.original.id}/print`}>Print</Link>
            </Button>
            {row.original.status === 'PAID' ? (
              <Button size="sm" variant="outline" asChild>
                <Link to={`/platform/billing/invoices/${row.original.id}/receipt`}>Receipt</Link>
              </Button>
            ) : null}
            <Button size="sm" variant={row.original.status === 'PAID' ? 'outline' : 'default'} asChild>
              <Link to={`/platform/billing/invoices/${row.original.id}`}>
                {row.original.status === 'PAID' ? 'Open' : 'Mark paid'}
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  const subscriptionColumns = useMemo<ColumnDef<FactoryRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Factory',
        cell: ({ row }) => (
          <FactoryIdentity
            name={row.original.name}
            logoUrl={row.original.logoUrl}
            slug={row.original.slug}
            to={`/platform/billing/subscriptions/${row.original.id}`}
          />
        ),
      },
      {
        id: 'plan',
        header: 'Plan',
        cell: ({ row }) => row.original.plan?.name || 'No plan',
      },
      {
        id: 'amount',
        header: 'Amount',
        cell: ({ row }) => money(row.original.billing?.amount || 0, row.original.currency || 'NGN'),
      },
      {
        id: 'period',
        header: 'Period',
        cell: ({ row }) => <span className="text-xs text-slate-600">{periodLine(row.original)}</span>,
      },
      {
        id: 'billing',
        header: 'Billing',
        cell: ({ row }) => <BillingPill factory={row.original} />,
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusPill active={row.original.isActive} />,
      },
      {
        id: 'admin',
        header: 'Admin',
        cell: ({ row }) => <span className="text-xs text-slate-600">{row.original.admin?.email || 'No admin'}</span>,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button size="sm" variant={row.original.billing?.paid ? 'outline' : 'default'} asChild>
              <Link to={`/platform/billing/subscriptions/${row.original.id}`}>
                {row.original.billing?.paid ? 'Open' : 'Activate'}
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  const paymentColumns = useMemo<ColumnDef<PaymentRow>[]>(
    () => [
      {
        accessorKey: 'factoryName',
        header: 'Factory',
        cell: ({ row }) => (
          <FactoryIdentity
            name={row.original.factoryName}
            logoUrl={row.original.factoryLogoUrl}
            slug={row.original.factorySlug}
            to={`/platform/billing/subscriptions/${row.original.organizationId}`}
          />
        ),
      },
      {
        accessorKey: 'amount',
        header: 'Amount',
        cell: ({ row }) => money(row.original.amount, row.original.currency),
      },
      { accessorKey: 'paidAt', header: 'Paid', cell: ({ row }) => row.original.paidAt || '—' },
      {
        id: 'period',
        header: 'Covers',
        cell: ({ row }) =>
          row.original.periodStart && row.original.periodEnd
            ? `${row.original.periodStart} to ${row.original.periodEnd}`
            : '—',
      },
      {
        accessorKey: 'reference',
        header: 'Reference',
        cell: ({ row }) => row.original.reference || row.original.method || row.original.status,
      },
      {
        id: 'receipt',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/platform/billing/payments/${row.original.id}/receipt`}>Receipt</Link>
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <PageLayout
      title="Billing"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link to="/platform/billing/plans">Edit plans</Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm">Create invoice</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <Link
                to="/platform/billing/invoices/new?kind=subscription"
                className="block rounded-lg px-2 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100"
              >
                Subscription invoice
              </Link>
              <Link
                to="/platform/billing/invoices/new?kind=service"
                className="block rounded-lg px-2 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100"
              >
                Service invoice
              </Link>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      }
    >
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setParams(
            value === 'invoices'
              ? { tab: 'invoices' }
              : value === 'payment'
                ? { tab: 'payment' }
                : {},
          )
        }}
      >
        <TabsList className="grid h-10 w-full grid-cols-3">
          <TabsTrigger value="subscriptions" className="w-full">
            Subscriptions ({(factories.data || []).length})
          </TabsTrigger>
          <TabsTrigger value="invoices" className="w-full">
            Invoices ({allInvoices.length})
          </TabsTrigger>
          <TabsTrigger value="payment" className="w-full">
            Payment details
          </TabsTrigger>
        </TabsList>

        <TabsContent value="subscriptions">
          <div className="mb-3 grid gap-2 sm:grid-cols-2">
            <Select value={subscriptionView} onValueChange={(value) => setSubscriptionView(value as 'factories' | 'payments')}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="factories">Factory plans ({(factories.data || []).length})</SelectItem>
                <SelectItem value="payments">Plan payments ({(payments.data || []).length})</SelectItem>
              </SelectContent>
            </Select>
            {subscriptionView === 'factories' ? (
              <Select value={subscriptionFilter} onValueChange={(value) => setSubscriptionFilter(value as 'all' | 'paid' | 'unpaid')}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All ({(factories.data || []).length})</SelectItem>
                  <SelectItem value="unpaid">Unpaid ({unpaidFactories})</SelectItem>
                  <SelectItem value="paid">Paid ({paidFactories})</SelectItem>
                </SelectContent>
              </Select>
            ) : null}
          </div>

          {subscriptionView === 'factories' ? (
            factories.isError ? (
              <p className="py-6 text-sm text-red-600">Could not load subscriptions.</p>
            ) : factories.isLoading ? (
              <p className="py-6 text-sm text-zinc-500">Loading…</p>
            ) : factoryRows.length === 0 ? (
              <p className="rounded-lg border border-[var(--line)] bg-white px-3 py-4 text-sm text-zinc-500">No subscriptions in this view.</p>
            ) : (
              <>
                <div className="grid gap-2 md:hidden">
                  {factoryRows.map((factory) => (
                    <article
                      key={factory.id}
                      className={`rounded-lg border px-3 py-3 ${
                        factory.billing?.label === 'Complimentary'
                          ? 'border-sky-100 bg-sky-50/60'
                          : factory.billing?.paid
                            ? 'border-teal-100 bg-teal-50/50'
                            : 'border-amber-100 bg-amber-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <FactoryIdentity
                          name={factory.name}
                          logoUrl={factory.logoUrl}
                          slug={factory.slug}
                          to={`/platform/billing/subscriptions/${factory.id}`}
                        />
                        <Button size="sm" variant={factory.billing?.paid ? 'outline' : 'default'} asChild>
                          <Link to={`/platform/billing/subscriptions/${factory.id}`}>{factory.billing?.paid ? 'Open' : 'Activate'}</Link>
                        </Button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <BillingPill factory={factory} />
                        <StatusPill active={factory.isActive} />
                      </div>
                      <p className="mt-1.5 text-xs text-slate-700">
                        {factory.plan?.name || 'No plan'} · {money(factory.billing?.amount || 0, factory.currency || 'NGN')} · {periodLine(factory)}
                      </p>
                      <p className="text-xs text-slate-600">{factory.admin?.email || 'No admin'}</p>
                    </article>
                  ))}
                </div>
                <div className="hidden md:block">
                  <CustomTable1 data={factoryRows} columns={subscriptionColumns} loading={factories.isLoading} pagination={false} />
                </div>
              </>
            )
          ) : (payments.data || []).length === 0 && !payments.isLoading ? (
            <p className="rounded-lg border border-[var(--line)] bg-white px-3 py-4 text-sm text-zinc-500">No plan payments recorded yet.</p>
          ) : payments.isLoading ? (
            <p className="py-4 text-sm text-zinc-500">Loading…</p>
          ) : (
            <>
              <div className="grid gap-2 md:hidden">
                {(payments.data || []).map((payment) => (
                  <article key={payment.id} className="rounded-lg border border-sky-100 bg-sky-50/50 px-3 py-3">
                    <Link to={`/platform/billing/subscriptions/${payment.organizationId}`} className="text-sm font-semibold hover:underline">
                      {payment.factoryName}
                    </Link>
                    <p className="mt-1 text-xs text-sky-950">
                      {money(payment.amount, payment.currency)} · {payment.paidAt || '—'}
                    </p>
                    <p className="text-xs text-sky-900">
                      {payment.periodStart && payment.periodEnd ? `${payment.periodStart} to ${payment.periodEnd}` : 'Period not set'}
                      {payment.reference || payment.method ? ` · ${payment.reference || payment.method}` : ''}
                    </p>
                    <Button size="sm" variant="outline" className="mt-3" asChild>
                      <Link to={`/platform/billing/payments/${payment.id}/receipt`}>Receipt</Link>
                    </Button>
                  </article>
                ))}
              </div>
              <div className="hidden md:block">
                <CustomTable1 data={payments.data || []} columns={paymentColumns} loading={payments.isLoading} pagination={false} />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="invoices">
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="font-medium text-slate-700">{allInvoices.length} invoices</span>
            <span className="font-medium text-amber-800">{unpaidInvoices} unpaid</span>
            <span className="font-medium text-sky-800">{subscriptionInvoices} subscription</span>
            <span className="font-medium text-teal-800">{serviceInvoices} service</span>
          </div>

          <div className="mb-3 max-w-xs">
            <Select value={invoiceFilter} onValueChange={(value) => setInvoiceFilter(value as 'all' | 'subscription' | 'service' | 'unpaid')}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All ({allInvoices.length})</SelectItem>
                <SelectItem value="subscription">Subscription ({subscriptionInvoices})</SelectItem>
                <SelectItem value="service">Service ({serviceInvoices})</SelectItem>
                <SelectItem value="unpaid">Unpaid ({unpaidInvoices})</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {invoices.isError ? (
            <p className="py-6 text-sm text-red-600">Could not load invoices.</p>
          ) : invoices.isLoading ? (
            <p className="py-4 text-sm text-zinc-500">Loading…</p>
          ) : invoiceRows.length === 0 ? (
            <p className="rounded-lg border border-[var(--line)] bg-white px-3 py-4 text-sm text-zinc-500">No invoices in this view.</p>
          ) : (
            <>
              <div className="grid gap-2 md:hidden">
                {invoiceRows.map((invoice) => (
                  <article
                    key={invoice.id}
                    className={`rounded-lg border px-3 py-3 ${invoice.status === 'PAID' ? 'border-teal-100 bg-teal-50/50' : 'border-amber-100 bg-amber-50/60'}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/platform/billing/invoices/${invoice.id}`} className="text-sm font-semibold hover:underline">
                        {invoice.invoiceNumber}
                      </Link>
                      <InvoiceKindPill coversSubscription={invoice.coversSubscription} />
                      <InvoicePill status={invoice.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-700">
                      {invoice.factory?.name || 'Factory'} · {money(invoice.amount, invoice.currency)} · {invoice.issuedAt}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/platform/billing/invoices/${invoice.id}/print`}>Print</Link>
                      </Button>
                      {invoice.status === 'PAID' ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/platform/billing/invoices/${invoice.id}/receipt`}>Receipt</Link>
                        </Button>
                      ) : null}
                      <Button size="sm" variant={invoice.status === 'PAID' ? 'outline' : 'default'} asChild>
                        <Link to={`/platform/billing/invoices/${invoice.id}`}>
                          {invoice.status === 'PAID' ? 'Open' : 'Mark paid'}
                        </Link>
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="hidden md:block">
                <CustomTable1 data={invoiceRows} columns={invoiceColumns} loading={invoices.isLoading} pagination={false} />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="payment">
          <PlatformPaymentDetailsCard />
        </TabsContent>
      </Tabs>
    </PageLayout>
  )
}
