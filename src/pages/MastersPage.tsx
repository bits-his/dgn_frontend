import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Clock, Moon, Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import CustomTable1 from '@/components/CustomTable1'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { WorkTargetsPage } from '@/pages/WorkTargetsPage'

type MasterItem = {
  id: number
  code?: string
  name: string
  hex?: string | null
  sortOrder?: number
  startTime?: string | null
  endTime?: string | null
  isActive?: boolean
}

type TabKey = 'colors' | 'shifts' | 'targets'

const TABS: Array<{ key: 'colors' | 'shifts'; label: string; singular: string; path: string }> = [
  { key: 'colors', label: 'Colors', singular: 'Color', path: '/masters/colors' },
  { key: 'shifts', label: 'Shifts', singular: 'Shift', path: '/masters/shifts' },
]

function isOvernightShift(startTime?: string | null, endTime?: string | null): boolean {
  if (!startTime || !endTime) return false
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return false
  return eh * 60 + em < sh * 60 + sm
}

function calculateShiftMinutes(startTime?: string | null, endTime?: string | null): number {
  if (!startTime || !endTime) return 0
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return 0
  let diff = eh * 60 + em - (sh * 60 + sm)
  if (diff < 0) diff += 24 * 60
  return diff
}

function formatShiftHours(startTime?: string | null, endTime?: string | null): string {
  const mins = calculateShiftMinutes(startTime, endTime)
  if (!mins) return '—'
  const hrs = mins / 60
  return Number.isInteger(hrs) ? `${hrs} hrs` : `${hrs.toFixed(1)} hrs`
}

function swatchStyle(item: Pick<MasterItem, 'code' | 'hex'>): React.CSSProperties {
  if (item.code === 'MULTICOLOR') {
    return { background: 'linear-gradient(135deg, #f87171, #4ade80, #60a5fa)' }
  }
  if (item.code === 'MIXED') {
    return { background: 'linear-gradient(135deg, #d4d4d8, #52525b)' }
  }
  return { backgroundColor: item.hex || '#94a3b8' }
}

export function MastersPage() {
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const [tab, setTab] = useState<TabKey>('colors')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<MasterItem | null>(null)
  const [deletingItem, setDeletingItem] = useState<MasterItem | null>(null)

  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [hex, setHex] = useState('#2563eb')
  const [startTime, setStartTime] = useState('07:00')
  const [endTime, setEndTime] = useState('19:00')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const active = TABS.find((t) => t.key === tab) || TABS[0]

  const rows = useQuery({
    queryKey: ['masters', tab],
    enabled: tab !== 'targets',
    queryFn: async () => (await api.get(active.path)).data.data as MasterItem[],
  })

  const invalidateMaster = async (targetTab: 'colors' | 'shifts') => {
    await qc.invalidateQueries({ queryKey: ['masters', targetTab] })
    if (targetTab === 'shifts') {
      await qc.invalidateQueries({ queryKey: ['shifts'] })
    }
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      if (tab === 'targets') return
      const payload =
        tab === 'colors'
          ? {
              name: name.trim(),
              code: code.trim() || undefined,
              hex,
            }
          : {
              code: code.trim().toUpperCase(),
              name: name.trim(),
              startTime: startTime || '07:00',
              endTime: endTime || '19:00',
              isActive: true,
            }
      await api.post(active.path, payload)
    },
    onSuccess: async () => {
      if (tab === 'targets') return
      setMessage(`Added ${active.singular.toLowerCase()}`)
      setError('')
      setIsAddOpen(false)
      setCode('')
      setName('')
      setHex('#2563eb')
      setStartTime('07:00')
      setEndTime('19:00')
      await invalidateMaster(tab)
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { err?: string; msg?: string } }; message?: string }
      setError(
        axiosErr.response?.data?.err ||
          axiosErr.response?.data?.msg ||
          axiosErr.message ||
          `Failed to save ${active.singular.toLowerCase()}`,
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (item: MasterItem) => {
      if (tab === 'targets') return
      await api.delete(`${active.path}/${item.id}`)
    },
    onSuccess: async () => {
      if (tab === 'targets') return
      setMessage(`${active.singular} deleted`)
      setError('')
      setDeletingItem(null)
      await invalidateMaster(tab)
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { err?: string; msg?: string } }; message?: string }
      setError(
        axiosErr.response?.data?.err ||
          axiosErr.response?.data?.msg ||
          axiosErr.message ||
          `Failed to delete ${active.singular.toLowerCase()}`,
      )
    },
  })

  useEffect(() => {
    if (!message && !error) return
    const t = window.setTimeout(() => {
      setMessage('')
      setError('')
    }, 4000)
    return () => window.clearTimeout(t)
  }, [message, error])

  const colorColumns = useMemo<ColumnDef<MasterItem>[]>(
    () => [
      {
        id: 'color',
        header: 'Color',
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block size-5 shrink-0 rounded-md border border-black/15 shadow-xs"
              style={swatchStyle(row.original)}
            />
            <span className="text-xs font-semibold text-zinc-900">{row.original.name}</span>
          </div>
        ),
      },
      {
        id: 'code',
        header: 'Code',
        cell: ({ row }) => (
          <span className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
            {row.original.code || '—'}
          </span>
        ),
      },
      {
        id: 'hex',
        header: 'Swatch',
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-zinc-500">
            {row.original.code === 'MULTICOLOR' || row.original.code === 'MIXED'
              ? 'Multi'
              : row.original.hex || '#94a3b8'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2.5 text-xs font-medium text-zinc-700 hover:text-zinc-900"
              onClick={() => setEditingItem(row.original)}
            >
              <Pencil className="size-3" />
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 border-red-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setDeletingItem(row.original)}
            >
              <Trash2 className="size-3" />
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  const shiftColumns = useMemo<ColumnDef<MasterItem>[]>(
    () => [
      {
        id: 'shift',
        header: 'Shift',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-zinc-900">{row.original.name}</span>
            {row.original.code ? (
              <span className="inline-flex rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-600">
                {row.original.code}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'hours',
        header: 'Schedule',
        cell: ({ row }) => {
          const start = row.original.startTime || '—'
          const end = row.original.endTime || '—'
          const overnight = isOvernightShift(row.original.startTime, row.original.endTime)
          const duration = formatShiftHours(row.original.startTime, row.original.endTime)
          return (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-800">
                <Clock className="size-3 text-zinc-400" />
                {start} → {end}
              </span>
              <span className="inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-700">
                {duration}
              </span>
              {overnight ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                  <Moon className="size-2.5" />
                  Overnight
                </span>
              ) : null}
            </div>
          )
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2.5 text-xs font-medium text-zinc-700 hover:text-zinc-900"
              onClick={() => setEditingItem(row.original)}
            >
              <Pencil className="size-3" />
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 border-red-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setDeletingItem(row.original)}
            >
              <Trash2 className="size-3" />
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  const columns = tab === 'shifts' ? shiftColumns : colorColumns
  const showTargets = Boolean(user?.organization?.enableWorkTargets)

  return (
    <PageLayout
      title="Masters"
      description="Manage factory color grades and working shifts"
      actions={
        tab !== 'targets' ? (
          <Button
            size="sm"
            className="h-8 gap-1.5 px-3 text-xs font-semibold"
            onClick={() => {
              setCode('')
              setName('')
              setHex('#2563eb')
              setStartTime('07:00')
              setEndTime('19:00')
              setError('')
              setIsAddOpen(true)
            }}
          >
            <Plus className="size-3.5 shrink-0" />
            Add {active.singular}
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {message || error ? (
          <div
            className={`rounded-xl border p-3 text-xs font-medium ${
              error
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {error || message}
          </div>
        ) : null}

        <Tabs
          value={tab}
          onValueChange={(val) => {
            setTab(val as TabKey)
            setMessage('')
            setError('')
          }}
          className="w-full space-y-4"
        >
          <TabsList
            className={`grid h-auto w-full gap-1 rounded-xl bg-zinc-100/90 p-1 ${
              showTargets ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {TABS.map((t) => (
              <TabsTrigger
                key={t.key}
                value={t.key}
                className="rounded-lg px-3 py-2 text-center text-xs font-semibold text-zinc-600 transition-all data-[state=active]:bg-white data-[state=active]:text-zinc-900 data-[state=active]:shadow-xs"
              >
                {t.label}
              </TabsTrigger>
            ))}
            {showTargets ? (
              <TabsTrigger
                value="targets"
                className="rounded-lg px-3 py-2 text-center text-xs font-semibold text-zinc-600 transition-all data-[state=active]:bg-white data-[state=active]:text-zinc-900 data-[state=active]:shadow-xs"
              >
                Targets &amp; bonuses
              </TabsTrigger>
            ) : null}
          </TabsList>

          {TABS.map((t) => (
            <TabsContent key={t.key} value={t.key} className="mt-0">
              <CustomTable1
                data={rows.data || []}
                columns={columns}
                loading={rows.isLoading}
                card
              />
            </TabsContent>
          ))}
          {showTargets ? (
            <TabsContent value="targets" className="mt-0">
              <WorkTargetsPage embedded />
            </TabsContent>
          ) : null}
        </Tabs>
      </div>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => {
          if (!open) setDeletingItem(null)
        }}
        title={`Delete ${active.singular.toLowerCase()}`}
        description={
          deletingItem
            ? tab === 'shifts'
              ? `Remove "${deletingItem.name}" from active shifts? Past attendance records will be kept.`
              : `Remove "${deletingItem.name}" from the color picker? Existing batches will keep their saved color.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deletingItem) deleteMutation.mutate(deletingItem)
        }}
      />

      {/* Add Modal */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add {active.singular}</DialogTitle>
            <DialogDescription>
              {tab === 'colors'
                ? 'This color will appear in Crushing, Washing, Recycling, and all batch forms.'
                : 'Define a working shift and its start/end time.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              createMutation.mutate()
            }}
            className="space-y-3.5"
          >
            {tab === 'colors' ? (
              <>
                <div className="space-y-1">
                  <Label htmlFor="color-name" className="text-xs font-semibold">
                    Name <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="color-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Cream, Bottle Green"
                    required
                    className="h-8 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="color-code" className="text-xs font-semibold">
                      Code (optional)
                    </Label>
                    <Input
                      id="color-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Auto from name"
                      className="h-8 font-mono text-xs uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="color-hex" className="text-xs font-semibold">
                      Swatch
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        id="color-hex"
                        type="color"
                        value={hex}
                        onChange={(e) => setHex(e.target.value)}
                        className="h-8 w-10 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
                      />
                      <Input
                        value={hex}
                        onChange={(e) => setHex(e.target.value)}
                        className="h-8 font-mono text-xs"
                        placeholder="#2563eb"
                      />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="shift-code" className="text-xs font-semibold">
                      Code <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="shift-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="e.g. DAY, NIGHT"
                      required
                      className="h-8 font-mono text-xs uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="shift-name" className="text-xs font-semibold">
                      Name <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="shift-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Day shift"
                      required
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="shift-start" className="text-xs font-semibold">
                      Start time <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="shift-start"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required
                      className="h-8 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="shift-end" className="text-xs font-semibold">
                      End time <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="shift-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      required
                      className="h-8 font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs">
                  <span className="text-zinc-600">
                    {isOvernightShift(startTime, endTime) ? 'Overnight shift' : 'Shift duration'}
                  </span>
                  <span className="font-semibold tabular-nums text-zinc-900">
                    {formatShiftHours(startTime, endTime)}
                  </span>
                </div>
              </>
            )}

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving…' : `Save ${active.singular.toLowerCase()}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Modal */}
      {editingItem && tab !== 'targets' ? (
        <EditMasterDialog
          item={editingItem}
          tab={tab}
          path={active.path}
          singular={active.singular}
          onClose={() => setEditingItem(null)}
          onSaved={async () => {
            setEditingItem(null)
            setMessage(`${active.singular} updated`)
            await invalidateMaster(tab)
          }}
        />
      ) : null}
    </PageLayout>
  )
}

function EditMasterDialog({
  item,
  tab,
  path,
  singular,
  onClose,
  onSaved,
}: {
  item: MasterItem
  tab: 'colors' | 'shifts'
  path: string
  singular: string
  onClose: () => void
  onSaved: () => void
}) {
  const [code, setCode] = useState(item.code || '')
  const [name, setName] = useState(item.name || '')
  const [hex, setHex] = useState(item.hex || '#94a3b8')
  const [startTime, setStartTime] = useState(item.startTime || '07:00')
  const [endTime, setEndTime] = useState(item.endTime || '19:00')
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: async () => {
      const payload =
        tab === 'colors'
          ? { code: code.trim(), name: name.trim(), hex }
          : { code: code.trim().toUpperCase(), name: name.trim(), startTime, endTime }
      await api.patch(`${path}/${item.id}`, payload)
    },
    onSuccess: onSaved,
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { err?: string; msg?: string } }; message?: string }
      setError(
        axiosErr.response?.data?.err ||
          axiosErr.response?.data?.msg ||
          axiosErr.message ||
          `Failed to update ${singular.toLowerCase()}`,
      )
    },
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit {singular}</DialogTitle>
          <DialogDescription>Update details for {item.name}.</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            mutation.mutate()
          }}
          className="space-y-3.5"
        >
          {error ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          ) : null}

          {tab === 'colors' ? (
            <>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-8 text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Code</Label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="h-8 font-mono text-xs uppercase"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Swatch</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={hex}
                      onChange={(e) => setHex(e.target.value)}
                      className="h-8 w-10 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
                    />
                    <Input
                      value={hex}
                      onChange={(e) => setHex(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Code</Label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="h-8 font-mono text-xs uppercase"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-8 text-xs"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Start time</Label>
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="h-8 font-mono text-xs tabular-nums"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">End time</Label>
                  <Input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="h-8 font-mono text-xs tabular-nums"
                    required
                  />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs">
                <span className="text-zinc-600">
                  {isOvernightShift(startTime, endTime) ? 'Overnight shift' : 'Shift duration'}
                </span>
                <span className="font-semibold tabular-nums text-zinc-900">
                  {formatShiftHours(startTime, endTime)}
                </span>
              </div>
            </>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
