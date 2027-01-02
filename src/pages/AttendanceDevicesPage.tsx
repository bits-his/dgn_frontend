import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ScanLine } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'

type Device = {
  id: number
  name: string
  deviceUid: string
  serialNumber: string
  model: string
  firmwareVersion: string | null
  locationLabel: string | null
  ipAddress: string | null
  port: number | null
  commMode: string
  enabled: boolean
  hardwareVerified: boolean
  connectionStatus: string
  lastSeenAt: string | null
  lastSyncAt: string | null
  lastSyncStatus: string | null
  lastError: string | null
  fingerprintCapacity: number | null
  recordCapacity: number | null
}

type Dashboard = {
  registered: number
  online: number
  offline: number
  lastSyncAt: string | null
  totalTransactions: number
  failedEvents: number
  failedSyncs: number
  devices: Device[]
  hardwareNote: string
  discoveries?: Array<{ serialNumber: string; ipAddress: string | null; lastSeenAt: string }>
  adms?: { path: string; port: number }
  byDevice?: Array<{ deviceId: number; name: string; transactions: number; failed: number }>
  recentEvents: Array<{
    id: number
    deviceId?: number
    deviceName?: string
    employeeName?: string | null
    deviceUserId: string
    deviceTimestamp: string
    processingStatus: string
    errorMessage?: string | null
  }>
  mappings?: Array<{
    id: number
    deviceId: number
    deviceUserId: string
    employeeName: string | null
    employeeCode?: string | null
  }>
  unmappedUserIds?: string[]
  nextStep?: string
}

type EmployeeOption = {
  id: number
  firstname: string
  lastname: string
  employeeCode: string
  enrolled?: boolean
}

function statusClass(status: string, enabled: boolean) {
  if (!enabled) return 'bg-slate-200 text-slate-700'
  if (status === 'ONLINE') return 'bg-teal-700 text-white'
  if (status === 'OFFLINE') return 'bg-red-700 text-white'
  return 'bg-amber-100 text-amber-900'
}

export function AttendanceDevicesPage() {
  const user = useAuthStore((s) => s.user)
  const canManage = hasPermission(user, 'labour.manage')
  const qc = useQueryClient()
  const [error, setError] = useState('')
  const [createdToken, setCreatedToken] = useState('')
  const [correction, setCorrection] = useState({ attendanceId: '', reason: '', status: 'PRESENT' })
  const [mapEmployeeId, setMapEmployeeId] = useState('')
  const [mapUserId, setMapUserId] = useState('')
  const [mapMessage, setMapMessage] = useState('')
  const [form, setForm] = useState({
    name: '',
    deviceUid: '',
    serialNumber: '',
    model: 'SF300',
    firmwareVersion: '',
    locationLabel: '',
    ipAddress: '',
    port: '4370',
    commMode: 'ADMS',
    commPassword: '',
  })

  const correctionsQuery = useQuery({
    queryKey: ['attendance-corrections'],
    queryFn: async () => {
      const { data } = await api.get('/attendance-devices/corrections', { params: { status: 'PENDING' } })
      return (data.data || []) as Array<{
        id: number
        reason: string
        status: string
        employee?: { firstname: string; lastname: string; employeeCode: string }
      }>
    },
  })

  const dashboardQuery = useQuery({
    queryKey: ['attendance-device-dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/attendance-devices/dashboard')
      return data.data as Dashboard
    },
    refetchInterval: 4000,
  })

  const employeesQuery = useQuery({
    queryKey: ['labour-employees-active'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      return (data.data || data || []) as EmployeeOption[]
    },
    enabled: canManage,
  })

  const create = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/attendance-devices', {
        ...form,
        port: Number(form.port || 4370),
      })
      return data
    },
    onSuccess: async (payload) => {
      setCreatedToken(payload.data?.agentToken || '')
      setError('')
      setForm({
        name: '',
        deviceUid: '',
        serialNumber: '',
        model: 'SF300',
        firmwareVersion: '',
        locationLabel: '',
        ipAddress: '',
        port: '4370',
        commMode: 'ADMS',
        commPassword: '',
      })
      await qc.invalidateQueries({ queryKey: ['attendance-device-dashboard'] })
    },
    onError: (err: unknown) => {
      const message = (err as { response?: { data?: { err?: string; errors?: { name?: string } } } })?.response?.data
      setError(message?.err || message?.errors?.name || 'Could not register device')
    },
  })

  const dash = dashboardQuery.data
  const liveDevice = (dash?.devices || []).find((device) => device.connectionStatus === 'ONLINE' && device.enabled) || dash?.devices?.[0]
  const pendingUserId =
    mapUserId ||
    dash?.unmappedUserIds?.[0] ||
    dash?.recentEvents?.[0]?.deviceUserId ||
    dash?.mappings?.[0]?.deviceUserId ||
    ''
  const cards = useMemo(
    () => [
      { label: 'Registered devices', value: dash?.registered ?? '—' },
      { label: 'Online', value: dash?.online ?? '—' },
      { label: 'Offline', value: dash?.offline ?? '—' },
      { label: 'Transactions', value: dash?.totalTransactions ?? '—' },
      { label: 'Failed events', value: dash?.failedEvents ?? '—' },
      { label: 'Failed syncs', value: dash?.failedSyncs ?? '—' },
    ],
    [dash],
  )

  return (
    <PageLayout
      title="Attendance Devices"
      description="Register SF300 terminals, map employees, and collect ADMS punches pushed to this Factory Manager server."
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-teal-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-500">SF300 test</div>
              <div className="mt-1 text-lg font-semibold text-slate-900">
                {liveDevice?.connectionStatus === 'ONLINE' ? 'Device is connected' : 'Waiting for the SF300'}
              </div>
              <p className="mt-1 text-sm text-slate-600">{dash?.nextStep || dash?.hardwareNote}</p>
            </div>
            {liveDevice ? (
              <span className={`rounded-full px-2 py-0.5 text-xs ${statusClass(liveDevice.connectionStatus, liveDevice.enabled)}`}>
                {liveDevice.enabled ? liveDevice.connectionStatus : 'DISABLED'}
              </span>
            ) : null}
          </div>
          {liveDevice ? (
            <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
              <div>Serial {liveDevice.serialNumber}</div>
              <div>IP {liveDevice.ipAddress || '—'}</div>
              <div>Last seen {liveDevice.lastSeenAt ? new Date(liveDevice.lastSeenAt).toLocaleString() : '—'}</div>
              <div>Firmware {liveDevice.firmwareVersion || '—'}</div>
            </div>
          ) : null}
          <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>Keep this computer and the SF300 on the same Wi-Fi.</li>
            <li>On the SF300, set the date and time to today.</li>
            <li>Map the device user ID to an employee, then punch that finger.</li>
          </ol>
          {(dash?.mappings || []).length ? (
            <div className="mt-3 text-sm text-slate-700">
              Mapped: {(dash?.mappings || []).map((row) => `user ${row.deviceUserId} → ${row.employeeName}`).join(' · ')}
            </div>
          ) : null}
          {canManage && liveDevice ? (
            <form
              className="mt-4 grid gap-3 sm:grid-cols-3"
              onSubmit={async (e) => {
                e.preventDefault()
                try {
                  await api.post(`/attendance-devices/${liveDevice.id}/users`, {
                    employeeId: Number(mapEmployeeId),
                    deviceUserId: pendingUserId,
                  })
                  setMapMessage(`User ${pendingUserId} is mapped. Punch that finger on the SF300.`)
                  setError('')
                  await qc.invalidateQueries({ queryKey: ['attendance-device-dashboard'] })
                } catch (err: unknown) {
                  const payload = (err as { response?: { data?: { err?: string } } })?.response?.data
                  setMapMessage('')
                  setError(payload?.err || 'Could not map employee')
                }
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="easy-pin">Device user ID</Label>
                <Input
                  id="easy-pin"
                  value={pendingUserId}
                  onChange={(e) => setMapUserId(e.target.value)}
                  placeholder="Shown after a punch"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Employee</Label>
                <Select value={mapEmployeeId} onValueChange={setMapEmployeeId}>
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
              <div className="flex items-end">
                <Button type="submit" disabled={!mapEmployeeId || !pendingUserId}>
                  Map and wait for punch
                </Button>
              </div>
            </form>
          ) : null}
          {mapMessage ? <p className="mt-2 text-sm text-teal-800">{mapMessage}</p> : null}
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          This page refreshes by itself. After a finger punch, the scan appears under Recent scans.
        </div>

        {(dash?.discoveries || []).length ? (
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950">
            <div className="font-semibold">SF300 ADMS contact</div>
            {(dash?.discoveries || []).map((row) => (
              <div key={row.serialNumber}>
                Serial {row.serialNumber} · IP {row.ipAddress || '—'} · {new Date(row.lastSeenAt).toLocaleString()}
              </div>
            ))}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => (
            <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs uppercase tracking-wide text-slate-500">{card.label}</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">{card.value}</div>
            </div>
          ))}
        </div>
        <p className="text-sm text-slate-600">
          Last synchronisation: {dash?.lastSyncAt ? new Date(dash.lastSyncAt).toLocaleString() : 'None yet'}
        </p>

        {canManage ? (
          <form
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
            onSubmit={(e) => {
              e.preventDefault()
              create.mutate()
            }}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ScanLine className="size-4" />
              Register device
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="device-name">Name</Label>
                <Input id="device-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="device-uid">Unique ID</Label>
                <Input id="device-uid" value={form.deviceUid} onChange={(e) => setForm({ ...form, deviceUid: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="device-serial">Serial number</Label>
                <Input id="device-serial" value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="device-firmware">Firmware version</Label>
                <Input
                  id="device-firmware"
                  placeholder="Read from the terminal menu"
                  value={form.firmwareVersion}
                  onChange={(e) => setForm({ ...form, firmwareVersion: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="device-location">Location</Label>
                <Input id="device-location" value={form.locationLabel} onChange={(e) => setForm({ ...form, locationLabel: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Communication</Label>
                <Select value={form.commMode} onValueChange={(v) => setForm({ ...form, commMode: v })}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADMS">ADMS / Cloud Server push</SelectItem>
                    <SelectItem value="SIMULATED">Simulated / test</SelectItem>
                    <SelectItem value="LAN_AGENT">Factory LAN agent</SelectItem>
                    <SelectItem value="TCP_SDK">TCP/IP SDK (awaiting hardware check)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="device-ip">LAN IP address</Label>
                <Input id="device-ip" value={form.ipAddress} onChange={(e) => setForm({ ...form, ipAddress: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="device-port">Port</Label>
                <Input id="device-port" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="device-password">Device communication password</Label>
                <Input
                  id="device-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.commPassword}
                  onChange={(e) => setForm({ ...form, commPassword: e.target.value })}
                />
                <p className="text-xs text-slate-500">Stored encrypted. It is never returned to this screen.</p>
              </div>
            </div>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            {createdToken ? (
              <p className="rounded-lg bg-slate-900 p-3 font-mono text-xs text-white">
                Agent token (copy now): {createdToken}
              </p>
            ) : null}
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Saving…' : 'Register device'}
            </Button>
          </form>
        ) : null}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Device</th>
                <th className="px-3 py-2">Serial</th>
                <th className="px-3 py-2">Mode</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Last sync</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {(dash?.devices || []).map((device) => (
                <tr key={device.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">
                    <div className="font-medium text-slate-900">{device.name}</div>
                    <div className="text-xs text-slate-500">{device.locationLabel || device.deviceUid}</div>
                  </td>
                  <td className="px-3 py-2">{device.serialNumber}</td>
                  <td className="px-3 py-2">{device.commMode}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${statusClass(device.connectionStatus, device.enabled)}`}>
                      {device.enabled ? device.connectionStatus : 'DISABLED'}
                    </span>
                  </td>
                  <td className="px-3 py-2">{device.lastSyncAt ? new Date(device.lastSyncAt).toLocaleString() : '—'}</td>
                  <td className="px-3 py-2 text-right">
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/settings/attendance-devices/${device.id}`}>Open</Link>
                    </Button>
                  </td>
                </tr>
              ))}
              {!dash?.devices?.length ? (
                <tr>
                  <td className="px-3 py-6 text-slate-500" colSpan={6}>
                    No attendance devices registered yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent scans</h2>
          <div className="mt-3 space-y-2">
            {(dash?.recentEvents || []).map((event) => (
              <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
                <div>
                  <div className="font-medium">{event.employeeName || `User ${event.deviceUserId}`}</div>
                  <div className="text-xs text-slate-500">
                    {event.deviceName} · {new Date(event.deviceTimestamp).toLocaleString()}
                  </div>
                </div>
                <div className="text-xs text-slate-600">
                  {event.processingStatus}
                  {event.errorMessage ? ` · ${event.errorMessage}` : ''}
                </div>
              </div>
            ))}
            {!dash?.recentEvents?.length ? <p className="text-sm text-slate-500">No biometric scans recorded yet.</p> : null}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Attendance by device</h2>
          <div className="mt-3 space-y-2 text-sm">
            {(dash?.byDevice || []).map((row) => (
              <div key={row.deviceId} className="flex justify-between border-b border-slate-100 py-2">
                <span>{row.name}</span>
                <span className="text-slate-600">
                  {row.transactions} scans · {row.failed} failed
                </span>
              </div>
            ))}
            {!dash?.byDevice?.length ? <p className="text-slate-500">No device totals yet.</p> : null}
          </div>
        </div>

        {canManage ? (
          <form
            className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
            onSubmit={async (e) => {
              e.preventDefault()
              await api.post(`/attendance/${correction.attendanceId}/corrections`, {
                reason: correction.reason,
                status: correction.status,
              })
              setCorrection({ attendanceId: '', reason: '', status: 'PRESENT' })
              await qc.invalidateQueries({ queryKey: ['attendance-corrections'] })
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="corr-id">Attendance ID</Label>
              <Input id="corr-id" value={correction.attendanceId} onChange={(e) => setCorrection({ ...correction, attendanceId: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <Label>Corrected status</Label>
              <Select value={correction.status} onValueChange={(v) => setCorrection({ ...correction, status: v })}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PRESENT">Came</SelectItem>
                  <SelectItem value="HALF_DAY">Half day</SelectItem>
                  <SelectItem value="ABSENT">Absent</SelectItem>
                  <SelectItem value="LEAVE">Leave</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="corr-reason">Reason</Label>
              <Input id="corr-reason" value={correction.reason} onChange={(e) => setCorrection({ ...correction, reason: e.target.value })} required />
            </div>
            <Button type="submit">Request correction</Button>
          </form>
        ) : null}

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Pending attendance corrections</h2>
          <div className="mt-3 space-y-2 text-sm">
            {(correctionsQuery.data || []).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
                <div>
                  <div className="font-medium">
                    {row.employee ? `${row.employee.firstname} ${row.employee.lastname}` : `Correction ${row.id}`}
                  </div>
                  <div className="text-xs text-slate-500">{row.reason}</div>
                </div>
                {canManage ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={async () => {
                        await api.post(`/attendance-devices/corrections/${row.id}/decide`, { decision: 'APPROVE' })
                        await qc.invalidateQueries({ queryKey: ['attendance-corrections'] })
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await api.post(`/attendance-devices/corrections/${row.id}/decide`, { decision: 'REJECT' })
                        await qc.invalidateQueries({ queryKey: ['attendance-corrections'] })
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
            {!correctionsQuery.data?.length ? <p className="text-slate-500">No pending corrections.</p> : null}
          </div>
        </div>
      </div>
    </PageLayout>
  )
}
