import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { StandardInvoiceDoc } from '@/components/StandardInvoiceDoc'
import type { InvoiceRow } from './types'

export function PlatformInvoicePrintPage() {
  const { id } = useParams()
  const invoiceQuery = useQuery({
    queryKey: ['platform-invoice', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/invoices/${id}`)
      return data.data as InvoiceRow
    },
  })
  const invoice = invoiceQuery.data

  return (
    <PageLayout
      back
      backTo={invoice ? `/platform/billing/invoices/${invoice.id}` : '/platform/billing'}
      backLabel="Invoice"
      title={invoice ? invoice.invoiceNumber : 'Invoice'}
      printHideHeader
      actions={
        invoice ? (
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        ) : null
      }
    >
      {invoiceQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !invoice ? (
        <p className="py-6 text-sm text-red-600">Could not load this invoice.</p>
      ) : (
        <StandardInvoiceDoc invoice={invoice} mode="print" />
      )}
    </PageLayout>
  )
}
