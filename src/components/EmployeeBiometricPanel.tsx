import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Fingerprint } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'

export type CreateBiometricChoice = {
  register: boolean
  deviceId: number | null
}

type DeviceOption = {
  id: number
  name: string
  serialNumber?: string
  ipAddress?: string | null
  connectionStatus?: string
  enabled?: boolean
}

type BiometricStatus = {
  employeeId: number
  devices: DeviceOption[]
  mappings: Array<{
    id: number
    deviceId: number
    deviceName: string | null
    deviceUserId: string
    enrollmentStatus: string
    enrolledAt: string | null
    updatedAt: string | null
  }>
}

function isEnrolled(status?: string) {
  return status === 'ENROLLED' || status === 'ENROLLED_ON_DEVICE'
}

function statusLabel(status?: string) {
  if (isEnrolled(status)) return 'Already enrolled'
  if (status === 'USER_ON_DEVICE') return 'User created on SF300, fingerprint not confirmed'
  if (status === 'MAPPED') return 'Mapped, fingerprint not registered'
  return 'Not registered'
}

export function EmployeeBiometricPanel({
  employeeId,
  createChoice,
  onCreateChoiceChange,
}: {
  employeeId?: number | null
  createChoice?: CreateBiometricChoice
  onCreateChoiceChange?: (choice: CreateBiometricChoice) => void
}) {
  const user = useAuthStore((s) => s.user)
  const canManage = hasPermission(user, 'labour.manage')
  const qc = useQueryClient()
  const [deviceId, setDeviceId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(false)
  const creating = !employeeId

  const query = useQuery({
    queryKey: ['employee-biometric', employeeId],
    enabled: Boolean(employeeId),
    queryFn: async () => {
      const { data } = await api.get(`/attendance-devices/employees/${employeeId}/biometric`)
      return data.data as BiometricStatus
    },
  })

  const devicesQuery = useQuery({
    queryKey: ['attendance-devices'],
    enabled: creating,
    queryFn: async () => {
      const { data } = await api.get('/attendance-devices')
      return ((Array.isArray(data?.data) ? data.data : []) as DeviceOption[]).filter((device) => device.enabled !== false)
    },
  })

  const mapping = query.data?.mappings?.[0] || null
  const devices = creating ? devicesQuery.data || [] : query.data?.devices || []
  const selectedDeviceId = deviceId || String(createChoice?.deviceId || mapping?.deviceId || devices[0]?.id || '')
  const enrolled = isEnrolled(mapping?.enrollmentStatus)
  const loading = creating ? devicesQuery.isLoading : query.isLoading

  useEffect(() => {
    if (!creating || !onCreateChoiceChange || !selectedDeviceId) return
    const nextId = Number(selectedDeviceId)
    if (createChoice?.deviceId === nextId) return
    onCreateChoiceChange({
      register: createChoice?.register ?? true,
      deviceId: nextId,
    })
  }, [creating, createChoice?.deviceId, createChoice?.register, onCreateChoiceChange, selectedDeviceId])

  const removeFromDevice = useMutation({
    mutationFn: async () => {
      if (!mapping?.deviceId || !mapping.deviceUserId) {
        throw new Error('This employee is not on an SF300.')
      }
      const { data } = await api.delete(
        `/attendance-devices/${mapping.deviceId}/device-users/${encodeURIComponent(mapping.deviceUserId)}`,
      )
      return data.data as { message: string }
    },
    onSuccess: async (result) => {
      setError('')
      setMessage(result.message)
      await qc.invalidateQueries({ queryKey: ['employee-biometric', employeeId] })
      await qc.invalidateQueries({ queryKey: ['labour-employees'] })
    },
    onError: (err: unknown) => {
      const payload = (err as { response?: { data?: { err?: string } } })?.response?.data
      setMessage('')
      setError(payload?.err || (err as Error).message || 'Could not delete the user from the SF300.')
    },
  })

  const register = useMutation({
    mutationFn: async (replace: boolean) => {
      const { data } = await api.post(
        `/attendance-devices/employees/${employeeId}/register-fingerprint`,
        { deviceId: Number(selectedDeviceId), replace },
        { timeout: 60000 },
      )
      return data.data as { message: string; fingerprintSaved: boolean }
    },
    onMutate: (replace: boolean) => {
      setWaiting(true)
      setError('')
      setMessage(
        replace
          ? 'Replacing the fingerprint. Place the finger on the sensor when the terminal asks.'
          : 'Creating the employee on the SF300. Place the finger on the sensor when the terminal asks.',
      )
    },
    onSuccess: async (result) => {
      setWaiting(false)
      setMessage(result.message)
      await qc.invalidateQueries({ queryKey: ['employee-biometric', employeeId] })
      await qc.invalidateQueries({ queryKey: ['labour-employees'] })
    },
    onError: (err: unknown) => {
      setWaiting(false)
      const payload = (err as { response?: { data?: { err?: string } } })?.response?.data
      setMessage('')
      setError(payload?.err || 'Could not register the fingerprint.')
    },
  })

  if (!creating && !employeeId) return null

  return (
    <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
        <Fingerprint className="size-3.5 text-slate-700" />
        SF300 fingerprint
      </div>
      <p className="text-[11px] text-slate-600">
        {creating
          ? 'Save this person and Factory Manager can create them on the SF300 in the same step. They still place a finger on the terminal. A fingerprint is marked registered only after the device confirms it was saved.'
          : 'Factory Manager creates the employee on the terminal and starts capture. The person still places a finger on the SF300. A fingerprint is marked registered only after the device confirms it was saved.'}
      </p>
      {loading ? <p className="text-xs text-slate-500">Loading biometric status…</p> : null}
      {creating ? (
        canManage && devices.length ? (
          <div className="space-y-2">
            <label className="flex items-start gap-2 text-xs text-slate-800">
              <input
                type="checkbox"
                className="mt-0.5 size-3.5 accent-slate-900"
                checked={createChoice?.register ?? true}
                onChange={(event) =>
                  onCreateChoiceChange?.({
                    register: event.target.checked,
                    deviceId: selectedDeviceId ? Number(selectedDeviceId) : null,
                  })
                }
              />
              <span>Create this person on the SF300 and start fingerprint capture after saving.</span>
            </label>
            <div className="space-y-1">
              <Label className="text-[11px]">Attendance device</Label>
              <Select
                value={selectedDeviceId}
                onValueChange={(value) => {
                  setDeviceId(value)
                  onCreateChoiceChange?.({
                    register: createChoice?.register ?? true,
                    deviceId: Number(value),
                  })
                }}
              >
                <SelectTrigger className="h-8 w-56 text-xs">
                  <SelectValue placeholder="Select device" />
                </SelectTrigger>
                <SelectContent>
                  {devices.map((device) => (
                    <SelectItem key={device.id} value={String(device.id)} className="text-xs">
                      {device.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Status</div>
            <div className="font-medium text-slate-900">{statusLabel(mapping?.enrollmentStatus)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Device</div>
            <div className="font-medium text-slate-900">{mapping?.deviceName || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Device user ID</div>
            <div className="font-medium text-slate-900">{mapping?.deviceUserId || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Registered</div>
            <div className="font-medium text-slate-900">
              {enrolled && mapping?.enrolledAt ? new Date(mapping.enrolledAt).toLocaleString() : '—'}
            </div>
          </div>
        </div>
      )}
      {!creating && canManage && devices.length ? (
        <div className="flex flex-wrap items-end gap-2">
          {enrolled ? (
            <div className="rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-900">
              Already enrolled
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-[11px]">Attendance device</Label>
              <Select value={selectedDeviceId} onValueChange={setDeviceId}>
                <SelectTrigger className="h-8 w-56 text-xs">
                  <SelectValue placeholder="Select device" />
                </SelectTrigger>
                <SelectContent>
                  {devices.map((device) => (
                    <SelectItem key={device.id} value={String(device.id)} className="text-xs">
                      {device.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button
            type="button"
            size="sm"
            variant={enrolled ? 'outline' : 'default'}
            className="h-8 text-xs"
            disabled={!selectedDeviceId || register.isPending}
            onClick={() => {
              if (enrolled && !window.confirm('Replace the fingerprint already enrolled for this employee?')) return
              register.mutate(enrolled)
            }}
          >
            {register.isPending || waiting
              ? 'Waiting for finger…'
              : enrolled
                ? 'Replace'
                : mapping?.enrollmentStatus === 'USER_ON_DEVICE'
                  ? 'Retry fingerprint'
                  : 'Register fingerprint'}
          </Button>
          {mapping?.deviceUserId ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={removeFromDevice.isPending || register.isPending}
              onClick={() => {
                if (!window.confirm('Delete this user and fingerprint from the SF300? Attendance history is kept.')) return
                removeFromDevice.mutate()
              }}
            >
              {removeFromDevice.isPending ? 'Deleting…' : 'Delete from device'}
            </Button>
          ) : null}
        </div>
      ) : null}
      {!devices.length && !loading ? (
        <p className="text-xs text-slate-500">Add an SF300 under Settings → Attendance Devices first.</p>
      ) : null}
      {message ? <p className="text-xs text-teal-800">{message}</p> : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </section>
  )
}
