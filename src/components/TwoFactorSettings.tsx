import { useState } from 'react'
import { api } from '@/lib/api'
import { storeSession } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function TwoFactorSettings() {
  const user = useAuthStore((s) => s.user)
  const [mode, setMode] = useState<'activate' | 'disable' | null>(null)
  const [challengeId, setChallengeId] = useState<number | null>(null)
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const start = async (nextMode: 'activate' | 'disable') => {
    setError('')
    setMessage('')
    setSaving(true)
    try {
      const { data } = await api.post(nextMode === 'activate' ? '/auth/2fa/activate/start' : '/auth/2fa/disable/start')
      setMode(nextMode)
      setChallengeId(data.challengeId)
      setCode('')
      setDevCode(data.devCode || '')
      setMessage(data.emailSent ? 'Code sent to your email.' : 'Email is not configured. Use the local code shown below.')
    } catch (err) {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not send the code.')
    } finally {
      setSaving(false)
    }
  }

  const confirm = async () => {
    if (!mode || !challengeId) return
    setError('')
    setSaving(true)
    try {
      const { data } = await api.post(
        mode === 'activate' ? '/auth/2fa/activate/confirm' : '/auth/2fa/disable/confirm',
        { challengeId, code },
      )
      storeSession(data.token, data.user)
      useAuthStore.setState({ user: data.user, token: data.token })
      setMode(null)
      setChallengeId(null)
      setCode('')
      setDevCode('')
      setMessage(data.user?.twoFactorEnabled ? 'Two-factor sign-in is on.' : 'Two-factor sign-in is off.')
    } catch (err) {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not update two-factor sign-in.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-md space-y-3">
      <p className="text-sm text-zinc-600">
        Two-factor sign-in is optional. When it is on, a code is sent to {user?.email} each time you sign in.
      </p>
      <p className="text-sm font-medium text-zinc-900">
        {user?.twoFactorEnabled ? 'Two-factor sign-in is on.' : 'Two-factor sign-in is off.'}
      </p>
      {!challengeId ? (
        <Button disabled={saving} onClick={() => start(user?.twoFactorEnabled ? 'disable' : 'activate')}>
          {user?.twoFactorEnabled ? 'Turn off' : 'Turn on'}
        </Button>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="two-factor-code">Email code</Label>
          <Input id="two-factor-code" value={code} onChange={(e) => setCode(e.target.value)} />
          {devCode ? <p className="text-xs text-zinc-500">Local code: {devCode}</p> : null}
          <div className="flex gap-2">
            <Button disabled={saving} onClick={confirm}>
              {mode === 'disable' ? 'Turn off' : 'Turn on'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setChallengeId(null)
                setMode(null)
                setCode('')
                setDevCode('')
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      {message ? <p className="text-xs text-zinc-600">{message}</p> : null}
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
