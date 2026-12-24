import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MenuGrantPicker } from './MenuGrantPicker'
import { type PlanRow } from './types'

export function PlatformPlanEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [plan, setPlan] = useState<PlanRow | null>(null)
  const [error, setError] = useState('')

  const plans = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => {
      const { data } = await api.get('/platform/plans')
      return data.data as PlanRow[]
    },
  })

  useEffect(() => {
    const found = (plans.data || []).find((row) => String(row.id) === id)
    if (found) setPlan(found)
  }, [plans.data, id])

  const save = useMutation({
    mutationFn: async () => {
      if (!plan) return
      await api.patch(`/platform/plans/${plan.id}`, plan)
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platform-plans'] })
      await qc.invalidateQueries({ queryKey: ['platform-factories'] })
      navigate('/platform/billing/plans')
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not save plan.')
    },
  })

  return (
    <PageLayout back backTo="/platform/billing/plans" backLabel="Plans" title={plan ? `Edit ${plan.name}` : 'Plan'}>
      {plans.isLoading || !plan ? (
        <p className="py-6 text-sm text-zinc-500">{plans.isLoading ? 'Loading…' : 'Plan not found.'}</p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            setError('')
            if (!plan.name.trim() || Number(plan.price) < 0) {
              setError('Enter a plan name and a price of zero or more.')
              return
            }
            save.mutate()
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1">
              <Label className="text-xs font-medium">Name</Label>
              <Input value={plan.name} onChange={(e) => setPlan({ ...plan, name: e.target.value })} />
            </label>
            <label className="block space-y-1">
              <Label className="text-xs font-medium">Price</Label>
              <Input
                type="number"
                min={0}
                value={String(plan.price)}
                onChange={(e) => setPlan({ ...plan, price: Number(e.target.value) })}
              />
            </label>
            <label className="block space-y-1">
              <Label className="text-xs font-medium">Interval</Label>
              <Select value={plan.interval} onValueChange={(interval) => setPlan({ ...plan, interval })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MONTHLY">Monthly</SelectItem>
                  <SelectItem value="YEARLY">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="flex items-end gap-2 pb-1 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={plan.isActive}
                onChange={(e) => setPlan({ ...plan, isActive: e.target.checked })}
              />
              Available for new factories
            </label>
            <label className="block space-y-1 sm:col-span-2 lg:col-span-4">
              <Label className="text-xs font-medium">Description</Label>
              <textarea
                className="min-h-16 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-sm"
                value={plan.description || ''}
                onChange={(e) => setPlan({ ...plan, description: e.target.value })}
              />
            </label>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-sm font-semibold">Pages included</h2>
              <p className="text-xs text-zinc-500">A factory on this plan can only receive these pages.</p>
            </div>
            <MenuGrantPicker value={plan.menuAccess} onChange={(menuAccess) => setPlan({ ...plan, menuAccess })} />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save plan'}
            </Button>
            <Button type="button" variant="outline" onClick={() => navigate('/platform/billing/plans')}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </PageLayout>
  )
}
