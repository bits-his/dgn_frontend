import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck, User, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CheckOption } from '@/components/ui/toggle-card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuthStore } from '@/stores/auth-store'
import { hasPermission } from '@/lib/auth'
import {
  DEPARTMENT_OPTIONS,
  ROLE_DEFAULT_MENU_ACCESS,
  ROLE_OPTIONS,
  rolesForDirectory,
  SIDEBAR_MENU_ACCESS,
  userHasMenuKey,
} from '@/lib/menuAccess'
import type { Employee, OutletOption, ShiftOption, OperatorTeam } from '@/pages/LabourPage'

const PAY_TYPES = [
  { value: 'MONTHLY', label: 'Monthly salary' },
  { value: 'WEEKLY', label: 'Weekly wage' },
  { value: 'BIWEEKLY', label: 'Bi-weekly wage' },
  { value: 'DAILY', label: 'Daily wage' },
  { value: 'HOURLY', label: 'Per hour' },
  { value: 'PIECE_RATE', label: 'Per piece' },
  { value: 'PER_KG', label: 'Per kg' },
]

const EMPLOYMENT_TYPES = [
  { value: 'PERMANENT', label: 'Permanent' },
  { value: 'CASUAL', label: 'Casual' },
  { value: 'CONTRACT', label: 'Contract' },
]

function generateStrongPassword(length = 12) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '!@#$%&*'
  const all = letters + digits + symbols
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)]
  const chars = [pick(letters), pick(digits), pick(symbols), pick(letters.toLowerCase())]
  while (chars.length < length) chars.push(pick(all))
  return chars.sort(() => Math.random() - 0.5).join('')
}

export function StaffFormPage({ directory = 'staff' }: { directory?: 'staff' | 'operators' }) {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const isOperators = directory === 'operators'
  const listTo = isOperators ? '/operators' : '/staff'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canGrantAccess = hasPermission(user, 'labour.manage') || hasPermission(user, 'users.manage')
  const directoryRoles = rolesForDirectory(directory, {
    enableMarketShops: user?.organization?.enableMarketShops !== false,
  })
  const teamsEnabled = Boolean(user?.organization?.enableTeams)
  const accessibleFactories = (user?.accessibleFactories || []).filter((f) => f.factoryType !== 'GROUP')
  const canMoveFactory = isEdit && accessibleFactories.length > 1
  const currentOrgId = String(user?.organization?.id || '')
  const [targetFactoryId, setTargetFactoryId] = useState(currentOrgId)

  const employeesQuery = useQuery({
    queryKey: ['staff-form-meta'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'false' } })
      return {
        rows: (Array.isArray(data?.data) ? data.data : []) as Employee[],
        shifts: (Array.isArray(data?.shifts) ? data.shifts : []) as ShiftOption[],
        outlets: (Array.isArray(data?.outlets) ? data.outlets : []) as OutletOption[],
        teams: (Array.isArray(data?.teams) ? data.teams : []) as OperatorTeam[],
      }
    },
  })
  const teamsQuery = useQuery({
    queryKey: ['operator-teams'],
    enabled: teamsEnabled,
    queryFn: async () => {
      const { data } = await api.get('/labour/teams')
      return (Array.isArray(data?.data) ? data.data : []) as OperatorTeam[]
    },
  })

  const existing = isEdit
    ? (employeesQuery.data?.rows || []).find((r) => String(r.id) === String(id)) || null
    : null
  const shifts = employeesQuery.data?.shifts || []
  const outlets = employeesQuery.data?.outlets || []
  const teams = teamsQuery.data ?? employeesQuery.data?.teams ?? []
  const menuItems = SIDEBAR_MENU_ACCESS.filter(
    (item) => !user?.factoryMenuAccess?.length || userHasMenuKey(user.factoryMenuAccess, item.key),
  )

  const [firstname, setFirstname] = useState('')
  const [lastname, setLastname] = useState('')
  const [phone, setPhone] = useState('')
  const [department, setDepartment] = useState<string>(isOperators ? 'Production' : 'Administration')
  const [roleType, setRoleType] = useState<string>(isOperators ? 'OPERATOR' : 'STAFF')
  const [employmentType, setEmploymentType] = useState('PERMANENT')
  const [payType, setPayType] = useState(isOperators ? 'DAILY' : 'MONTHLY')
  const [payRate, setPayRate] = useState('0')
  const [overtimeRate, setOvertimeRate] = useState('0')
  const [shiftIds, setShiftIds] = useState<number[]>([])
  const [isActive, setIsActive] = useState(true)
  const [teamId, setTeamId] = useState<string>('none')

  const [giveLogin, setGiveLogin] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(true)
  const [copied, setCopied] = useState(false)
  const [outletCustomerId, setOutletCustomerId] = useState('')
  const [menuAccess, setMenuAccess] = useState<string[]>(() =>
    ROLE_DEFAULT_MENU_ACCESS[isOperators ? 'OPERATOR' : 'STAFF'] || [],
  )
  const [loginActive, setLoginActive] = useState(true)

  const [initialized, setInitialized] = useState(!isEdit)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  useEffect(() => {
    if (!isEdit || !existing || initialized) return
    const nameParts = (existing.name || '').trim().split(/\s+/)
    setFirstname(existing.firstname || nameParts[0] || '')
    setLastname(existing.lastname || nameParts.slice(1).join(' ') || '')
    setPhone(existing.phone || '')
    setDepartment(existing.department || 'Administration')
    const resolvedRole = existing.access?.roleCode || existing.roleType || 'STAFF'
    setRoleType(resolvedRole)
    setEmploymentType(
      ['PERMANENT', 'CASUAL', 'CONTRACT'].includes(String(existing.employmentType || '').toUpperCase())
        ? String(existing.employmentType).toUpperCase()
        : 'PERMANENT',
    )
    setPayType(existing.payType === 'PIECE' ? 'PIECE_RATE' : existing.payType || 'MONTHLY')
    setPayRate(String(existing.payRate ?? 0))
    setOvertimeRate(String(existing.overtimeRate ?? 0))
    setShiftIds(existing.shiftIds || (existing.defaultShiftId ? [existing.defaultShiftId] : []))
    setIsActive(existing.isActive !== false)
    setTeamId(existing.teamId ? String(existing.teamId) : 'none')

    if (existing.access) {
      setGiveLogin(true)
      setEmail(existing.access.email || '')
      setLoginActive(existing.access.isActive !== false)
      setOutletCustomerId(existing.access.outletCustomerId ? String(existing.access.outletCustomerId) : '')
      setMenuAccess(
        existing.access.menuAccess?.length
          ? existing.access.menuAccess
          : ROLE_DEFAULT_MENU_ACCESS[resolvedRole] || [],
      )
      setShowPassword(false)
    } else {
      setMenuAccess(ROLE_DEFAULT_MENU_ACCESS[resolvedRole] || [])
    }
    setInitialized(true)
  }, [isEdit, existing, initialized])

  const handleToggleLogin = (checked: boolean) => {
    setGiveLogin(checked)
    if (checked && !existing?.access && !password) {
      setPassword(generateStrongPassword())
      setShowPassword(true)
    }
  }

  const handleGenerate = () => {
    setPassword(generateStrongPassword())
    setShowPassword(true)
    setCopied(false)
  }

  const handleCopy = async () => {
    if (!password) return
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard errors
    }
  }

  const handleRoleChange = (nextRole: string) => {
    setRoleType(nextRole)
    if (nextRole === 'PROD_SUPERVISOR') setPayType('PER_KG')
    const defaults = (ROLE_DEFAULT_MENU_ACCESS[nextRole] || []).filter((key) =>
      menuItems.some((item) => item.key === key),
    )
    if (defaults.length) setMenuAccess(defaults)
  }

  const toggleShift = (shiftId: number) => {
    setShiftIds((prev) =>
      prev.includes(shiftId) ? prev.filter((item) => item !== shiftId) : [...prev, shiftId],
    )
  }

  const toggleMenu = (key: string) => {
    setMenuAccess((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )
  }

  const sidebarGroups = (() => {
    const order: string[] = []
    const map = new Map<string, typeof menuItems>()
    for (const item of menuItems) {
      if (!map.has(item.group)) {
        order.push(item.group)
        map.set(item.group, [])
      }
      map.get(item.group)!.push(item)
    }
    return order.map((label) => ({ label, items: map.get(label)! }))
  })()

  const toggleMenuGroup = (keys: string[]) => {
    const allOn = keys.every((k) => menuAccess.includes(k))
    setMenuAccess((prev) =>
      allOn ? prev.filter((k) => !keys.includes(k)) : Array.from(new Set([...prev, ...keys])),
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const errs: Record<string, string> = {}
    if (!firstname.trim()) errs.firstname = 'First name is required.'
    if (giveLogin && (!email.trim() || !email.includes('@'))) {
      errs.email = 'Enter a valid login email.'
    }
    if (
      giveLogin &&
      !existing?.access &&
      (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
    ) {
      errs.password = 'Use at least 8 characters with a letter and a number.'
    }
    if (giveLogin && roleType === 'OUTLET_SELLER' && !outletCustomerId) {
      errs.outletCustomerId = 'Assign this seller to a shop or distributor.'
    }
    if (Object.keys(errs).length) {
      setFieldErrors(errs)
      setError('Please fix the highlighted fields below.')
      return
    }
    setFieldErrors({})

    setSaving(true)
    try {
      const movingFactory =
        canMoveFactory && targetFactoryId && Number(targetFactoryId) !== Number(user?.organization?.id)

      const payload = {
        firstname: firstname.trim(),
        lastname: lastname.trim(),
        phone: phone.trim() || null,
        department,
        designation: ROLE_OPTIONS.find((r) => r.code === roleType)?.label || roleType,
        roleType,
        directoryKind: isOperators ? 'operators' : 'staff',
        employmentType,
        payType,
        payRate: Number(payRate) || 0,
        overtimeRate: Number(overtimeRate) || 0,
        shiftIds,
        defaultShiftId: shiftIds[0] || null,
        isActive,
        ...(teamsEnabled && !movingFactory ? { teamId: teamId !== 'none' ? Number(teamId) : null } : {}),
        ...(movingFactory ? { organizationId: Number(targetFactoryId) } : {}),
      }

      let savedId = id ? Number(id) : 0
      if (isEdit && savedId) {
        await api.put(`/labour/employees/${savedId}`, payload)
      } else {
        const { data } = await api.post('/labour/employees', payload)
        savedId = Number(data?.data?.id || data?.id)
      }

      if (movingFactory) {
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['employees'] }),
          qc.invalidateQueries({ queryKey: ['staff-form-meta'] }),
          qc.invalidateQueries({ queryKey: ['group-staff'] }),
          qc.invalidateQueries({ queryKey: ['group-workforce'] }),
        ])
        navigate(listTo)
        return
      }

      // Save team assignment when Teams is enabled on the factory
      if (teamsEnabled && savedId) {
        const tid = teamId !== 'none' ? Number(teamId) : null
        const selectedTeam = teams.find((t) => Number(t.id) === tid)
        const teamHasShifts = (selectedTeam?.shiftIds?.length ?? 0) > 0
        const existingTeamId = existing?.teamId ? String(existing.teamId) : 'none'
        if (!isEdit || teamId !== existingTeamId) {
          await api.patch(`/labour/employees/${savedId}/team`, {
            teamId: tid,
            // Auto-apply team shifts when creating a new person if the team has shifts
            // and the operator did not pick their own. Keep existing shifts on edit.
            applyShifts: teamHasShifts && (!shiftIds.length || !isEdit),
          })
        }
      }

      if (canGrantAccess && giveLogin && savedId) {
        await api.put(`/labour/employees/${savedId}/access`, {
          email: email.trim(),
          password: password || undefined,
          roleCode: roleType,
          department,
          menuAccess: roleType === 'OUTLET_SELLER' ? ['distributors'] : menuAccess,
          outletCustomerId: roleType === 'OUTLET_SELLER' ? Number(outletCustomerId) : null,
          isActive: loginActive,
        })
      }

      await qc.invalidateQueries({ queryKey: ['labour-employees'] })
      await qc.invalidateQueries({ queryKey: ['staff-form-meta'] })
      navigate(listTo)
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string; errors?: Record<string, string> } } })?.response?.data
      if (body?.errors && typeof body.errors === 'object') {
        setFieldErrors(body.errors)
        const firstFieldErr = Object.values(body.errors)[0]
        setError(firstFieldErr || 'Please fix the highlighted fields.')
      } else {
        const msg = body?.err || 'Could not save staff member.'
        const lower = msg.toLowerCase()
        if (lower.includes('employment')) setFieldErrors({ employmentType: msg })
        else if (lower.includes('email') || lower.includes('username')) setFieldErrors({ email: msg })
        else if (lower.includes('password')) setFieldErrors({ password: msg })
        else if (lower.includes('first name') || lower.includes('firstname')) setFieldErrors({ firstname: msg })
        setError(msg)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageLayout
      back
      backTo={listTo}
      backLabel={isOperators ? 'Operators' : 'Staff'}
      title={
        isEdit
          ? existing
            ? `Edit · ${existing.name}`
            : 'Edit staff'
          : isOperators
            ? 'Add operator'
            : 'Add staff'
      }
      description="Profile, role, department, pay, and optional login access in one place."
    >
      {isEdit && employeesQuery.isLoading ? (
        <p className="py-4 text-sm text-slate-700">Loading…</p>
      ) : isEdit && !existing ? (
        <p className="py-4 text-sm text-red-700">Staff member not found.</p>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-3">
          {/* 1. Profile & Job */}
          <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <User className="size-3.5 text-slate-700" />
                Profile &amp; job
              </div>
              {isEdit ? (
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="size-3.5 accent-slate-900"
                  />
                  Active
                </label>
              ) : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <Label className={`text-[11px] font-medium ${fieldErrors.firstname ? 'text-red-700' : 'text-slate-700'}`}>First name</Label>
                <Input
                  className={`h-8 text-xs text-slate-900 ${fieldErrors.firstname ? 'border-red-500 bg-red-50/40 focus-visible:ring-red-500' : ''}`}
                  value={firstname}
                  onChange={(e) => {
                    setFirstname(e.target.value)
                    clearFieldError('firstname')
                  }}
                />
                {fieldErrors.firstname ? <p className="text-[11px] font-medium text-red-600">{fieldErrors.firstname}</p> : null}
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-700">Last name</Label>
                <Input className="h-8 text-xs text-slate-900" value={lastname} onChange={(e) => setLastname(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-700">Phone</Label>
                <Input className="h-8 text-xs text-slate-900" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              {canMoveFactory ? (
                <div className="space-y-1 sm:col-span-2 lg:col-span-5 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Label className="text-[11px] font-medium text-slate-700">Assigned factory</Label>
                      <p className="text-[10px] text-slate-500">
                        Move this {isOperators ? 'operator' : 'staff member'} to another factory you manage. Shifts and team will reset on transfer.
                      </p>
                    </div>
                    <Select value={targetFactoryId || currentOrgId} onValueChange={setTargetFactoryId}>
                      <SelectTrigger className="h-8 w-full sm:w-64 text-xs">
                        <SelectValue placeholder="Choose factory…" />
                      </SelectTrigger>
                      <SelectContent>
                        {accessibleFactories.map((f) => (
                          <SelectItem key={f.id} value={String(f.id)} className="text-xs">
                            {f.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : null}
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-700">Department</Label>
                <Select value={department} onValueChange={setDepartment}>
                  <SelectTrigger className="h-8 text-xs text-slate-900"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DEPARTMENT_OPTIONS.map((dept) => (
                      <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-700">Role</Label>
                <Select value={roleType} onValueChange={handleRoleChange}>
                  <SelectTrigger className="h-8 text-xs text-slate-900"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {directoryRoles.map((role) => (
                      <SelectItem key={role.code} value={role.code}>{role.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {teamsEnabled && (
              <div className="space-y-1 max-w-xs">
                <Label className="text-[11px] font-medium text-slate-700">Team <span className="font-normal text-slate-400">(optional)</span></Label>
                <Select value={teamId} onValueChange={setTeamId}>
                  <SelectTrigger className="h-8 text-xs text-slate-900"><SelectValue placeholder="No team" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none"><span className="text-slate-400">— No team —</span></SelectItem>
                    {teams.filter((t) => t.isActive !== false).map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        <span className="flex items-center gap-2">
                          <span className="size-2.5 rounded-full inline-block" style={{ backgroundColor: t.color || '#6b7280' }} />
                          {t.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {teams.length === 0 && (
                  <p className="text-[11px] text-slate-500">Create a team on the Operators Teams tab, then come back to assign it.</p>
                )}
              </div>
            )}
          </section>

          {/* 2. Pay & Shifts */}
          <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Wallet className="size-3.5 text-slate-700" />
              Pay &amp; shifts
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className={`text-[11px] font-medium ${fieldErrors.employmentType ? 'text-red-700' : 'text-slate-700'}`}>Employment</Label>
                <Select
                  value={employmentType}
                  onValueChange={(v) => {
                    setEmploymentType(v)
                    clearFieldError('employmentType')
                  }}
                >
                  <SelectTrigger className={`h-8 text-xs text-slate-900 ${fieldErrors.employmentType ? 'border-red-500 bg-red-50/40' : ''}`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EMPLOYMENT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.employmentType ? <p className="text-[11px] font-medium text-red-600">{fieldErrors.employmentType}</p> : null}
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-700">Pay type</Label>
                <Select value={payType} onValueChange={setPayType}>
                  <SelectTrigger className="h-8 text-xs text-slate-900"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAY_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-700">
                  {payType === 'PER_KG' ? 'Rate per kg (₦)' : 'Pay rate (₦)'}
                </Label>
                <Input className="h-8 text-xs text-slate-900 tabular-nums" type="number" min="0" step="any" value={payRate} onChange={(e) => setPayRate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-slate-700">Overtime / hr (₦)</Label>
                <Input className="h-8 text-xs text-slate-900 tabular-nums" type="number" min="0" step="any" value={overtimeRate} onChange={(e) => setOvertimeRate(e.target.value)} />
              </div>
            </div>
            {shifts.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-700 mr-1">Shifts:</span>
                {shifts.map((shift) => {
                  const checked = shiftIds.includes(shift.id)
                  return (
                    <button
                      key={shift.id}
                      type="button"
                      onClick={() => toggleShift(shift.id)}
                      className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
                        checked
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      {shift.name}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </section>

          {/* 3. Login & Page Access */}
          {canGrantAccess ? (
            <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <ShieldCheck className="size-3.5 text-slate-700" />
                  Login &amp; page access
                </div>
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    giveLogin
                      ? 'border-zinc-900 bg-zinc-50 text-zinc-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={giveLogin}
                    onChange={(e) => handleToggleLogin(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex size-4 shrink-0 items-center justify-center rounded border transition ${
                      giveLogin
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    <Check className="size-3 stroke-[3]" />
                  </span>
                  {existing?.access ? 'Login enabled' : 'Give login account'}
                </label>
              </div>
              {giveLogin ? (
                <div className="space-y-2.5 border-t border-slate-100 pt-2.5">
                  <p className="text-[11px] text-slate-700">
                    Inherits <strong>{ROLE_OPTIONS.find((r) => r.code === roleType)?.label || roleType}</strong> · <strong>{department}</strong> from Profile.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                      <Label className={`text-[11px] font-medium ${fieldErrors.email ? 'text-red-700' : 'text-slate-700'}`}>Login email</Label>
                      <Input
                        className={`h-8 text-xs text-slate-900 ${fieldErrors.email ? 'border-red-500 bg-red-50/40 focus-visible:ring-red-500' : ''}`}
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value)
                          clearFieldError('email')
                        }}
                      />
                      {fieldErrors.email ? <p className="text-[11px] font-medium text-red-600">{fieldErrors.email}</p> : null}
                    </div>
                    <div className="space-y-1 lg:col-span-2">
                      <Label className={`text-[11px] font-medium ${fieldErrors.password ? 'text-red-700' : 'text-slate-700'}`}>
                        {existing?.access ? 'Reset password (optional)' : 'Auto-generated password'}
                      </Label>
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <Input
                            className={`h-8 pr-8 font-mono text-xs text-slate-900 ${fieldErrors.password ? 'border-red-500 bg-red-50/40 focus-visible:ring-red-500' : ''}`}
                            type={showPassword ? 'text' : 'password'}
                            placeholder={existing?.access ? 'Leave blank to keep current' : 'Generated automatically'}
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value)
                              clearFieldError('password')
                            }}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                          </button>
                        </div>
                        <Button type="button" size="sm" variant="outline" className="h-8 px-2 text-xs" onClick={handleGenerate}>
                          <RefreshCw className="size-3 mr-1" />
                          Generate
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="h-8 px-2 text-xs" disabled={!password} onClick={handleCopy}>
                          {copied ? <Check className="size-3 text-teal-600" /> : <Copy className="size-3" />}
                        </Button>
                      </div>
                    </div>
                    {existing?.access ? (
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={loginActive}
                          onChange={(e) => setLoginActive(e.target.checked)}
                          className="size-3.5 accent-slate-900"
                        />
                        Allow sign-in
                      </label>
                    ) : null}
                  </div>

                  {roleType === 'OUTLET_SELLER' ? (
                    <div className="max-w-xs space-y-1">
                      <Label className={`text-[11px] font-medium ${fieldErrors.outletCustomerId ? 'text-red-700' : 'text-slate-700'}`}>Assigned shop / distributor</Label>
                      <Select
                        value={outletCustomerId}
                        onValueChange={(v) => {
                          setOutletCustomerId(v)
                          clearFieldError('outletCustomerId')
                        }}
                      >
                        <SelectTrigger className={`h-8 text-xs text-slate-900 ${fieldErrors.outletCustomerId ? 'border-red-500 bg-red-50/40' : ''}`}><SelectValue placeholder="Choose outlet" /></SelectTrigger>
                        <SelectContent>
                          {outlets.map((outlet) => (
                            <SelectItem key={outlet.id} value={String(outlet.id)}>{outlet.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldErrors.outletCustomerId ? <p className="text-[11px] font-medium text-red-600">{fieldErrors.outletCustomerId}</p> : null}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <KeyRound className="size-3.5" />
                          Allowed pages ({menuAccess.length})
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const all = menuItems.map((i) => i.key)
                            const allOn = all.length > 0 && all.every((k) => menuAccess.includes(k))
                            setMenuAccess(allOn ? [] : all)
                          }}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                        >
                          {menuItems.length > 0 && menuItems.every((i) => menuAccess.includes(i.key))
                            ? 'Clear all'
                            : 'Select all'}
                        </button>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {sidebarGroups.map((group) => {
                          const keys = group.items.map((i) => i.key)
                          const allOn = keys.every((k) => menuAccess.includes(k))
                          return (
                            <div key={group.label} className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{group.label}</p>
                                <button
                                  type="button"
                                  onClick={() => toggleMenuGroup(keys)}
                                  className="text-[10px] font-semibold text-slate-600 hover:text-slate-900"
                                >
                                  {allOn ? 'Clear' : 'All'}
                                </button>
                              </div>
                              <div className="grid gap-1.5">
                                {group.items.map((item) => (
                                  <CheckOption
                                    key={item.key}
                                    checked={menuAccess.includes(item.key)}
                                    onChange={() => toggleMenu(item.key)}
                                    label={item.label}
                                  />
                                ))}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          {error ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          ) : null}

          <div className="flex items-center gap-2">
            <Button size="sm" type="submit" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save changes' : isOperators ? 'Create operator' : 'Create staff'}
            </Button>
            <Button size="sm" type="button" variant="outline" onClick={() => navigate(listTo)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </PageLayout>
  )
}
