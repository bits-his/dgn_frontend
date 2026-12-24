import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import { storeSession } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandMark } from '@/components/BrandMark'

export function ChangePasswordPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const setSession = useAuthStore.setState
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (newPassword !== confirm) {
      setError('The two passwords do not match.')
      return
    }
    setSaving(true)
    try {
      const { data } = await api.post('/auth/change-password', { currentPassword, newPassword })
      storeSession(data.token, data.user)
      setSession({ user: data.user, token: data.token })
      navigate(data.user?.isPlatformAdmin ? '/platform' : '/')
    } catch (err) {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not change password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-zinc-50 p-4">
      <form onSubmit={onSubmit} className="w-full max-w-[380px] rounded-2xl border border-zinc-200 bg-white p-6">
        <BrandMark size={56} alt="Factory Manager" className="mx-auto mb-3 rounded-xl" />
        <h1 className="text-center text-lg font-bold">Change password</h1>
        <p className="mt-1 text-center text-xs text-zinc-500">
          {user?.mustChangePassword ? 'Set a new password before continuing.' : 'Update your password.'}
        </p>
        <div className="mt-5 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="current-password">Current password</Label>
            <Input id="current-password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm password</Label>
            <Input id="confirm-password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Saving…' : 'Save password'}</Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={async () => {
              await api.post('/auth/logout-all')
              useAuthStore.getState().logout()
              navigate(user?.isPlatformAdmin ? '/platform/login' : '/login')
            }}
          >
            Sign out other devices
          </Button>
        </div>
      </form>
    </div>
  )
}
