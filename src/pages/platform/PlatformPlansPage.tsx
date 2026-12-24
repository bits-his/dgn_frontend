import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { money, type PlanRow } from './types'

export function PlatformPlansPage() {
  const plans = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => {
      const { data } = await api.get('/platform/plans')
      return data.data as PlanRow[]
    },
  })

  return (
    <PageLayout back backTo="/platform/billing" backLabel="Billing" title="Plans">
      {plans.isError ? (
        <p className="py-4 text-sm text-red-600">Could not load plans.</p>
      ) : plans.isLoading ? (
        <p className="py-4 text-sm text-zinc-500">Loading…</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(plans.data || []).map((plan, index) => {
            const tones = [
              'border-sky-100 bg-sky-50/70 text-sky-950',
              'border-teal-100 bg-teal-50/70 text-teal-950',
              'border-amber-100 bg-amber-50/70 text-amber-950',
            ]
            return (
            <div key={plan.id} className={`rounded-lg border p-2 sm:p-3 ${tones[index % tones.length]}`}>
              <p className="text-sm font-semibold">{plan.name}</p>
              <p className="mt-1 text-xs tabular-nums sm:text-sm">{money(plan.price, plan.currency)}</p>
              <p className="mt-1 text-xs opacity-80">{plan.description || 'No description'}</p>
              <p className="mt-2 text-[11px] opacity-80">
                {plan.menuAccess.length} pages · {plan.isActive ? 'Available' : 'Hidden'}
              </p>
              <Button size="sm" variant="outline" className="mt-3" asChild>
                <Link to={`/platform/billing/plans/${plan.id}`}>Edit plan</Link>
              </Button>
            </div>
            )
          })}
        </div>
      )}
    </PageLayout>
  )
}
