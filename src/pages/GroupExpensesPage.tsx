import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { formatBusinessDate } from '@/lib/dates'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type ExpenseItem = {
  id: number
  organizationId: number
  factoryName: string
  expenseNumber: string
  category: string
  description: string
  vendorName: string | null
  amount: number
  paymentMethod: string
  status: string
  businessDate: string | null
}

type ExpensesData = {
  factories: Array<{ id: number; name: string; factoryType: string }>
  totals: { pendingCount: number; pendingAmount: number; approvedAmount: number; totalAmount: number }
  items: ExpenseItem[]
}

function statusBadge(status: string) {
  if (status === 'APPROVED' || status === 'PAID') return 'bg-emerald-50 text-emerald-700'
  if (status === 'REJECTED') return 'bg-red-50 text-red-700'
  return 'bg-amber-50 text-amber-800'
}

export function GroupExpensesPage() {
  const qc = useQueryClient()
  const [orgId, setOrgId] = useState('all')
  const [tab, setTab] = useState<'PENDING' | 'ALL'>('PENDING')

  const q = useQuery({
    queryKey: ['group-expenses', orgId, tab],
    queryFn: async () => {
      const { data } = await api.get('/group/expenses', {
        params: {
          organizationId: orgId === 'all' ? undefined : orgId,
          status: tab === 'ALL' ? undefined : 'PENDING',
        },
      })
      return data.data as ExpensesData
    },
  })

  const decide = useMutation({
    mutationFn: async ({ orgId: oId, id, action }: { orgId: number; id: number; action: 'APPROVE' | 'REJECT' }) => {
      await api.post(`/group/expenses/${oId}/${id}/decision`, { action })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['group-expenses'] })
      await qc.invalidateQueries({ queryKey: ['group-overview'] })
    },
  })

  const d = q.data
  const factories = d?.factories || []
  const items = d?.items || []
  const showFactoryCol = orgId === 'all'

  return (
    <PageLayout
      title="Expenses & approvals"
      description="Review and approve expenses across all sub-factories."
    >
      <div className="space-y-3">
        {/* Factory selector buttons */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setOrgId('all')}
            className={cn('rounded-lg border px-3 py-1.5 text-xs font-semibold transition', orgId === 'all' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
          >
            All factories
          </button>
          {factories.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setOrgId(String(f.id))}
              className={cn('rounded-lg border px-3 py-1.5 text-xs font-semibold transition', orgId === String(f.id) ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
            >
              {f.name}
            </button>
          ))}
        </div>

        {/* Compact KPIs */}
        {d && (
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Pending ({d.totals.pendingCount})</p>
              <p className="text-sm font-bold tabular-nums text-amber-700">
                {formatMoney(d.totals.pendingAmount, 'NGN', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Approved / Paid</p>
              <p className="text-sm font-bold tabular-nums text-emerald-700">
                {formatMoney(d.totals.approvedAmount, 'NGN', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</p>
              <p className="text-sm font-bold tabular-nums text-slate-900">
                {formatMoney(d.totals.totalAmount, 'NGN', { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>
        )}

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'PENDING' | 'ALL')}>
          <TabsList className="grid h-9 w-full max-w-xs grid-cols-2">
            <TabsTrigger value="PENDING" className="text-xs">Pending queue</TabsTrigger>
            <TabsTrigger value="ALL" className="text-xs">All expenses</TabsTrigger>
          </TabsList>
        </Tabs>

        {q.isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => <div key={n} className="h-14 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />)}
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
            {tab === 'PENDING' ? 'No expenses waiting for approval.' : 'No expenses recorded yet.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {items.map((item) => (
              <div key={`${item.organizationId}-${item.id}`} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900">{item.description}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', statusBadge(item.status))}>
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {showFactoryCol ? `${item.factoryName} · ` : ''}
                    {item.category} · {item.expenseNumber} · {formatBusinessDate(item.businessDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold tabular-nums text-slate-900">
                    {formatMoney(item.amount, 'NGN', { maximumFractionDigits: 0 })}
                  </span>
                  {item.status === 'PENDING' && (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        className="h-7 gap-1 px-2 text-[11px]"
                        disabled={decide.isPending}
                        onClick={() => decide.mutate({ orgId: item.organizationId, id: item.id, action: 'APPROVE' })}
                      >
                        <Check className="size-3" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 border-red-200 px-2 text-[11px] text-red-600 hover:bg-red-50"
                        disabled={decide.isPending}
                        onClick={() => decide.mutate({ orgId: item.organizationId, id: item.id, action: 'REJECT' })}
                      >
                        <X className="size-3" />
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageLayout>
  )
}
