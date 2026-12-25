import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { api } from '@/lib/api'
import { storeSession } from '@/lib/auth'
import { factoryLoginPath } from '@/lib/tenantHost'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandMark } from '@/components/BrandMark'

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          className="pr-9"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          tabIndex={-1}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 focus:outline-hidden"
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  )
}

export function ChangePasswordPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const setSession = useAuthStore.setState
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const hasLength = newPassword.length >= 10
  const hasLetter = /[A-Za-z]/.test(newPassword)
  const hasNumber = /[0-9]/.test(newPassword)

  const isForced = Boolean(user?.mustChangePassword)
  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (newPassword !== confirm) {
      setError('The two passwords do not match.')
      return
    }
    setSaving(true)
    try {
      const { data } = await api.post('/auth/change-password', {
        currentPassword: isForced ? undefined : currentPassword,
        newPassword,
      })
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
        <BrandMark size={56} src={user?.organization?.logoUrl} alt={user?.organization?.name || 'Factory Manager'} className="mx-auto mb-3 rounded-xl" />
        <h1 className="text-center text-lg font-bold">Change password</h1>
        <p className="mt-1 text-center text-xs text-zinc-500">
          {user?.mustChangePassword ? 'Set a new password before continuing.' : 'Update your password.'}
        </p>
        <div className="mt-5 space-y-3">
          {!isForced ? (
            <PasswordField
              id="current-password"
              label="Current password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={setCurrentPassword}
            />
          ) : null}
          <PasswordField
            id="new-password"
            label="New password"
            autoComplete="new-password"
            value={newPassword}
            onChange={setNewPassword}
          />
          <PasswordField
            id="confirm-password"
            label="Confirm password"
            autoComplete="new-password"
            value={confirm}
            onChange={setConfirm}
          />
          <ul className="space-y-1 text-xs text-zinc-500">
            <li className={`flex items-center gap-1.5 ${hasLength ? 'text-teal-700' : ''}`}>
              <CheckCircle2 className={`size-3.5 ${hasLength ? 'text-teal-600' : 'text-zinc-300'}`} />
              At least 10 characters
            </li>
            <li className={`flex items-center gap-1.5 ${hasLetter ? 'text-teal-700' : ''}`}>
              <CheckCircle2 className={`size-3.5 ${hasLetter ? 'text-teal-600' : 'text-zinc-300'}`} />
              Includes a letter
            </li>
            <li className={`flex items-center gap-1.5 ${hasNumber ? 'text-teal-700' : ''}`}>
              <CheckCircle2 className={`size-3.5 ${hasNumber ? 'text-teal-600' : 'text-zinc-300'}`} />
              Includes a number
            </li>
          </ul>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? 'Saving…' : 'Save password'}
          </Button>
          <button
            type="button"
            className="block w-full text-center text-xs text-zinc-500 hover:underline"
            onClick={() => {
              const nextPath = user?.isPlatformAdmin
                ? '/platform/login'
                : factoryLoginPath(user?.organization?.slug)
              useAuthStore.getState().logout()
              navigate(nextPath)
            }}
          >
            Sign out
          </button>
        </div>
      </form>
    </div>
  )
}
