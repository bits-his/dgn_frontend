import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandMark } from '@/components/BrandMark'
import { currentFactorySlug, factoryLoginPath, factorySlugFromHost } from '@/lib/tenantHost'
import { cacheFactoryBrand, getCachedFactoryBrand, type FactoryBrand } from '@/lib/factoryBrand'

export function ResetPasswordPage() {
  const { slug: routeSlug } = useParams()
  const [params] = useSearchParams()
  const slug = currentFactorySlug(routeSlug || params.get('slug'))
  const [factory, setFactory] = useState<FactoryBrand | null>(() => getCachedFactoryBrand(slug))
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (routeSlug && !slug && !factorySlugFromHost()) {
      setFactory(null)
      return
    }
    if (!slug) {
      setFactory(null)
      return
    }
    setFactory(getCachedFactoryBrand(slug))
    let cancelled = false
    api
      .get(`/public/factories/${slug}`)
      .then(({ data }) => {
        if (cancelled) return
        const next = data.data as FactoryBrand
        cacheFactoryBrand(next)
        setFactory(next)
      })
      .catch((err) => { console.warn("[ResetPasswordPage]", err?.message || err) })
    return () => {
      cancelled = true
    }
  }, [slug, routeSlug])

  const title = factory?.name || (slug ? 'Factory' : 'Factory Manager')

  return (
    <div className="flex min-h-svh items-center justify-center bg-zinc-50 p-4">
      <form
        className="w-full max-w-[380px] rounded-2xl border border-zinc-200 bg-white p-6"
        onSubmit={async (event) => {
          event.preventDefault()
          setError('')
          if (newPassword !== confirm) {
            setError('The two passwords do not match.')
            return
          }
          setSaving(true)
          try {
            await api.post('/auth/reset-password', { token: params.get('token'), newPassword })
            setDone(true)
          } catch (err) {
            setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not reset password.')
          } finally {
            setSaving(false)
          }
        }}
      >
        {slug && !factory ? (
          <div className="mx-auto mb-3 size-14 rounded-full bg-zinc-100 animate-pulse" />
        ) : factory && !factory.logoUrl ? (
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-zinc-100 text-lg font-semibold text-zinc-700">
            {factory.name.slice(0, 1)}
          </div>
        ) : (
          <BrandMark size={56} src={factory?.logoUrl} alt={title} className="mx-auto mb-3 rounded-xl" />
        )}
        <h1 className="text-center text-lg font-bold">Choose a new password</h1>
        {factory ? (
          <p className="mt-1 text-center text-xs text-zinc-500">{factory.name}</p>
        ) : null}
        <div className="mt-5 space-y-3">
          {done ? (
            <p className="text-center text-sm text-zinc-600">Password updated. You can sign in now.</p>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New password</Label>
                <div className="relative">
                  <Input id="new-password" type={showNew ? 'text' : 'password'} className="pr-9" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  <button
                    type="button"
                    onClick={() => setShowNew((prev) => !prev)}
                    tabIndex={-1}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 focus:outline-hidden"
                    aria-label={showNew ? 'Hide password' : 'Show password'}
                  >
                    {showNew ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm password</Label>
                <div className="relative">
                  <Input id="confirm-password" type={showConfirm ? 'text' : 'password'} className="pr-9" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    tabIndex={-1}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 focus:outline-hidden"
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  >
                    {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              {error ? <p className="text-xs text-red-600">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Saving…' : 'Save password'}</Button>
            </>
          )}
          <Link to={factoryLoginPath(slug)} className="block text-center text-xs text-zinc-500 hover:underline">
            Back to sign in
          </Link>
        </div>
      </form>
    </div>
  )
}
