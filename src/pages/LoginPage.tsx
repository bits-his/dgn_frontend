import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandMark } from '@/components/BrandMark'
import { api } from '@/lib/api'
import { currentFactorySlug, factoryForgotPasswordPath, factorySlugFromHost, rememberFactorySlug } from '@/lib/tenantHost'
import { cacheFactoryBrand, clearCachedFactoryBrand, getCachedFactoryBrand, type FactoryBrand } from '@/lib/factoryBrand'

const REMEMBER_KEY = 'dgn_remember_login'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
})

type FormValues = z.infer<typeof schema>

function getInitialLoginValues(): FormValues {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed.email) {
        if (parsed.password) {
          localStorage.setItem(REMEMBER_KEY, JSON.stringify({ email: parsed.email }))
        }
        return {
          email: parsed.email,
          password: '',
          rememberMe: true,
        }
      }
    }
  } catch (err) {
    console.error('Failed to parse remembered login:', err)
  }
  return {
    email: '',
    password: '',
    rememberMe: false,
  }
}

function loginError(err: unknown) {
  const data = (err as { response?: { data?: { err?: string; email?: string; password?: string } } })?.response?.data
  return data?.err || data?.email || data?.password || 'Invalid email or password. Please try again.'
}

export function LoginPage() {
  const login = useAuthStore((s) => s.login)
  const navigate = useNavigate()
  const { slug: routeSlug } = useParams()
  const slug = currentFactorySlug(routeSlug)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [factory, setFactory] = useState<FactoryBrand | null>(() => getCachedFactoryBrand(slug))
  const [factoryError, setFactoryError] = useState('')
  const [challengeId, setChallengeId] = useState<number | null>(null)
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')
  const verifyTwoFactor = useAuthStore((s) => s.verifyTwoFactor)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: getInitialLoginValues(),
  })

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

  const onSubmit = handleSubmit(async (values) => {
    setError('')
    try {
      const result = await login(values.email, values.password, slug)
      if (result.requiresTwoFactor && result.challengeId) {
        setChallengeId(result.challengeId)
        setDevCode(result.devCode || '')
        return
      }
      const signedIn = useAuthStore.getState().user
      rememberFactorySlug(slug || signedIn?.organization?.slug || null)
      if (values.rememberMe) {
        localStorage.setItem(
          REMEMBER_KEY,
          JSON.stringify({ email: values.email })
        )
      } else {
        localStorage.removeItem(REMEMBER_KEY)
      }
      navigate(signedIn?.isPlatformAdmin ? '/platform' : '/')
    } catch (err) {
      setError(loginError(err))
    }
  })

  const title = factory?.name || (slug ? 'Factory' : 'Factory Manager')

  return (
    <div className="relative min-h-svh flex items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] bg-zinc-50/80 dark:bg-zinc-950">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e4e4e730_1px,transparent_1px),linear-gradient(to_bottom,#e4e4e730_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,#27272a25_1px,transparent_1px),linear-gradient(to_bottom,#27272a25_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

      <div className="relative w-full max-w-[380px]">
        <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-7 shadow-xs">
          <div className="flex flex-col items-center text-center mb-6">
            {slug && !factory && !factoryError ? (
              <div className="mb-3 size-[72px] rounded-full bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
            ) : factory && !factory.logoUrl ? (
              <div className="mb-3 flex size-[72px] items-center justify-center rounded-full bg-zinc-100 text-lg font-semibold text-zinc-700">
                {factory.name.slice(0, 1)}
              </div>
            ) : (
              <BrandMark size={72} className="mb-3" src={factory?.logoUrl} alt={title} />
            )}
            <h1 className="text-lg font-bold text-zinc-900 dark:text-white tracking-tight">
              {title}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Sign in to operations & management
            </p>
          </div>

          {factoryError ? (
            <p className="text-sm text-red-600">{factoryError}</p>
          ) : challengeId ? (
            <form
              className="space-y-4"
              onSubmit={async (event) => {
                event.preventDefault()
                setError('')
                try {
                  await verifyTwoFactor(challengeId, code)
                  const signedIn = useAuthStore.getState().user
                  navigate(signedIn?.isPlatformAdmin ? '/platform' : '/')
                } catch (err) {
                  setError(loginError(err))
                }
              }}
            >
              {error && (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-600">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="login-code" className="text-xs font-medium">Email code</Label>
                <Input id="login-code" value={code} onChange={(e) => setCode(e.target.value)} className="h-9 text-xs" />
              </div>
              {devCode ? <p className="text-[11px] text-zinc-500">Local code: {devCode}</p> : null}
              <Button type="submit" className="w-full h-9 text-xs font-semibold">Verify code</Button>
            </form>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-medium">
                  Email address
                </Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder={slug ? 'name@factory' : 'name@dgn.factory'}
                  className="h-9 text-xs"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-medium">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="h-9 pr-9 text-xs"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    tabIndex={-1}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 focus:outline-hidden"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label
                  htmlFor="rememberMe"
                  className="flex items-center gap-2 cursor-pointer select-none text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                >
                  <input
                    id="rememberMe"
                    type="checkbox"
                    className="size-3.5 rounded border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:ring-zinc-500/20 cursor-pointer accent-zinc-900 dark:accent-zinc-100"
                    {...register('rememberMe')}
                  />
                  <span>Remember me</span>
                </label>
              </div>

              <Button
                type="submit"
                disabled={isSubmitting || Boolean(slug && !factory)}
                className="w-full h-9 text-xs font-semibold mt-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    Signing in…
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </form>
          )}
        </div>

        <p className="text-center text-[11px] text-zinc-400 dark:text-zinc-600 mt-4">
          <Link to={factoryForgotPasswordPath(slug)} className="underline">Forgot password</Link>
          <span className="mx-2">·</span>
          {factory ? factory.slug : 'Factory Manager'}
        </p>
      </div>
    </div>
  )
}
