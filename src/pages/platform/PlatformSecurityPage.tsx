import { useState } from 'react'
import { Mail } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { PageLayout } from '@/components/PageLayout'
import { SecuritySettings } from '@/components/SecuritySettings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function PlatformSecurityPage() {
  const user = useAuthStore((s) => s.user)
  const [to, setTo] = useState(user?.email || '')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus(null)
    setBusy(true)
    try {
      const { data } = await api.post('/platform/test-email', { to: to.trim() })
      setStatus({ kind: 'ok', text: `Test email sent to ${data?.data?.to || to}.` })
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
        'Could not send test email.'
      setStatus({ kind: 'err', text: msg })
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageLayout
      title="Security"
      description="Manage two-factor sign-in, password, active devices, SMTP email testing, and recent account activity."
    >
      <div className="space-y-4">
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Mail className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Test SMTP email</h2>
              <p className="text-xs text-zinc-500">
                Verify your Gmail / SMTP settings in <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">backend/.env</code> work properly.
              </p>
            </div>
          </div>
          <form onSubmit={handleTest} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="flex-1 space-y-1">
              <Label className="text-xs font-medium">Recipient email</Label>
              <Input
                type="email"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="you@example.com"
                className="h-9 text-xs"
              />
            </label>
            <Button type="submit" size="sm" className="h-9 px-4" disabled={busy}>
              {busy ? 'Sending…' : 'Send test email'}
            </Button>
          </form>
          {status ? (
            <p className={`text-xs font-medium ${status.kind === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
              {status.text}
            </p>
          ) : null}
        </section>

        <SecuritySettings />
      </div>
    </PageLayout>
  )
}
