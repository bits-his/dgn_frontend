import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { StandardInvoiceDoc } from '@/components/StandardInvoiceDoc'
import { InvoiceKindPill, InvoicePill } from '@/pages/platform/status'
import { money, type InvoiceRow } from '@/pages/platform/types'

export function FactoryBillingPage() {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const query = useQuery({
    queryKey: ['factory-billing-invoices'],
    queryFn: async () => {
      const { data } = await api.get('/billing/invoices')
      return (data.data || []) as InvoiceRow[]
    },
  })

  const invoices = query.data || []
  const selected = invoices.find((inv) => inv.id === selectedId) || null

  if (selected) {
    return (
      <PageLayout
        back
        backLabel="Invoices"
        onBack={() => setSelectedId(null)}
        title={selected.invoiceNumber}
        printHideHeader
        actions={
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        }
      >
        <StandardInvoiceDoc invoice={selected} mode="print" />
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title="Billing & invoices"
      description="View and print invoices issued to your factory."
    >
      {query.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading invoices…</p>
      ) : invoices.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-500">
          No invoices issued yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Invoice</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Issued</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-zinc-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-zinc-900">
                    {inv.invoiceNumber}
                  </td>
                  <td className="px-3 py-3">
                    <InvoiceKindPill coversSubscription={inv.coversSubscription} />
                  </td>
                  <td className="px-3 py-3 text-xs tabular-nums text-zinc-600">{inv.issuedAt}</td>
                  <td className="px-3 py-3">
                    <InvoicePill status={inv.status} />
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">
                    {money(inv.amount, inv.currency)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => setSelectedId(inv.id)}>
                      View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageLayout>
  )
}
