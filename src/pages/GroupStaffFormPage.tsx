import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck, User } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CheckOption } from '@/components/ui/toggle-card'
import { ROLE_DEFAULT_MENU_ACCESS, ROLE_OPTIONS, SIDEBAR_MENU_ACCESS } from '@/lib/menuAccess'
import { cn } from '@/lib/utils'

type GroupFactoryOption = {
  id: number
  name: string
  factoryType: string
  menuAccess?: string[]
  enableMarketShops?: boolean
}

type ExistingStaff = {
  id: number
  firstname: string
  lastname: string
  email: string
  roleCode: string
  isActive: boolean
  organizationId: number
  menuAccess: string[]
}

function generatePassword(length = 12) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '!@#$%&*'
  const all = letters + digits + symbols
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)]
  const chars = [pick(letters), pick(digits), pick(symbols), pick(letters.toLowerCase())]
  while (chars.length < length) chars.push(pick(all))
  return chars.sort(() => Math.random() - 0.5).join('')
}

export function GroupStaffFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const preselectedOrgId = params.get('factory') || ''

  const metaQuery = useQuery({
    queryKey: ['group-staff'],
    queryFn: async () => {
      const { data } = await api.get('/group/staff')
      return data.data as { factories: GroupFactoryOption[] }
    },
  })

  const userQuery = useQuery({
    queryKey: ['group-staff-member', id],
    enabled: isEdit,
    queryFn: async () => {
      const { data } = await api.get(`/group/staff/${id}`)
      return data.data as ExistingStaff
    },
  })

  const factories = metaQuery.data?.factories || []
  const [organizationId, setOrganizationId] = useState(preselectedOrgId)
  const [firstname, setFirstname] = useState('')
  const [lastname, setLastname] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState(() => (isEdit ? '' : generatePassword()))
  const [showPw, setShowPw] = useState(true)
  const [copied, setCopied] = useState(false)
  const [roleCode, setRoleCode] = useState('FACTORY_MANAGER')
  const [menuAccess, setMenuAccess] = useState<string[]>([])
  const [isActive, setIsActive] = useState(true)
  const [hydrated, setHydrated] = useState(!isEdit)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isEdit || !userQuery.data || hydrated) return
    const u = userQuery.data
    setOrganizationId(String(u.organizationId))
    setFirstname(u.firstname || '')
    setLastname(u.lastname || '')
    setEmail(u.email || '')
    setRoleCode(u.roleCode || 'STAFF')
    setMenuAccess(u.menuAccess || [])
    setIsActive(u.isActive !== false)
    setHydrated(true)
  }, [isEdit, userQuery.data, hydrated])

  useEffect(() => {
    if (!isEdit && !organizationId && factories.length > 0) {
      setOrganizationId(String(factories[0].id))
    }
  }, [isEdit, factories, organizationId])

  const selectedFactory = factories.find((f) => String(f.id) === organizationId) || null
  const allowedKeys = useMemo(() => {
    const keys = selectedFactory?.menuAccess
    if (Array.isArray(keys) && keys.length > 0) {
      const next = new Set(keys)
      if (next.has('reports')) next.add('analytics')
      return next
    }
    return new Set(SIDEBAR_MENU_ACCESS.map((i) => i.key))
  }, [selectedFactory])

  const visibleMenuItems = useMemo(
    () => SIDEBAR_MENU_ACCESS.filter((item) => allowedKeys.has(item.key)),
    [allowedKeys],
  )

  const groups = useMemo(() => {
    const order: string[] = []
    const map = new Map<string, typeof visibleMenuItems>()
    for (const item of visibleMenuItems) {
      if (!map.has(item.group)) {
        order.push(item.group)
        map.set(item.group, [])
      }
      map.get(item.group)!.push(item)
    }
    return order.map((label) => ({ label, items: map.get(label)! }))
  }, [visibleMenuItems])

  useEffect(() => {
    if (isEdit || !selectedFactory) return
    const defaults = ROLE_DEFAULT_MENU_ACCESS[roleCode] || []
    setMenuAccess(defaults.filter((k) => allowedKeys.has(k)))
  }, [isEdit, selectedFactory?.id, roleCode]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMenu = (key: string) => {
    setMenuAccess((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    )
  }

  const toggleGroup = (keys: string[]) => {
    const allOn = keys.every((k) => menuAccess.includes(k))
    setMenuAccess((prev) =>
      allOn ? prev.filter((k) => !keys.includes(k)) : Array.from(new Set([...prev, ...keys])),
    )
  }

  const save = useMutation({
    mutationFn: async () => {
      if (isEdit) {
        const { data } = await api.patch(`/group/staff/${id}`, {
          organizationId: Number(organizationId),
          firstname: firstname.trim(),
          lastname: lastname.trim(),
          roleCode,
          isActive,
          menuAccess,
          password: password.trim() || undefined,
        })
        return data.data
      }
      const { data } = await api.post('/group/staff', {
        organizationId: Number(organizationId),
        firstname: firstname.trim(),
        lastname: lastname.trim(),
        email: email.trim(),
        password,
        roleCode,
        menuAccess,
      })
      return data.data
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['group-staff'] })
      await qc.invalidateQueries({ queryKey: ['group-staff-member', id] })
      await qc.invalidateQueries({ queryKey: ['group-overview'] })
      navigate('/group/staff')
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not save staff account.')
    },
  })

  return (
    <PageLayout
      back
      backTo="/group/staff"
      backLabel="Staff & managers"
      title={isEdit ? `Edit ${firstname || 'staff'}` : 'Add staff or manager'}
      description={isEdit ? 'Update factory assignment, role, page access, or reset password.' : 'Assign them to a factory, set their login, and pick the pages they can access.'}
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          setError('')
          if (!organizationId) {
            setError('Choose a factory first.')
            return
          }
          save.mutate()
        }}
      >
        <section className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="text-xs font-semibold text-slate-900">Factory</p>
          <div className="flex flex-wrap gap-1.5">
            {factories.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrganizationId(String(f.id))}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-xs font-semibold transition',
                  String(f.id) === organizationId
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                )}
              >
                {f.name}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <User className="size-3.5 text-slate-600" />
              Profile &amp; login
            </div>
            {isEdit && (
              <CheckOption
                checked={isActive}
                onChange={() => setIsActive((v) => !v)}
                label="Account active"
                className="px-2 py-1"
              />
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <Label className="text-[11px] font-medium">First name</Label>
              <Input required value={firstname} onChange={(e) => setFirstname(e.target.value)} className="h-8 text-xs" />
            </label>
            <label className="space-y-1">
              <Label className="text-[11px] font-medium">Last name</Label>
              <Input value={lastname} onChange={(e) => setLastname(e.target.value)} className="h-8 text-xs" />
            </label>
            <label className="space-y-1">
              <Label className="text-[11px] font-medium">Login email</Label>
              <Input required type="email" disabled={isEdit} value={email} onChange={(e) => setEmail(e.target.value)} className="h-8 text-xs disabled:opacity-60" />
            </label>
            <label className="space-y-1">
              <Label className="text-[11px] font-medium">Role</Label>
              <Select value={roleCode} onValueChange={setRoleCode}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.filter(
                    (r) => r.code !== 'OUTLET_SELLER' || selectedFactory?.enableMarketShops !== false,
                  ).map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>
          <div className="max-w-md space-y-1">
            <Label className="text-[11px] font-medium">
              {isEdit ? 'Reset password (optional)' : 'Temporary password'}
            </Label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Input
                  required={!isEdit}
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  placeholder={isEdit ? 'Leave blank to keep current password' : undefined}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-8 pr-8 font-mono text-xs"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPw((p) => !p)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 px-2.5 text-xs"
                onClick={() => {
                  setPassword(generatePassword())
                  setCopied(false)
                }}
              >
                <RefreshCw className="size-3" />
                Generate
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2.5"
                disabled={!password}
                onClick={async () => {
                  await navigator.clipboard.writeText(password).catch(() => {})
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1800)
                }}
                aria-label="Copy password"
              >
                {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
              </Button>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <ShieldCheck className="size-3.5 text-slate-600" />
              Page access for {selectedFactory?.name || 'factory'}
              <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                <KeyRound className="size-2.5" />
                {menuAccess.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const all = visibleMenuItems.map((i) => i.key)
                const allOn = all.length > 0 && all.every((k) => menuAccess.includes(k))
                setMenuAccess(allOn ? [] : all)
              }}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              {visibleMenuItems.length > 0 && visibleMenuItems.every((i) => menuAccess.includes(i.key))
                ? 'Clear all'
                : 'Select all'}
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((group) => {
              const keys = group.items.map((i) => i.key)
              const allOn = keys.every((k) => menuAccess.includes(k))
              return (
                <div key={group.label} className="rounded-lg border border-slate-100 bg-slate-50/70 p-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {group.label}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleGroup(keys)}
                      className="text-[10px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      {allOn ? 'Clear' : 'All'}
                    </button>
                  </div>
                  <div className="grid gap-1">
                    {group.items.map((item) => (
                      <CheckOption
                        key={item.key}
                        checked={menuAccess.includes(item.key)}
                        onChange={() => toggleMenu(item.key)}
                        label={item.label}
                        className="px-2 py-1.5"
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" disabled={save.isPending || !organizationId}>
            {save.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create account'}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => navigate('/group/staff')}>
            Cancel
          </Button>
        </div>
      </form>
    </PageLayout>
  )
}
