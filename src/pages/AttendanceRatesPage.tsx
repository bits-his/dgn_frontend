import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import CustomTable1 from '@/components/CustomTable1'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'

type Worker = {
  id: number
  employeeCode: string
  name: string
  roleType?: string | null
  designation?: string | null
  payType: string
  payRate: number
  overtimeRate: number
  isActive: boolean
}

const PAY_TYPES = [
  ['DAILY', 'Daily wage'],
  ['WEEKLY', 'Weekly wage'],
  ['BIWEEKLY', 'Bi-weekly wage'],
  ['MONTHLY', 'Monthly salary'],
  ['HOURLY', 'Per hour'],
  ['PIECE_RATE', 'Per piece'],
  ['PER_KG', 'Per kg'],
]

export function AttendanceRatesPage() {
  const user = useAuthStore((s) => s.user)
  const canManage = hasPermission(user, 'labour.manage')
  const qc = useQueryClient()
  const [draft, setDraft] = useState<Record<number, Partial<Worker>>>({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const workers = useQuery({
    queryKey: ['labour-employees'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'false' } })
      return (data.data as Worker[]).filter((row) => row.isActive)
    },
  })

  const value = (row: Worker, key: keyof Worker) => draft[row.id]?.[key] ?? row[key]

  const save = useMutation({
    mutationFn: async () => {
      const ids = Object.keys(draft).map(Number)
      for (const id of ids) {
        const row = (workers.data || []).find((item) => item.id === id)
        if (!row) continue
        await api.patch(`/labour/employees/${id}`, {
          payType: value(row, 'payType'),
          payRate: Number(value(row, 'payRate') || 0),
          overtimeRate: Number(value(row, 'overtimeRate') || 0),
        })
      }
    },
    onSuccess: async () => {
      setDraft({})
      setMessage('Pay rates saved.')
      // Attendance sheets and payroll previews read live employee rates —
      // refresh them too so the new rates show up immediately.
      await qc.invalidateQueries({ queryKey: ['labour-employees'] })
      await qc.invalidateQueries({ queryKey: ['attendance'] })
      await qc.invalidateQueries({ queryKey: ['labour-summary'] })
      await qc.invalidateQueries({ queryKey: ['staff-form-meta'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not save rates.')
    },
  })

  const columns = useMemo<ColumnDef<Worker>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Worker',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">{row.original.name}</p>
            <p className="text-xs text-zinc-500">{row.original.employeeCode}</p>
          </div>
        ),
      },
      {
        id: 'payType',
        header: 'Paid by',
        cell: ({ row }) => (
          <Select
            value={String(value(row.original, 'payType'))}
            onValueChange={(payType) => setDraft((prev) => ({ ...prev, [row.original.id]: { ...prev[row.original.id], payType } }))}
          >
            <SelectTrigger disabled={!canManage}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAY_TYPES.map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ),
      },
      {
        id: 'payRate',
        header: 'Rate',
        cell: ({ row }) => (
          <Input
            type="number"
            className="h-8 w-28 text-xs"
            disabled={!canManage}
            value={String(value(row.original, 'payRate') ?? '')}
            onChange={(e) => setDraft((prev) => ({ ...prev, [row.original.id]: { ...prev[row.original.id], payRate: Number(e.target.value) } }))}
          />
        ),
      },
      {
        id: 'overtimeRate',
        header: 'Overtime / hour',
        cell: ({ row }) => (
          <Input
            type="number"
            className="h-8 w-28 text-xs"
            disabled={!canManage}
            value={String(value(row.original, 'overtimeRate') ?? '')}
            onChange={(e) => setDraft((prev) => ({ ...prev, [row.original.id]: { ...prev[row.original.id], overtimeRate: Number(e.target.value) } }))}
          />
        ),
      },
    ],
    [canManage, draft, workers.data],
  )

  return (
    <PageLayout
      back
      backTo="/attendance"
      backLabel="Attendance"
      title="Pay rates"
      description="Set daily wage, monthly salary, and overtime for each worker. Payroll uses these rates with attendance."
      actions={
        canManage ? (
          <Button size="sm" disabled={save.isPending || Object.keys(draft).length === 0} onClick={() => { setError(''); setMessage(''); save.mutate() }}>
            {save.isPending ? 'Saving…' : 'Save rates'}
          </Button>
        ) : null
      }
    >
      {message && <p className="mb-3 text-xs text-emerald-800">{message}</p>}
      {error && <p className="mb-3 text-xs text-red-600">{error}</p>}
      <CustomTable1 data={workers.data || []} columns={columns} loading={workers.isLoading} card pagination={(workers.data || []).length > 25} />
    </PageLayout>
  )
}
