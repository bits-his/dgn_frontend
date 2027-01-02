import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'

type EmployeeOption = {
  id: number
  firstname: string
  lastname: string
  employeeCode: string
  enrolled?: boolean
}

export function AttendanceDeviceDetailPage() {
  const { id } = useParams()
  const user = useAuthStore((s) => s.user)
  const canManage = hasPermission(user, 'labour.manage')
  const qc = useQueryClient()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [token, setToken] = useState('')
  const [employeeId, setEmployeeId] = useState('')
  const [deviceUserId, setDeviceUserId] = useState('')
  const [scanUserId, setScanUserId] = useState('')
  const [scanAt, setScanAt] = useState('')

  const detailQuery = useQuery({
    queryKey: ['attendance-device', id],
    refetchInterval: 4000,
    queryFn: async () => {
      const { data } = await api.get(`/attendance-devices/${id}`)
      return data.data as {
        device: Record<string, unknown> & {
          name: string
          serialNumber: string
          commMode: string
          enabled: boolean
          hardwareVerified: boolean
          connectionStatus: string
          firmwareVersion: string | null
          ipAddress: string | null
          lastSeenAt: string | null
          lastSyncAt: string | null
          lastError: string | null
          enrollment: { remoteEnrollment: boolean; reason: string }
        }
        users: Array<{
          id: number
          employeeId: number
          deviceUserId: string
          enrollmentStatus: string
          isActive: boolean
          employeeName: string
          employeeCode: string
        }>
        logs: Array<{ id: number; level: string; action: string; message: string; createdAt: string }>
        syncs: Array<{ id: number; status: string; trigger: string; startedAt: string; errorMessage?: string | null; eventsProcessed: number }>
        events: Array<{
          id: number
          deviceUserId: string
          employeeName?: string | null
          deviceTimestamp: string
          processingStatus: string
          errorMessage?: string | null
          eventRef: string
        }>
      }
    },
  })

  const deviceUsersQuery = useQuery({
    queryKey: ['attendance-device-users', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/attendance-devices/${id}/device-users`)
      return data.data as {
        live: boolean
        users: Array<{
          uid: number | null
          deviceUserId: string
          name: string
          mapped: boolean
          mappingId: number | null
          employeeName: string | null
          employeeCode: string | null
        }>
      }
    },
  })

  const employeesQuery = useQuery({
    queryKey: ['labour-employees-active'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      return (data.data || data || []) as EmployeeOption[]
    },
  })

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['attendance-device', id] })
    await qc.invalidateQueries({ queryKey: ['attendance-device-users', id] })
    await qc.invalidateQueries({ queryKey: ['attendance-device-dashboard'] })
    await qc.invalidateQueries({ queryKey: ['labour-employees'] })
  }

  const run = useMutation({
    mutationFn: async (action: () => Promise<string>) => action(),
    onSuccess: async (text) => {
      setError('')
      setMessage(text)
      await refresh()
    },
    onError: (err: unknown) => {
      const payload = (err as { response?: { data?: { err?: string } } })?.response?.data
      setMessage('')
      setError(payload?.err || 'Request failed')
    },
  })

  const detail = detailQuery.data
  const device = detail?.device

  return (
    <PageLayout
      title={device?.name || 'Attendance device'}
      description="Map employees, review scans, and keep credentials off this screen."
      back
      backTo="/settings/attendance-devices"
    >
      {!device ? (
        <p className="text-sm text-slate-500">Loading device…</p>
      ) : (
        <div className="space-y-5">
          {message ? <p className="text-sm text-teal-800">{message}</p> : null}
          {error ? <p className="text-sm text-red-700">{error}</p> : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Info label="Serial" value={device.serialNumber} />
            <Info label="Mode" value={String(device.commMode)} />
            <Info label="Status" value={device.enabled ? String(device.connectionStatus) : 'DISABLED'} />
            <Info label="Firmware" value={device.firmwareVersion || 'Not recorded'} />
            <Info label="LAN IP" value={device.ipAddress || '—'} />
            <Info label="Last seen" value={device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString() : '—'} />
            <Info label="Last sync" value={device.lastSyncAt ? new Date(device.lastSyncAt).toLocaleString() : '—'} />
            <Info label="Hardware verified" value={device.hardwareVerified ? 'Yes' : 'No'} />
          </div>

          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            {device.enrollment?.reason}
          </p>
          {device.lastError ? <p className="text-sm text-red-700">{device.lastError}</p> : null}

          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() =>
                  run.mutate(async () => {
                    const { data } = await api.post(`/attendance-devices/${id}/diagnose`)
                    return data.data?.message || 'Diagnostic finished'
                  })
                }
              >
                Diagnose
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  run.mutate(async () => {
                    await api.post(`/attendance-devices/${id}/sync`)
                    return 'Synchronisation finished'
                  })
                }
              >
                Synchronise
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  run.mutate(async () => {
                    await api.patch(`/attendance-devices/${id}`, { enabled: !device.enabled })
                    return device.enabled ? 'Device disabled' : 'Device enabled'
                  })
                }
              >
                {device.enabled ? 'Disable' : 'Enable'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  run.mutate(async () => {
                    const { data } = await api.post(`/attendance-devices/${id}/rotate-token`)
                    setToken(data.data?.agentToken || '')
                    return 'Agent token rotated. Copy it now.'
                  })
                }
              >
                Rotate agent token
              </Button>
            </div>
          ) : null}
          {token ? <p className="rounded-lg bg-slate-900 p-3 font-mono text-xs text-white">Agent token: {token}</p> : null}

          {canManage ? (
            <form
              className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault()
                run.mutate(async () => {
                  await api.post(`/attendance-devices/${id}/users`, {
                    employeeId: Number(employeeId),
                    deviceUserId,
                  })
                  setDeviceUserId('')
                  return 'Employee mapped. Use Register fingerprint to create the user on the SF300 and start capture.'
                })
              }}
            >
              <div className="space-y-1">
                <Label>Employee</Label>
                <Select value={employeeId} onValueChange={setEmployeeId}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Select employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {(employeesQuery.data || []).map((row) => (
                      <SelectItem key={row.id} value={String(row.id)}>
                        {row.firstname} {row.lastname} · {row.employeeCode}
                        {row.enrolled ? ' · Enrolled' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pin">Device user ID</Label>
                <Input id="pin" value={deviceUserId} onChange={(e) => setDeviceUserId(e.target.value)} required />
              </div>
              <div className="flex items-end">
                <Button type="submit">Map employee</Button>
              </div>
            </form>
          ) : null}

          {canManage && device.commMode === 'SIMULATED' ? (
            <form
              className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault()
                run.mutate(async () => {
                  await api.post(`/attendance-devices/${id}/simulate-scan`, {
                    deviceUserId: scanUserId,
                    deviceTimestamp: scanAt ? new Date(scanAt).toISOString() : new Date().toISOString(),
                  })
                  return 'Simulated scan ingested'
                })
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="scan-user">Test device user ID</Label>
                <Input id="scan-user" value={scanUserId} onChange={(e) => setScanUserId(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="scan-at">Device timestamp</Label>
                <Input id="scan-at" type="datetime-local" value={scanAt} onChange={(e) => setScanAt(e.target.value)} />
              </div>
              <div className="flex items-end">
                <Button type="submit">Send test scan</Button>
              </div>
            </form>
          ) : null}

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold">Employee mapping</h2>
            <div className="mt-3 space-y-2">
              {(detail?.users || []).map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
                  <div>
                    <div className="font-medium">
                      {row.employeeName} · PIN {row.deviceUserId}
                    </div>
                    <div className="text-xs text-slate-500">
                      {row.employeeCode} ·{' '}
                      {row.enrollmentStatus === 'ENROLLED' || row.enrollmentStatus === 'ENROLLED_ON_DEVICE'
                        ? 'Already enrolled'
                        : row.enrollmentStatus === 'USER_ON_DEVICE'
                          ? 'Fingerprint pending'
                          : row.enrollmentStatus}{' '}
                      · {row.isActive ? 'Active' : 'Inactive'}
                    </div>
                  </div>
                  {canManage && row.isActive ? (
                    <div className="flex flex-wrap gap-2">
                      {row.enrollmentStatus === 'ENROLLED' || row.enrollmentStatus === 'ENROLLED_ON_DEVICE' ? (
                        <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800">
                          Already enrolled
                        </span>
                      ) : null}
                      <Button
                        size="sm"
                        variant={
                          row.enrollmentStatus === 'ENROLLED' || row.enrollmentStatus === 'ENROLLED_ON_DEVICE'
                            ? 'outline'
                            : 'default'
                        }
                        onClick={() =>
                          run.mutate(async () => {
                            const enrolled = row.enrollmentStatus === 'ENROLLED' || row.enrollmentStatus === 'ENROLLED_ON_DEVICE'
                            if (enrolled && !window.confirm('Replace the fingerprint already enrolled for this employee?')) {
                              return 'Replacement cancelled'
                            }
                            const { data } = await api.post(
                              `/attendance-devices/employees/${row.employeeId}/register-fingerprint`,
                              { deviceId: Number(id), replace: enrolled },
                              { timeout: 60000 },
                            )
                            return data.data?.message || 'Registration finished'
                          })
                        }
                      >
                        {row.enrollmentStatus === 'ENROLLED' || row.enrollmentStatus === 'ENROLLED_ON_DEVICE'
                          ? 'Replace'
                          : row.enrollmentStatus === 'USER_ON_DEVICE'
                            ? 'Retry fingerprint'
                            : 'Register fingerprint'}
                      </Button>
                      {row.enrollmentStatus === 'ENROLLED' || row.enrollmentStatus === 'ENROLLED_ON_DEVICE' ? null : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          run.mutate(async () => {
                            await api.post(`/attendance-devices/${id}/users/${row.id}/enrolled`)
                            return 'Recorded on-device enrollment'
                          })
                        }
                      >
                        Mark enrolled
                      </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          run.mutate(async () => {
                            if (!window.confirm(`Delete ${row.employeeName} from the SF300? The user and fingerprint will be removed from the terminal. Attendance history is kept.`)) {
                              return 'Delete cancelled'
                            }
                            const { data } = await api.delete(`/attendance-devices/${id}/users/${row.id}`)
                            return data.data?.message || 'User deleted from the SF300. Attendance history kept.'
                          })
                        }
                      >
                        Delete from device
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
              {!detail?.users?.length ? <p className="text-sm text-slate-500">No employees mapped yet.</p> : null}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Users on the SF300</h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  run.mutate(async () => {
                    await qc.invalidateQueries({ queryKey: ['attendance-device-users', id] })
                    return 'Device user list refreshed'
                  })
                }
              >
                Refresh users
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              {deviceUsersQuery.isLoading ? <p className="text-sm text-slate-500">Reading users from the terminal…</p> : null}
              {deviceUsersQuery.isError ? (
                <p className="text-sm text-red-700">Could not read users from the SF300. Check that this computer is on the factory LAN.</p>
              ) : null}
              {(deviceUsersQuery.data?.users || []).map((row) => (
                <div key={`${row.uid}-${row.deviceUserId}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
                  <div>
                    <div className="font-medium">
                      PIN {row.deviceUserId}
                      {row.name ? ` · ${row.name}` : ''}
                    </div>
                    <div className="text-xs text-slate-500">
                      {row.mapped
                        ? `Mapped to ${row.employeeName || 'an employee'}${row.employeeCode ? ` · ${row.employeeCode}` : ''}`
                        : 'Not mapped in Factory Manager'}
                    </div>
                  </div>
                  {canManage ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run.mutate(async () => {
                          const label = row.employeeName || row.name || `user ${row.deviceUserId}`
                          if (!window.confirm(`Delete ${label} from the SF300? The user and fingerprint will be removed from the terminal. Attendance history is kept.`)) {
                            return 'Delete cancelled'
                          }
                          const { data } = await api.delete(`/attendance-devices/${id}/device-users/${encodeURIComponent(row.deviceUserId)}`)
                          return data.data?.message || 'User deleted from the SF300.'
                        })
                      }
                    >
                      Delete from device
                    </Button>
                  ) : null}
                </div>
              ))}
              {!deviceUsersQuery.isLoading && !deviceUsersQuery.data?.users?.length ? (
                <p className="text-sm text-slate-500">No users are stored on this terminal.</p>
              ) : null}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold">Scan history</h2>
            <div className="mt-3 space-y-2 text-sm">
              {(detail?.events || []).map((row) => (
                <div key={row.id} className="border-b border-slate-100 py-2">
                  <div className="font-medium">{row.employeeName || `User ${row.deviceUserId}`}</div>
                  <div className="text-xs text-slate-500">
                    {new Date(row.deviceTimestamp).toLocaleString()} · {row.processingStatus} · {row.eventRef}
                    {row.errorMessage ? ` · ${row.errorMessage}` : ''}
                  </div>
                  {canManage && row.processingStatus !== 'PROCESSED' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-1"
                      onClick={() =>
                        run.mutate(async () => {
                          await api.post(`/attendance-devices/events/${row.id}/retry`)
                          return 'Retry finished'
                        })
                      }
                    >
                      Retry
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold">Synchronisation history</h2>
              <div className="mt-3 space-y-2 text-sm">
                {(detail?.syncs || []).map((row) => (
                  <div key={row.id} className="border-b border-slate-100 py-2">
                    {row.status} · {row.trigger} · {row.eventsProcessed} processed
                    <div className="text-xs text-slate-500">
                      {new Date(row.startedAt).toLocaleString()}
                      {row.errorMessage ? ` · ${row.errorMessage}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold">Diagnostic logs</h2>
              <div className="mt-3 space-y-2 text-sm">
                {(detail?.logs || []).map((row) => (
                  <div key={row.id} className="border-b border-slate-100 py-2">
                    {row.level} · {row.action}
                    <div className="text-xs text-slate-500">
                      {row.message} · {new Date(row.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </PageLayout>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-medium text-slate-900">{value}</div>
    </div>
  )
}
