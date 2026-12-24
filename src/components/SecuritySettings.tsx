import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { CheckCircle2, KeyRound, LogOut, ShieldCheck, Smartphone, AlertCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { storeSession } from '@/lib/auth'
import { factoryLoginPath } from '@/lib/tenantHost'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TwoFactorSettings } from '@/components/TwoFactorSettings'
import CustomTable1 from '@/components/CustomTable1'

type LoginEventRow = {
  id: number
  success: boolean
  reason: string | null
  slug: string | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

function summarizeAgent(ua?: string | null) {
  if (!ua) return '—'
  if (/iPhone|iPad/i.test(ua)) return 'iOS device'
  if (/Android/i.test(ua)) return 'Android device'
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS'
  if (/Windows/i.test(ua)) return 'Windows'
  if (/Linux/i.test(ua)) return 'Linux'
  return ua.slice(0, 32)
}

export function SecuritySettings() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwMessage, setPwMessage] = useState('')

  const [loggingOutAll, setLoggingOutAll] = useState(false)
  const [sessionError, setSessionError] = useState('')

  const eventsQuery = useQuery({
    queryKey: ['security-login-events', user?.id],
    queryFn: async () => {
      const { data } = await api.get('/auth/security/events')
      return (data.data || []) as LoginEventRow[]
    },
    enabled: Boolean(user?.id),
  })

  const events = eventsQuery.data || []
  const failedCount = events.filter((e) => !e.success).length

  const hasLength = newPassword.length >= 10
  const hasLetter = /[A-Za-z]/.test(newPassword)
  const hasNumber = /[0-9]/.test(newPassword)

  const columns = useMemo<ColumnDef<LoginEventRow>[]>(
    () => [
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) =>
          row.original.success ? (
            <span className="inline-flex rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">
              Signed in
            </span>
          ) : (
            <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">
              Failed
            </span>
          ),
      },
      {
        accessorKey: 'reason',
        header: 'Details',
        cell: ({ row }) => row.original.reason || '—',
      },
      {
        accessorKey: 'ipAddress',
        header: 'IP address',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.ipAddress || '—'}</span>,
      },
      {
        id: 'device',
        header: 'Device',
        cell: ({ row }) => <span className="text-xs text-slate-600">{summarizeAgent(row.original.userAgent)}</span>,
      },
      {
        accessorKey: 'createdAt',
        header: 'Time',
        cell: ({ row }) =>
          row.original.createdAt ? new Date(row.original.createdAt).toLocaleString() : '—',
      },
    ],
    [],
  )

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault()
    setPwError('')
    setPwMessage('')
    if (newPassword !== confirmPassword) {
      setPwError('The two passwords do not match.')
      return
    }
    setPwSaving(true)
    try {
      const { data } = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      })
      if (data.token && data.user) {
        storeSession(data.token, data.user)
        useAuthStore.setState({ user: data.user, token: data.token })
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPwMessage('Password updated. Other devices have been signed out.')
    } catch (err) {
      setPwError(
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
          'Could not change password.',
      )
    } finally {
      setPwSaving(false)
    }
  }

  const handleLogoutAll = async () => {
    setSessionError('')
    setLoggingOutAll(true)
    try {
      await api.post('/auth/logout-all')
      const nextPath = user?.isPlatformAdmin
        ? '/platform/login'
        : factoryLoginPath(user?.organization?.slug)
      logout()
      navigate(nextPath)
    } catch (err) {
      setSessionError(
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
          'Could not sign out other devices.',
      )
      setLoggingOutAll(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div
          className={`rounded-lg border px-3 py-2.5 ${
            user?.twoFactorEnabled
              ? 'border-teal-100 bg-teal-50 text-teal-950'
              : 'border-amber-100 bg-amber-50 text-amber-950'
          }`}
        >
          <p className="text-xs font-medium">Two-factor sign-in</p>
          <p className="mt-1 text-lg font-semibold">{user?.twoFactorEnabled ? 'Enabled' : 'Off'}</p>
          <p className="mt-0.5 text-[11px] opacity-80">Email verification code</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900">
          <p className="text-xs font-medium">Password rule</p>
          <p className="mt-1 text-lg font-semibold">10+ chars</p>
          <p className="mt-0.5 text-[11px] opacity-80">Letters and numbers required</p>
        </div>
        <div className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-2.5 text-sky-950">
          <p className="text-xs font-medium">Protections</p>
          <p className="mt-1 text-lg font-semibold">Active</p>
          <p className="mt-0.5 text-[11px] opacity-80">Rate limits & audit log</p>
        </div>
        <div
          className={`rounded-lg border px-3 py-2.5 ${
            failedCount > 0
              ? 'border-rose-100 bg-rose-50 text-rose-950'
              : 'border-slate-200 bg-slate-50 text-slate-900'
          }`}
        >
          <p className="text-xs font-medium">Recent failed sign-ins</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{failedCount}</p>
          <p className="mt-0.5 text-[11px] opacity-80">Last {events.length} events</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="size-4 text-slate-700" />
            <h2 className="text-sm font-semibold text-slate-900">Two-factor authentication</h2>
          </div>
          <TwoFactorSettings />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <KeyRound className="size-4 text-slate-700" />
            <h2 className="text-sm font-semibold text-slate-900">Change password</h2>
          </div>
          <form onSubmit={handlePasswordChange} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="sec-current-password">Current password</Label>
              <Input
                id="sec-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sec-new-password">New password</Label>
              <Input
                id="sec-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sec-confirm-password">Confirm new password</Label>
              <Input
                id="sec-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <ul className="space-y-1 text-xs text-slate-600">
              <li className={`flex items-center gap-1.5 ${hasLength ? 'text-teal-700' : ''}`}>
                <CheckCircle2 className={`size-3.5 ${hasLength ? 'text-teal-600' : 'text-slate-300'}`} />
                At least 10 characters
              </li>
              <li className={`flex items-center gap-1.5 ${hasLetter ? 'text-teal-700' : ''}`}>
                <CheckCircle2 className={`size-3.5 ${hasLetter ? 'text-teal-600' : 'text-slate-300'}`} />
                Includes a letter
              </li>
              <li className={`flex items-center gap-1.5 ${hasNumber ? 'text-teal-700' : ''}`}>
                <CheckCircle2 className={`size-3.5 ${hasNumber ? 'text-teal-600' : 'text-slate-300'}`} />
                Includes a number
              </li>
            </ul>
            {pwError ? (
              <p className="flex items-center gap-1.5 text-xs text-red-600">
                <AlertCircle className="size-3.5 shrink-0" />
                {pwError}
              </p>
            ) : null}
            {pwMessage ? <p className="text-xs text-teal-700">{pwMessage}</p> : null}
            <Button type="submit" disabled={pwSaving}>
              {pwSaving ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Smartphone className="size-4 text-slate-700" />
              <h2 className="text-sm font-semibold text-slate-900">Sessions & devices</h2>
            </div>
            <p className="text-xs text-slate-600">
              Sign out everywhere if you used a shared computer or lost a device. You will need to sign in again.
            </p>
          </div>
          <Button variant="outline" disabled={loggingOutAll} onClick={handleLogoutAll}>
            <LogOut className="size-4 mr-1.5" />
            {loggingOutAll ? 'Signing out…' : 'Sign out all devices'}
          </Button>
        </div>
        {sessionError ? <p className="mt-2 text-xs text-red-600">{sessionError}</p> : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">Recent sign-in activity</h2>
        {eventsQuery.isError ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-700">
            Could not load sign-in activity.
          </p>
        ) : !eventsQuery.isLoading && events.length === 0 ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
            No recent sign-in activity recorded yet.
          </p>
        ) : (
          <CustomTable1 data={events} columns={columns} loading={eventsQuery.isLoading} pagination={false} />
        )}
      </section>
    </div>
  )
}
