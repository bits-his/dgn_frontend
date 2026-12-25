import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { StandardInvoiceDoc } from '@/components/StandardInvoiceDoc'
import type { InvoiceRow } from './types'

function todayInput() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function PlatformInvoicePage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const [method, setMethod] = useState('Transfer')
  const [reference, setReference] = useState('')
  const [paidAt, setPaidAt] = useState(todayInput)
  const [error, setError] = useState('')

  const invoiceQuery = useQuery({
    queryKey: ['platform-invoice', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/invoices/${id}`)
      return data.data as InvoiceRow
    },
  })
  const invoice = invoiceQuery.data

  const markPaid = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/platform/invoices/${id}/paid`, { method, reference, paidAt })
      return data.data as InvoiceRow
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platform-invoice', id] })
      await qc.invalidateQueries({ queryKey: ['platform-invoices'] })
      await qc.invalidateQueries({ queryKey: ['platform-payments'] })
      await qc.invalidateQueries({ queryKey: ['platform-factories'] })
      await qc.invalidateQueries({ queryKey: ['platform-overview'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not mark this invoice paid.')
    },
  })

  return (
    <PageLayout
      back
      backTo="/platform/billing?tab=invoices"
      backLabel="Billing"
      title={invoice ? invoice.invoiceNumber : 'Invoice'}
      printHideHeader
      actions={
        invoice ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> Print invoice
            </Button>
            {invoice.status === 'PAID' ? (
              <Button size="sm" asChild>
                <Link to={`/platform/billing/invoices/${invoice.id}/receipt`}>Receipt</Link>
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {invoiceQuery.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !invoice ? (
        <p className="py-6 text-sm text-red-600">Could not load this invoice.</p>
      ) : (
        <div className="space-y-4">
          <StandardInvoiceDoc invoice={invoice} mode="preview" />

          {invoice.coversSubscription ? (
            <p className="rounded border border-sky-100 bg-sky-50 px-3 py-2 text-sm text-sky-900 print:hidden">
              This is a subscription invoice. Recording payment here also records a subscription payment and activates the plan period.
            </p>
          ) : (
            <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 print:hidden">
              This is a service invoice. Recording payment settles this charge only. The subscription stays as it is.
            </p>
          )}

          {invoice.status !== 'PAID' ? (
            <section className="max-w-xl space-y-2 rounded border border-amber-100 bg-amber-50/50 p-3 print:hidden">
              <h2 className="text-sm font-semibold">Record payment</h2>
              <p className="text-xs text-amber-900">
                {invoice.coversSubscription
                  ? 'Enter how the factory paid this subscription invoice.'
                  : 'Enter how the factory paid this service invoice.'}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="space-y-1">
                  <Label className="text-xs font-medium">Method</Label>
                  <Input value={method} onChange={(e) => setMethod(e.target.value)} />
                </label>
                <label className="space-y-1">
                  <Label className="text-xs font-medium">Reference</Label>
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} />
                </label>
                <label className="space-y-1">
                  <Label className="text-xs font-medium">Paid on</Label>
                  <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
                </label>
              </div>
              {error && <p className="text-xs text-red-600">{error}</p>}
              <Button disabled={markPaid.isPending} onClick={() => { setError(''); markPaid.mutate() }}>
                {markPaid.isPending ? 'Saving…' : 'Record payment'}
              </Button>
            </section>
          ) : null}
        </div>
      )}
    </PageLayout>
  )
}
