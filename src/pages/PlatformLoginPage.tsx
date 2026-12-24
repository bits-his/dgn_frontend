import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandMark } from '@/components/BrandMark'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})

type FormValues = z.infer<typeof schema>

function loginError(err: unknown) {
  const data = (err as { response?: { data?: { err?: string } } })?.response?.data
  return data?.err || 'Email or password is incorrect.'
}

export function PlatformLoginPage() {
  const login = useAuthStore((s) => s.login)
  const verifyTwoFactor = useAuthStore((s) => s.verifyTwoFactor)
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [challengeId, setChallengeId] = useState<number | null>(null)
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')
  const [verifying, setVerifying] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })

  const finishPlatformLogin = () => {
    const signedIn = useAuthStore.getState().user
    if (!signedIn?.isPlatformAdmin) {
      logout()
      setError('This login is for platform admin only.')
      return
    }
    navigate('/platform')
  }

  const onSubmit = handleSubmit(async (values) => {
    setError('')
    try {
      const result = await login(values.email, values.password)
      if (result.requiresTwoFactor && result.challengeId) {
        setChallengeId(result.challengeId)
        setDevCode(result.devCode || '')
        return
      }
      finishPlatformLogin()
    } catch (err) {
      setError(loginError(err))
    }
  })

  return (
    <div className="relative min-h-svh flex items-center justify-center p-4 bg-zinc-50">
      <div className="w-full max-w-[380px] rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs">
        <div className="mb-6 text-center">
          <BrandMark size={56} alt="Factory Manager" className="mx-auto mb-3 rounded-xl" />
          <h1 className="text-lg font-bold tracking-tight text-zinc-900">
            Factory Manager
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Platform admin console
          </p>
        </div>

        {challengeId ? (
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault()
              setError('')
              setVerifying(true)
              try {
                await verifyTwoFactor(challengeId, code)
                finishPlatformLogin()
              } catch (err) {
                setError(loginError(err))
              } finally {
                setVerifying(false)
              }
            }}
          >
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="platform-code" className="text-xs font-medium">
                Email code
              </Label>
              <Input id="platform-code" value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
            {devCode ? <p className="text-xs text-zinc-500">Local code: {devCode}</p> : null}
            <Button type="submit" disabled={verifying} className="w-full">
              {verifying ? 'Checking…' : 'Verify code'}
            </Button>
          </form>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="platform-email" className="text-xs font-medium">
                Email address
              </Label>
              <Input id="platform-email" type="email" autoComplete="email" {...register('email')} />
              {errors.email && (
                <p className="text-[11px] text-red-600">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="platform-password" className="text-xs font-medium">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="platform-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="pr-9"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-[11px] text-red-600">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  Signing in…
                </>
              ) : (
                'Sign in'
              )}
            </Button>
            <a href="/forgot-password" className="block text-center text-xs text-zinc-500 underline">
              Forgot password
            </a>
          </form>
        )}
      </div>
    </div>
  )
}
