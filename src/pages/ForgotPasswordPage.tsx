import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandMark } from '@/components/BrandMark'
import { currentFactorySlug, factoryLoginPath, factorySlugFromHost } from '@/lib/tenantHost'
import { cacheFactoryBrand, clearCachedFactoryBrand, getCachedFactoryBrand, type FactoryBrand } from '@/lib/factoryBrand'

export function ForgotPasswordPage() {
  const { slug: routeSlug } = useParams()
  const [params] = useSearchParams()
  const slug = currentFactorySlug(routeSlug || params.get('slug'))
  const [factory, setFactory] = useState<FactoryBrand | null>(() => getCachedFactoryBrand(slug))
  const [factoryError, setFactoryError] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setFactoryError('')
    if (routeSlug && !slug && !factorySlugFromHost()) {
      setFactory(null)
      setFactoryError('This factory address is not available.')
      return
    }
    if (!slug) {
      setFactory(null)
      return
    }
    const cached = getCachedFactoryBrand(slug)
    setFactory(cached)
    let cancelled = false
    api
      .get(`/public/factories/${slug}`)
      .then(({ data }) => {
        if (cancelled) return
        const next = data.data as FactoryBrand
        cacheFactoryBrand(next)
        setFactory(next)
      })
      .catch(() => {
        if (cancelled) return
        if (!cached) {
          clearCachedFactoryBrand(slug)
          setFactory(null)
          setFactoryError('This factory address is not available.')
        }
      })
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
          setSaving(true)
          try {
            const { data } = await api.post('/auth/forgot-password', { email, slug: slug || undefined })
            setMessage(data.message || 'If that email is registered, a reset link was sent.')
          } catch {
            setMessage('If that email is registered, a reset link was sent.')
          } finally {
            setSaving(false)
          }
        }}
      >
        {slug && !factory && !factoryError ? (
          <div className="mx-auto mb-3 size-14 rounded-full bg-zinc-100 animate-pulse" />
        ) : factory && !factory.logoUrl ? (
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-zinc-100 text-lg font-semibold text-zinc-700">
            {factory.name.slice(0, 1)}
          </div>
        ) : (
          <BrandMark size={56} src={factory?.logoUrl} alt={title} className="mx-auto mb-3 rounded-xl" />
        )}
        <h1 className="text-center text-lg font-bold">Reset password</h1>
        <p className="mt-1 text-center text-xs text-zinc-500">
          {factory ? `${factory.name} · ` : ''}Enter your email and we will send a reset link.
        </p>
        {factoryError ? (
          <p className="mt-4 text-center text-xs text-red-600">{factoryError}</p>
        ) : (
          <div className="mt-5 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Email address</Label>
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                placeholder={slug ? 'name@factory' : 'name@dgn.factory'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            {message ? <p className="text-xs text-zinc-600">{message}</p> : null}
            <Button type="submit" className="w-full" disabled={saving || Boolean(slug && !factory)}>
              {saving ? 'Sending…' : 'Send reset link'}
            </Button>
          </div>
        )}
        <Link to={factoryLoginPath(slug)} className="mt-3 block text-center text-xs text-zinc-500 hover:underline">
          Back to sign in
        </Link>
      </form>
    </div>
  )
}
