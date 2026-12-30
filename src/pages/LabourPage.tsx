import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus, Search, Pencil, Trash2, Eye, Users, Plus, X } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import CustomTable1 from '@/components/CustomTable1'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import {
  SIDEBAR_MENU_ACCESS,
  DEPARTMENT_OPTIONS,
  ROLE_OPTIONS,
  ROLE_DEFAULT_MENU_ACCESS,
  isFloorOperator,
  rolesForDirectory,
  userHasMenuKey,
  type MenuAccessItem,
} from '@/lib/menuAccess'
import { kindLabel } from '@/pages/DistributorsPage'

type EmployeeAccess = {
  userId: number
  email: string
  username: string
  roleCode: string
  menuAccess?: string[]
  outletCustomerId?: number | null
  outlet?: { id: number; code: string; name: string; kind?: string | null } | null
  isActive: boolean
  createdAt?: string | null
}

type RoleOption = {
  code: string
  label: string
  permissions: string[]
}

export type OutletOption = {
  id: number
  code: string
  name: string
  kind: string
  isActive: boolean
}

export type ShiftOption = {
  id: number
  code: string
  name: string
  startTime?: string | null
  endTime?: string | null
}

export type OperatorTeam = {
  id: number
  name: string
  color: string | null
  shiftIds?: number[]
  isActive: boolean
  members?: Array<{
    id: number
    name: string
    isActive: boolean
    isOperator: boolean
    roleType?: string | null
    designation?: string | null
  }>
}

export type Employee = {
  id: number
  employeeCode: string
  name: string
  firstname?: string | null
  lastname?: string | null
  phone: string | null
  department: string | null
  designation: string | null
  roleType?: string | null
  directoryKind?: string | null
  employmentType: string
  payType: string
  payRate: number
  overtimeRate: number
  advanceBalance?: number
  defaultShiftId?: number | null
  defaultShiftName?: string | null
  shiftIds?: number[]
  shiftNames?: string[]
  isActive: boolean
  createdAt?: string | null
  access?: EmployeeAccess | null
  teamId?: number | null
  team?: { id: number; name: string; color: string | null } | null
}

const PAY_TYPE_LABEL: Record<string, string> = {
  MONTHLY: 'Monthly salary',
  WEEKLY: 'Weekly wage',
  BIWEEKLY: 'Bi-weekly wage',
  DAILY: 'Daily wage',
  HOURLY: 'Per hour',
  PIECE_RATE: 'Per piece',
  PER_KG: 'Per kg',
}

function isSalaryPayType(payType: string) {
  return payType === 'MONTHLY' || payType === 'WEEKLY' || payType === 'BIWEEKLY'
}

function payRateLabel(payType: string) {
  if (isSalaryPayType(payType)) return 'Salary (₦)'
  if (payType === 'PER_KG') return 'Rate per kg (₦)'
  if (payType === 'HOURLY') return 'Rate per hour (₦)'
  if (payType === 'PIECE_RATE' || payType === 'PIECE') return 'Rate per piece (₦)'
  return 'Rate (₦)'
}

function payRatePlaceholder(payType: string) {
  if (payType === 'MONTHLY') return 'e.g. 150000'
  if (payType === 'WEEKLY') return 'e.g. 25000'
  if (payType === 'BIWEEKLY') return 'e.g. 50000'
  if (payType === 'PER_KG') return 'e.g. 5'
  return 'e.g. 3500'
}

function payTypeForRole(roleType: string, currentPayType: string) {
  return String(roleType || '').toUpperCase() === 'PROD_SUPERVISOR' ? 'PER_KG' : currentPayType
}

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

export function LabourPage({ directory = 'staff' }: { directory?: 'staff' | 'operators' }) {
  const user = useAuthStore((s) => s.user)
  const canManage = hasPermission(user, 'labour.manage')
  const canAccess =
    hasPermission(user, 'labour.manage') || hasPermission(user, 'users.manage')
  const isOperators = directory === 'operators'
  const teamsEnabled = isOperators && Boolean(user?.organization?.enableTeams)

  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab') || 'operators'
  const tab = teamsEnabled && requestedTab === 'teams' ? 'teams' : 'operators'
  const setTab = (t: string) => setSearchParams({ tab: t }, { replace: true })

  return (
    <PageLayout
      title={isOperators ? 'Operators' : 'Staff'}
      description={
        isOperators
          ? teamsEnabled
            ? 'Floor operators — set wage rates, shifts, and teams. Attendance on Attendance; wages on Payroll.'
            : 'Floor operators — set wage rates and shifts. Attendance on Attendance; wages on Payroll.'
          : 'Workforce directory, wage rates, shifts, and login access. Loans & advances are managed on Loans & advances.'
      }
      actions={
        canManage && tab === 'operators' ? (
          <Button size="sm" className="h-8 px-3 text-xs font-semibold gap-1.5" asChild>
            <Link to={isOperators ? '/operators/new' : '/staff/new'}>
              <UserPlus className="size-3.5" />
              {isOperators ? 'Add operator' : 'Add staff'}
            </Link>
          </Button>
        ) : null
      }
    >
      {/* Tab bar — operators only, and only when Teams is enabled on the factory */}
      {teamsEnabled && (
        <div className="flex gap-0.5 border-b border-zinc-200 mb-4">
          {(['operators', 'teams'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-xs font-semibold transition-colors border-b-2 -mb-px ${
                tab === t
                  ? 'border-zinc-900 text-zinc-900'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              {t === 'teams' ? 'Teams' : 'Operators'}
            </button>
          ))}
        </div>
      )}

      {/* Both views stay mounted so switching tabs is instant — only visibility toggles. */}
      <div className={tab === 'operators' ? '' : 'hidden'}>
        <Workforce
          directory={directory}
          canManage={canManage}
          canAccess={canAccess}
        />
      </div>
      {teamsEnabled && (
        <div className={tab === 'teams' ? '' : 'hidden'}>
          <TeamsView canManage={canManage} />
        </div>
      )}
    </PageLayout>
  )
}

function Workforce({
  directory = 'staff',
  canManage,
  canAccess,
}: {
  directory?: 'staff' | 'operators'
  canManage: boolean
  canAccess: boolean
}) {
  const isOperators = directory === 'operators'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [shiftFor, setShiftFor] = useState<Employee | null>(null)
  const [editStaff, setEditStaff] = useState<Employee | null>(null)
  const [deletingStaff, setDeletingStaff] = useState<Employee | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [manageTeams, setManageTeams] = useState(false)
  const [assignTeamFor, setAssignTeamFor] = useState<Employee | null>(null)
  const [teamFilter, setTeamFilter] = useState<string>('all')
  const [roleFilter, setRoleFilter] = useState<'all' | 'OPERATOR' | 'HELPER'>('all')

  const authUser = useAuthStore((s) => s.user)
  const showOperatorTargets = isOperators && Boolean(authUser?.organization?.enableWorkTargets)
  const teamsEnabled = isOperators && Boolean(authUser?.organization?.enableTeams)

  const employees = useQuery({
    queryKey: ['labour-employees'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', {
        params: { activeOnly: 'false' },
      })
      return {
        rows: data.data as Employee[],
        payTypes: data.payTypes as string[],
        employmentTypes: data.employmentTypes as string[],
        roles: (data.roles || []) as RoleOption[],
        shifts: (data.shifts || []) as ShiftOption[],
        outlets: (data.outlets || []) as OutletOption[],
        teams: (data.teams || []) as OperatorTeam[],
      }
    },
  })

  const teamsQuery = useQuery({
    queryKey: ['operator-teams'],
    enabled: teamsEnabled,
    queryFn: async () => {
      const { data } = await api.get('/labour/teams')
      return data.data as OperatorTeam[]
    },
  })

  const teams = teamsQuery.data ?? (employees.data as { teams?: OperatorTeam[] } | undefined)?.teams ?? []

  const targetsQuery = useQuery({
    queryKey: ['work-targets'],
    enabled: showOperatorTargets,
    queryFn: async () => {
      const { data } = await api.get('/work-targets')
      return data as {
        data: Array<{ id: number; title: string; targetQty: number; unit: string; isActive: boolean }>
        records: Array<{
          employeeId: number
          businessDate: string
          actualQty: number
          targetQty: number
          unit: string
          targetMet: boolean
          extraQty: number
          bonusEarned: number
        }>
      }
    },
  })

  const todayIso = new Date().toISOString().slice(0, 10)
  const targetByEmployee = useMemo(() => {
    const map = new Map<number, { actual: number; target: number; unit: string; met: boolean; extra: number; bonus: number }>()
    for (const rec of targetsQuery.data?.records || []) {
      if (rec.businessDate !== todayIso) continue
      const prev = map.get(rec.employeeId)
      const actual = (prev?.actual || 0) + Number(rec.actualQty || 0)
      const target = Math.max(prev?.target || 0, Number(rec.targetQty || 0))
      const bonus = (prev?.bonus || 0) + Number(rec.bonusEarned || 0)
      const extra = Math.max(0, actual - target)
      map.set(rec.employeeId, {
        actual,
        target,
        unit: rec.unit || 'pcs',
        met: target > 0 ? actual >= target : Boolean(rec.targetMet),
        extra,
        bonus,
      })
    }
    return map
  }, [targetsQuery.data, todayIso])

  const handleDeleteStaff = async () => {
    if (!deletingStaff) return
    setDeleteError(null)
    setIsDeleting(true)
    try {
      await api.delete(`/labour/employees/${deletingStaff.id}`)
      setDeletingStaff(null)
      queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
      queryClient.invalidateQueries({ queryKey: ['masters-employees'] })
      queryClient.invalidateQueries({ queryKey: ['processing-wallet-holders'] })
      queryClient.invalidateQueries({ queryKey: ['processing-wallets'] })
      queryClient.invalidateQueries({ queryKey: ['attendance'] })
      queryClient.invalidateQueries({ queryKey: ['labour-summary'] })
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      setDeleteError(String((body && (body.err || body.message)) || 'Failed to delete staff member'))
    } finally {
      setIsDeleting(false)
    }
  }

  const roleLabel = (row: Employee) => {
    const keys = row.access?.menuAccess || []
    if (keys.length) return `${keys.length} menu items`
    return row.access?.roleCode || 'No access'
  }

  const shiftLabel = (row: Employee) => {
    if (row.shiftNames?.length) return row.shiftNames.join(', ')
    return row.defaultShiftName || 'No shift'
  }

  const baseRows = useMemo(
    () => (employees.data?.rows ?? []).filter((e) => (isOperators ? isFloorOperator(e) : !isFloorOperator(e))),
    [employees.data?.rows, isOperators],
  )

  const operatorRoleOf = (e: Employee): 'OPERATOR' | 'HELPER' => {
    const r = String(e.roleType || e.designation || '').trim().toUpperCase()
    return r === 'HELPER' ? 'HELPER' : 'OPERATOR'
  }

  const operatorStats = useMemo(() => {
    let operators = 0
    let helpers = 0
    let active = 0
    for (const e of baseRows) {
      if (operatorRoleOf(e) === 'HELPER') helpers++
      else operators++
      if (e.isActive) active++
    }
    return { total: baseRows.length, operators, helpers, active }
  }, [baseRows])

  const filtered = useMemo(() => {
    let result = baseRows
    if (isOperators && roleFilter !== 'all') {
      result = result.filter((e) => operatorRoleOf(e) === roleFilter)
    }
    if (teamsEnabled && teamFilter !== 'all') {
      if (teamFilter === 'none') {
        result = result.filter((e) => !e.teamId)
      } else {
        result = result.filter((e) => String(e.teamId) === teamFilter)
      }
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          (e.department && e.department.toLowerCase().includes(q)) ||
          (e.designation && e.designation.toLowerCase().includes(q)) ||
          (e.access?.outlet?.name && e.access.outlet.name.toLowerCase().includes(q)),
      )
    }
    const adminRoles = new Set(['ADMIN', 'FACTORY_MANAGER', 'MANAGEMENT', 'CEO'])
    const rankOf = (e: Employee) => {
      if (!e.isActive) return 4
      const isAdminDept = String(e.department || '').toLowerCase() === 'administration'
      const isAdminRole = adminRoles.has(String(e.access?.roleCode || e.roleType || '').toUpperCase())
      const hasActiveLogin = Boolean(e.access?.isActive)
      if ((isAdminRole || isAdminDept) && hasActiveLogin) return 0
      if (hasActiveLogin) return 1
      if (isAdminRole || isAdminDept) return 2
      return 3
    }
    return [...result].sort((a, b) => {
      const diff = rankOf(a) - rankOf(b)
      if (diff !== 0) return diff
      return a.name.localeCompare(b.name)
    })
  }, [baseRows, search, isOperators, teamFilter, teamsEnabled, roleFilter])

  const showMarketShops = authUser?.organization?.enableMarketShops !== false

  const columns = useMemo<ColumnDef<Employee>[]>(
    () => {
      const all: ColumnDef<Employee>[] = [
      {
        accessorKey: 'name',
        header: isOperators ? 'Operator' : 'Staff Member',
        cell: ({ row }) => {
          const e = row.original
          const effectiveRole = String(e.access?.roleCode || e.roleType || '').toUpperCase()
          const isAdminRow = effectiveRole === 'ADMIN'
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {isOperators ? (
                <>
                  <Link
                    to={`/operators/${e.id}`}
                    className="font-semibold text-xs text-zinc-900 hover:underline"
                  >
                    {e.name}
                  </Link>
                  <span
                    className={`inline-flex rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                      operatorRoleOf(e) === 'HELPER'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-sky-200 bg-sky-50 text-sky-800'
                    }`}
                  >
                    {operatorRoleOf(e) === 'HELPER' ? 'Helper' : 'Operator'}
                  </span>
                </>
              ) : (
                <p className="font-semibold text-xs text-zinc-900">{e.name}</p>
              )}
              {!isOperators && isAdminRow ? (
                <span className="inline-flex rounded bg-zinc-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
                  Admin
                </span>
              ) : null}
            </div>
          )
        },
      },
      {
        id: 'department',
        accessorKey: 'department',
        header: 'Department',
        cell: ({ row }) => (
          <div>
            {row.original.department ? (
              <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-800">
                {row.original.department}
              </span>
            ) : (
              <span className="text-[11px] text-zinc-400">Unassigned</span>
            )}
            {row.original.designation &&
            row.original.designation.toLowerCase() !==
              String(row.original.department || '').toLowerCase() ? (
              <p className="mt-0.5 text-[11px] text-zinc-400">{row.original.designation}</p>
            ) : null}
          </div>
        ),
      },
      ...(showMarketShops && !isOperators
        ? [
            {
              id: 'shop',
              header: 'Shop',
              cell: ({ row }: { row: { original: Employee } }) => {
                const outlet = row.original.access?.outlet
                return outlet?.name ? (
                  <div>
                    <p className="text-xs font-medium text-zinc-800">{outlet.name}</p>
                    {outlet.kind ? (
                      <p className="text-[10px] text-zinc-400">{kindLabel(outlet.kind)}</p>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-[11px] text-zinc-400">—</span>
                )
              },
            },
          ]
        : []),
      {
        id: 'shift',
        header: 'Shift',
        cell: ({ row }) => (
          <div>
            <p className="text-xs font-medium text-zinc-800">{shiftLabel(row.original)}</p>
            {canManage && (
              <button
                type="button"
                className="mt-0.5 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 hover:underline cursor-pointer"
                onClick={() => setShiftFor(row.original)}
              >
                Change shift
              </button>
            )}
          </div>
        ),
      },
      ...(teamsEnabled
        ? [
            {
              id: 'team',
              header: 'Team',
              cell: ({ row }: { row: { original: Employee } }) => {
                const team = row.original.team
                return (
                  <div>
                    {team ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                        style={
                          team.color
                            ? { backgroundColor: team.color + '22', borderColor: team.color + '66', color: team.color }
                            : undefined
                        }
                      >
                        <Users className="size-2.5" />
                        {team.name}
                      </span>
                    ) : (
                      <span className="text-[11px] text-zinc-400">No team</span>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        className="mt-0.5 block text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 hover:underline cursor-pointer"
                        onClick={() => setAssignTeamFor(row.original)}
                      >
                        {team ? 'Change team' : 'Assign team'}
                      </button>
                    )}
                  </div>
                )
              },
            },
          ]
        : []),
      {
        id: 'access',
        header: 'Login Access',
        cell: ({ row }) => {
          const a = row.original.access
          return (
            <div>
              {a ? (
                <>
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      a.isActive
                        ? 'bg-teal-50 text-teal-800 border border-teal-200'
                        : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                    }`}
                  >
                    {a.isActive ? 'Login on' : 'Login off'}
                  </span>
                  <p className="mt-0.5 text-[11px] text-zinc-500">{roleLabel(row.original)}</p>
                </>
              ) : (
                <span className="text-[11px] text-zinc-400">No login</span>
              )}
            </div>
          )
        },
      },
      ...(showOperatorTargets
        ? [
            {
              id: 'todayTarget',
              header: "Today's target",
              cell: ({ row }: { row: { original: Employee } }) => {
                const t = targetByEmployee.get(row.original.id)
                if (!t) {
                  return <span className="text-[11px] text-zinc-400">No output yet</span>
                }
                return (
                  <div className="text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold tabular-nums">
                        {t.actual} / {t.target} {t.unit}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          t.extra > 0
                            ? 'bg-emerald-50 text-emerald-800'
                            : t.met
                              ? 'bg-teal-50 text-teal-800'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {t.extra > 0 ? `+${t.extra} extra` : t.met ? 'Met' : 'In progress'}
                      </span>
                    </div>
                    {t.bonus > 0 ? (
                      <p className="text-[10px] font-medium text-teal-700">
                        Bonus {money(t.bonus)}
                      </p>
                    ) : null}
                  </div>
                )
              },
            },
          ]
        : []),
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              row.original.isActive
                ? 'bg-teal-50 text-teal-800 border border-teal-200'
                : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {row.original.isActive ? 'ACTIVE' : 'INACTIVE'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            {isOperators && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs font-semibold"
                onClick={() => navigate(`/operators/${row.original.id}`)}
              >
                <Eye className="size-3 mr-1" />
                View
              </Button>
            )}
            {canManage && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs font-semibold"
                onClick={() => (isOperators ? setEditStaff(row.original) : navigate(`/staff/${row.original.id}`))}
              >
                <Pencil className="size-3 mr-1" />
                Edit
              </Button>
            )}
            {canManage && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                onClick={() => {
                  setDeleteError(null)
                  setDeletingStaff(row.original)
                }}
              >
                <Trash2 className="size-3 mr-1" />
                Delete
              </Button>
            )}
          </div>
        ),
      },
    ]
    return all
  },
    [canManage, canAccess, isOperators, teamsEnabled, navigate, teams, setAssignTeamFor]
  )

  return (
    <div className="space-y-2.5">
      {/* Search & filters bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <Input
              className="pl-8 h-8 text-xs w-full"
              placeholder={isOperators ? 'Search name…' : 'Search name, department…'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {isOperators && (
            <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as 'all' | 'OPERATOR' | 'HELPER')}>
              <SelectTrigger className="h-8 text-xs w-36 bg-white">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All roles ({operatorStats.total})</SelectItem>
                <SelectItem value="OPERATOR" className="text-xs">Operators ({operatorStats.operators})</SelectItem>
                <SelectItem value="HELPER" className="text-xs">Helpers ({operatorStats.helpers})</SelectItem>
              </SelectContent>
            </Select>
          )}
          {teamsEnabled && teams.length > 0 && (
            <Select value={teamFilter} onValueChange={setTeamFilter}>
              <SelectTrigger className="h-8 text-xs w-40">
                <SelectValue placeholder="All teams" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All teams</SelectItem>
                <SelectItem value="none">No team</SelectItem>
                {teams.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full inline-block" style={{ backgroundColor: t.color || '#6b7280' }} />
                      {t.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        {!isOperators && (
          <div className="text-xs text-zinc-500">
            {filtered.length} staff member{filtered.length === 1 ? '' : 's'}
          </div>
        )}
      </div>

      {/* CustomTable1 with card removed around it */}
      <CustomTable1
        columns={columns}
        data={filtered}
        loading={employees.isLoading}
        card
      />

      {/* Shift Panel Dialog */}
      {shiftFor && (
        <Dialog open={Boolean(shiftFor)} onOpenChange={(open) => !open && setShiftFor(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Shifts · {shiftFor.name}</DialogTitle>
              <DialogDescription>
                Select which shift(s) this worker is assigned to.
              </DialogDescription>
            </DialogHeader>

            <ShiftPanelForm
              employee={shiftFor}
              shifts={employees.data?.shifts ?? []}
              onClose={() => setShiftFor(null)}
              onSaved={() => {
                setShiftFor(null)
                queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
                queryClient.invalidateQueries({ queryKey: ['masters-employees'] })
                queryClient.invalidateQueries({ queryKey: ['attendance'] })
              }}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Edit Staff Dialog */}
      {editStaff && (
        <Dialog open={Boolean(editStaff)} onOpenChange={(open) => !open && setEditStaff(null)}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {isOperators ? 'Edit operator' : 'Edit staff member'} · {editStaff.name}
              </DialogTitle>
              <DialogDescription>
                {isOperators
                  ? 'Update name, wage rate, shifts, and factory when this site has sub-factories.'
                  : 'Update name, wage rate, and shifts. Wages are calculated on Payroll from attendance.'}
              </DialogDescription>
            </DialogHeader>

            <EditEmployeeForm
              kind={directory}
              employee={editStaff}
              payTypes={employees.data?.payTypes ?? []}
              employmentTypes={employees.data?.employmentTypes ?? []}
              shifts={employees.data?.shifts ?? []}
              onClose={() => setEditStaff(null)}
              onSaved={() => {
                setEditStaff(null)
                queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
                queryClient.invalidateQueries({ queryKey: ['masters-employees'] })
                queryClient.invalidateQueries({ queryKey: ['processing-wallet-holders'] })
                queryClient.invalidateQueries({ queryKey: ['processing-wallets'] })
                queryClient.invalidateQueries({ queryKey: ['attendance'] })
              }}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Staff Dialog */}
      {deletingStaff && (
        <Dialog open={Boolean(deletingStaff)} onOpenChange={(open) => !open && setDeletingStaff(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-red-600 flex items-center gap-2">
                <Trash2 className="size-4" />
                Delete {isOperators ? 'Operator' : 'Staff Member'}
              </DialogTitle>
              <DialogDescription>
                Are you sure you want to delete <strong className="text-zinc-900">{deletingStaff.name}</strong>?
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs text-zinc-600">
              {deletingStaff.access && (
                <div className="rounded-lg bg-amber-50 p-3 border border-amber-200 text-amber-900 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5 text-amber-800">
                    Staff Login Account Active
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    This staff member has an active system login account with role <span className="font-semibold">{deletingStaff.access.roleCode}</span> ({deletingStaff.access.email}). Deleting them will also permanently remove their system access.
                  </p>
                </div>
              )}
              <p>
                This action will delete the staff record, attendance history, and payroll associations. This action cannot be undone.
              </p>

              {deleteError && (
                <p className="rounded-md bg-red-50 p-2.5 text-xs text-red-700 border border-red-200 font-medium">
                  {deleteError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={isDeleting}
                onClick={() => {
                  setDeletingStaff(null)
                  setDeleteError(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-8 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white"
                disabled={isDeleting}
                onClick={handleDeleteStaff}
              >
        {isDeleting ? 'Deleting…' : isOperators ? 'Delete operator' : 'Delete staff member'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Manage Teams Dialog */}
      {teamsEnabled && (
        <ManageTeamsDialog
          open={manageTeams}
          onClose={() => setManageTeams(false)}
          teams={teams}
          shifts={employees.data?.shifts ?? []}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['operator-teams'] })
            queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
            queryClient.invalidateQueries({ queryKey: ['teams-roster-operators'] })
            queryClient.invalidateQueries({ queryKey: ['team-performance'] })
          }}
        />
      )}

      {/* Assign Team Dialog */}
      {teamsEnabled && assignTeamFor && (
        <AssignTeamDialog
          open={Boolean(assignTeamFor)}
          employee={assignTeamFor}
          teams={teams}
          shifts={employees.data?.shifts ?? []}
          onClose={() => setAssignTeamFor(null)}
          onSaved={() => {
            setAssignTeamFor(null)
            queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
            queryClient.invalidateQueries({ queryKey: ['operator-teams'] })
            queryClient.invalidateQueries({ queryKey: ['teams-roster-operators'] })
            queryClient.invalidateQueries({ queryKey: ['team-performance'] })
          }}
        />
      )}
    </div>
  )
}

// ─── Manage Teams Dialog ──────────────────────────────────────────────────────

function ManageTeamsDialog({
  open,
  onClose,
  teams,
  shifts,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  teams: OperatorTeam[]
  shifts: ShiftOption[]
  onSaved: () => void
}) {
  const queryClient = useQueryClient()

  // Colour is assigned by the backend — nothing colour-related is chosen here.
  const [newName, setNewName] = useState('')
  const [newShiftIds, setNewShiftIds] = useState<number[]>([])
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editShiftIds, setEditShiftIds] = useState<number[]>([])
  const [propagate, setPropagate] = useState(false)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const toggleShift = (id: number, current: number[], set: (v: number[]) => void) => {
    set(current.includes(id) ? current.filter((s) => s !== id) : [...current, id])
  }

  const handleCreate = async () => {
    if (!newName.trim()) return
    setCreateError(null)
    setCreating(true)
    try {
      await api.post('/labour/teams', { name: newName.trim(), shiftIds: newShiftIds })
      setNewName('')
      setNewShiftIds([])
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string } } }).response?.data
      setCreateError(body?.err || 'Failed to create team')
    } finally {
      setCreating(false)
    }
  }

  const handleSaveEdit = async (id: number) => {
    if (!editName.trim()) return
    setSavingId(id)
    try {
      await api.patch(`/labour/teams/${id}`, {
        name: editName.trim(),
        shiftIds: editShiftIds,
        propagateShifts: propagate,
      })
      setEditingId(null)
      setPropagate(false)
      queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string } } }).response?.data
      alert(body?.err || 'Failed to update team')
    } finally {
      setSavingId(null)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this team? Operators will be unassigned but not deleted.')) return
    setDeletingId(id)
    try {
      await api.delete(`/labour/teams/${id}`)
      queryClient.invalidateQueries({ queryKey: ['operator-teams'] })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string } } }).response?.data
      alert(body?.err || 'Failed to delete team')
    } finally {
      setDeletingId(null)
    }
  }

  const shiftName = (id: number) => shifts.find((s) => s.id === id)?.name ?? String(id)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="size-4" />
            Manage operator teams
          </DialogTitle>
          <DialogDescription>
            Create and name teams, set a default shift, and assign people from the list.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Create new team */}
          <div className="rounded-lg border border-zinc-200 p-3 space-y-2.5">
            <p className="text-xs font-semibold text-zinc-700">New team</p>
            <div className="flex items-center gap-2">
              <Input
                className="h-8 text-xs flex-1"
                placeholder="e.g. Team A"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              />
              <Button
                size="sm"
                className="h-8 px-3 text-xs font-semibold gap-1 shrink-0"
                disabled={creating || !newName.trim()}
                onClick={handleCreate}
              >
                <Plus className="size-3" />
                Add
              </Button>
            </div>
            {/* Shifts (optional) */}
            {shifts.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-zinc-600">Default shifts <span className="font-normal text-zinc-400">(optional)</span></p>
                <div className="flex flex-wrap gap-1.5">
                  {shifts.map((s) => (
                    <button key={s.id} type="button"
                      onClick={() => toggleShift(s.id, newShiftIds, setNewShiftIds)}
                      className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
                        newShiftIds.includes(s.id)
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {createError && <p className="text-xs text-red-600">{createError}</p>}
          </div>

          {/* Existing teams */}
          {teams.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-zinc-700">Existing teams ({teams.length})</p>
              <div className="rounded-lg border border-zinc-200 divide-y divide-zinc-100">
                {teams.map((team) => (
                  <div key={team.id} className="px-3 py-2.5">
                    {editingId === team.id ? (
                      <div className="space-y-2.5">
                        <Input
                          className="h-7 text-xs"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          autoFocus
                        />
                        {/* Shifts */}
                        {shifts.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-medium text-zinc-600">Team shifts</p>
                            <div className="flex flex-wrap gap-1.5">
                              {shifts.map((s) => (
                                <button key={s.id} type="button"
                                  onClick={() => toggleShift(s.id, editShiftIds, setEditShiftIds)}
                                  className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
                                    editShiftIds.includes(s.id)
                                      ? 'border-zinc-900 bg-zinc-900 text-white'
                                      : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50'
                                  }`}
                                >
                                  {s.name}
                                </button>
                              ))}
                            </div>
                            {editShiftIds.length > 0 && (
                              <label className="flex items-center gap-1.5 text-xs text-zinc-700 cursor-pointer mt-1">
                                <input
                                  type="checkbox"
                                  checked={propagate}
                                  onChange={(e) => setPropagate(e.target.checked)}
                                  className="size-3.5 accent-zinc-900"
                                />
                                Apply these shifts to everyone in this team
                              </label>
                            )}
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <Button size="sm" className="h-7 px-2.5 text-xs" disabled={savingId === team.id} onClick={() => handleSaveEdit(team.id)}>
                            {savingId === team.id ? 'Saving…' : 'Save'}
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { setEditingId(null); setPropagate(false) }}>
                            <X className="size-3" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="size-3 rounded-full shrink-0" style={{ backgroundColor: team.color || '#6b7280' }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-zinc-800 truncate">{team.name}</p>
                          {(team.shiftIds?.length ?? 0) > 0 && (
                            <p className="text-[11px] text-zinc-500 truncate">
                              Shifts: {team.shiftIds!.map(shiftName).join(', ')}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] text-zinc-400 shrink-0">
                          {team.members?.length ?? 0} members
                        </span>
                        <button type="button"
                          className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 hover:underline shrink-0"
                          onClick={() => {
                            setEditingId(team.id)
                            setEditName(team.name)
                            setEditShiftIds(team.shiftIds || [])
                            setPropagate(false)
                          }}
                        >
                          Edit
                        </button>
                        <button type="button"
                          className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline shrink-0"
                          disabled={deletingId === team.id}
                          onClick={() => handleDelete(team.id)}
                        >
                          {deletingId === team.id ? '…' : 'Delete'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2 border-t border-zinc-100">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─── Assign Team Dialog ───────────────────────────────────────────────────────

function AssignTeamDialog({
  open,
  employee,
  teams,
  shifts,
  onClose,
  onSaved,
}: {
  open: boolean
  employee: Employee
  teams: OperatorTeam[]
  shifts: ShiftOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    employee.teamId ? String(employee.teamId) : 'none',
  )
  const [applyShifts, setApplyShifts] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedTeam = teams.find((t) => String(t.id) === selectedTeamId)
  const teamHasShifts = (selectedTeam?.shiftIds?.length ?? 0) > 0
  const shiftNames = (selectedTeam?.shiftIds ?? [])
    .map((id) => shifts.find((s) => s.id === id)?.name ?? String(id))
    .join(', ')

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      const teamId = selectedTeamId === 'none' ? null : Number(selectedTeamId)
      await api.patch(`/labour/employees/${employee.id}/team`, {
        teamId,
        applyShifts: teamId ? applyShifts : false,
      })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string } } }).response?.data
      setError(body?.err || 'Failed to update team')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Assign team · {employee.name}</DialogTitle>
          <DialogDescription>
            Choose the team this operator belongs to, or remove them from their current team.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-zinc-700">Team</Label>
            <Select value={selectedTeamId} onValueChange={(v) => { setSelectedTeamId(v); setApplyShifts(true) }}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select team…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">
                  <span className="text-zinc-500">— No team —</span>
                </SelectItem>
                {teams.filter((t) => t.isActive !== false).map((team) => (
                  <SelectItem key={team.id} value={String(team.id)}>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full inline-block" style={{ backgroundColor: team.color || '#6b7280' }} />
                      {team.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {teamHasShifts && (
            <div className="rounded-lg bg-zinc-50 border border-zinc-200 px-3 py-2.5 space-y-1.5">
              <p className="text-[11px] text-zinc-600">
                <span className="font-semibold">{selectedTeam?.name}</span> has shifts: <span className="font-medium">{shiftNames}</span>
              </p>
              <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyShifts}
                  onChange={(e) => setApplyShifts(e.target.checked)}
                  className="size-3.5 accent-zinc-900"
                />
                Apply team shifts to this operator
              </label>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{error}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>Cancel</Button>
          <Button size="sm" className="h-8 text-xs font-semibold" disabled={saving} onClick={handleSave}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
// ─── Teams View (tab) ─────────────────────────────────────────────────────────

function TeamsView({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [manageOpen, setManageOpen] = useState(false)
  const [viewTeamId, setViewTeamId] = useState<number | null>(null)
  const [pickerTeam, setPickerTeam] = useState<OperatorTeam | null>(null)
  const [search, setSearch] = useState('')

  const teamsQuery = useQuery({
    queryKey: ['operator-teams'],
    queryFn: async () => {
      const { data } = await api.get('/labour/teams')
      return data.data as OperatorTeam[]
    },
  })

  const employeesQuery = useQuery({
    queryKey: ['teams-roster-operators'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      return (Array.isArray(data?.data) ? data.data : []) as Array<{
        id: number
        name: string
        firstname?: string
        lastname?: string
        roleType?: string
        designation?: string
        directoryKind?: string | null
        teamId?: number | null
      }>
    },
  })

  const shiftsQuery = useQuery({
    queryKey: ['teams-shifts'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      return (Array.isArray(data?.shifts) ? data.shifts : []) as ShiftOption[]
    },
  })
  const shifts = shiftsQuery.data ?? []
  const teams = teamsQuery.data ?? []

  const allMembers = employeesQuery.data ?? []

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = [...teams].sort((a, b) => a.name.localeCompare(b.name))
    if (!q) return rows
    return rows.filter((t) => t.name.toLowerCase().includes(q))
  }, [teams, search])

  const viewTeam = viewTeamId != null ? teams.find((t) => t.id === viewTeamId) || null : null

  const invalidateTeams = () => {
    queryClient.invalidateQueries({ queryKey: ['operator-teams'] })
    queryClient.invalidateQueries({ queryKey: ['team-performance'] })
    queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
    queryClient.invalidateQueries({ queryKey: ['teams-roster-operators'] })
  }

  const handleRemoveMember = async (team: OperatorTeam, member: { id: number; name: string }) => {
    if (!confirm(`Remove ${member.name} from ${team.name}?`)) return
    try {
      await api.patch(`/labour/employees/${member.id}/team`, { teamId: null })
      invalidateTeams()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string } } }).response?.data
      alert(body?.err || 'Failed to remove member')
    }
  }

  const columns = useMemo<ColumnDef<OperatorTeam>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Team',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span
              className="size-2.5 rounded-full shrink-0"
              style={{ backgroundColor: row.original.color || '#6b7280' }}
            />
            <span className="font-semibold text-xs text-zinc-900">{row.original.name}</span>
          </div>
        ),
      },
      {
        id: 'operators',
        header: 'Members',
        cell: ({ row }) => {
          const count = row.original.members?.length ?? 0
          return (
            <span className="text-xs tabular-nums text-zinc-700">
              {count} member{count === 1 ? '' : 's'}
            </span>
          )
        },
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              row.original.isActive !== false
                ? 'bg-teal-50 text-teal-800 border border-teal-200'
                : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {row.original.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs font-semibold"
              onClick={() => setViewTeamId(row.original.id)}
            >
              <Eye className="size-3 mr-1" />
              View
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
          <Input
            className="pl-8 h-8 text-xs w-full"
            placeholder="Search team…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5"
              onClick={() => setManageOpen(true)}
            >
              <Users className="size-3.5" />
              Manage teams
            </Button>
          )}
          <div className="text-xs text-zinc-500">
            {filtered.length} team{filtered.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      <CustomTable1
        columns={columns}
        data={filtered}
        loading={teamsQuery.isLoading}
        card
      />

      {viewTeam && (
        <Dialog open onOpenChange={(open) => !open && setViewTeamId(null)}>
          <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: viewTeam.color || '#6b7280' }}
                />
                {viewTeam.name}
              </DialogTitle>
              <DialogDescription>
                {(viewTeam.members?.length ?? 0)} member{(viewTeam.members?.length ?? 0) === 1 ? '' : 's'} in this team.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-lg border border-zinc-200 divide-y divide-zinc-100">
              {(viewTeam.members || []).length === 0 ? (
                <p className="px-3 py-6 text-xs text-zinc-400 text-center">No members in this team yet.</p>
              ) : (
                (viewTeam.members || []).map((member) => (
                  <div key={member.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 truncate">{member.name}</p>
                      {!member.isActive && <p className="text-[10px] text-zinc-400">Inactive</p>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs font-semibold"
                        onClick={() => navigate(member.isOperator ? `/operators/${member.id}` : `/staff/${member.id}`)}
                      >
                        <Eye className="size-3 mr-1" />
                        View
                      </Button>
                      {canManage && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                          onClick={() => handleRemoveMember(viewTeam, member)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
              {canManage && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs font-semibold gap-1.5"
                  onClick={() => setPickerTeam(viewTeam)}
                >
                  <Plus className="size-3.5" />
                  Add member
                </Button>
              )}
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setViewTeamId(null)}>
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <ManageTeamsDialog
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        teams={teams}
        shifts={shifts}
        onSaved={() => invalidateTeams()}
      />

      {pickerTeam && (
        <AddMemberDialog
          team={pickerTeam}
          operators={allMembers.map((e) => ({
            id: e.id,
            name: e.name || `${e.firstname || ''} ${e.lastname || ''}`.trim(),
            teamId: e.teamId ?? null,
            roleLabel:
              ROLE_OPTIONS.find((r) => r.code === String(e.roleType || '').toUpperCase())?.label ||
              e.designation ||
              e.roleType ||
              '',
          }))}
          onClose={() => setPickerTeam(null)}
          onSaved={() => {
            invalidateTeams()
          }}
        />
      )}
    </div>
  )
}

// ─── Add Member Dialog ────────────────────────────────────────────────────────

function AddMemberDialog({
  team,
  operators,
  onClose,
  onSaved,
}: {
  team: OperatorTeam
  operators: Array<{ id: number; name: string; teamId: number | null; roleLabel?: string }>
  onClose: () => void
  onSaved: () => void
}) {
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const memberIds = new Set((team.members || []).map((m) => m.id))
  // Candidates: anyone not already in this team. People in other teams can be moved here.
  const candidates = operators
    .filter((o) => !memberIds.has(o.id))
    .filter((o) => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return o.name.toLowerCase().includes(q) || String(o.roleLabel || '').toLowerCase().includes(q)
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  const handleAdd = async (operatorId: number, _currentTeamId: number | null) => {
    setBusyId(operatorId)
    setError(null)
    try {
      await api.patch(`/labour/employees/${operatorId}/team`, {
        teamId: team.id,
        applyShifts: (team.shiftIds?.length ?? 0) > 0,
      })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string } } }).response?.data
      setError(body?.err || 'Failed to add member')
      setBusyId(null)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="size-3 rounded-full" style={{ backgroundColor: team.color || '#6b7280' }} />
            Add member · {team.name}
          </DialogTitle>
          <DialogDescription>
            Pick anyone to join this team. People already in another team will be moved here.
            {(team.shiftIds?.length ?? 0) > 0 && ' Team shifts will be applied automatically.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <Input
              className="pl-8 h-8 text-xs w-full"
              placeholder="Search name or role…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
            />
          </div>

          {error && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{error}</p>
          )}

          <div className="rounded-lg border border-zinc-200 divide-y divide-zinc-100 max-h-72 overflow-y-auto">
            {candidates.length === 0 ? (
              <p className="px-3 py-6 text-xs text-zinc-400 text-center">
                {search.trim() ? 'No people match your search.' : 'Everyone is already in this team.'}
              </p>
            ) : (
              candidates.map((o) => (
                <div key={o.id} className="flex items-center gap-2 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-zinc-800 truncate">{o.name}</p>
                    {o.roleLabel ? <p className="text-[10px] text-zinc-400 truncate">{o.roleLabel}</p> : null}
                    {o.teamId && (
                      <p className="text-[10px] text-amber-700">
                        in another team · will be moved
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="h-7 px-2.5 text-xs font-semibold shrink-0"
                    disabled={busyId === o.id}
                    onClick={() => handleAdd(o.id, o.teamId)}
                  >
                    {busyId === o.id ? 'Adding…' : 'Add'}
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-zinc-100">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function AccessPanelForm({
  employee,
  menuItems = SIDEBAR_MENU_ACCESS,
  outlets = [],
  onClose,
  onSaved,
}: {
  employee: Employee
  menuItems?: MenuAccessItem[]
  outlets?: OutletOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const [email, setEmail] = useState(employee.access?.email || '')
  const [username, setUsername] = useState(employee.access?.username || '')
  const [password, setPassword] = useState('')
  const [isActive, setIsActive] = useState(employee.access?.isActive !== false)
  const [department, setDepartment] = useState(employee.department || 'Production')
  const [role, setRole] = useState(
    employee.access?.roleCode ||
      (isFloorOperator(employee)
        ? String(employee.roleType || 'OPERATOR').toUpperCase()
        : String(employee.roleType || 'PROD_SUPERVISOR').toUpperCase()),
  )
  const [outletId, setOutletId] = useState(
    employee.access?.outletCustomerId ? String(employee.access.outletCustomerId) : 'none',
  )
  const [selected, setSelected] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    const keys = employee.access?.menuAccess || []
    for (const item of menuItems) {
      if (userHasMenuKey(keys, item.key)) initial[item.key] = true
    }
    return initial
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const groups = Array.from(new Set(menuItems.map((item) => item.group)))

  const toggle = (key: string) => {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleRoleChange = (newRole: string) => {
    setRole(newRole)
    const defaults = ROLE_DEFAULT_MENU_ACCESS[newRole]
    if (defaults && defaults.length > 0) {
      const next: Record<string, boolean> = {}
      for (const key of defaults) next[key] = true
      setSelected(next)
    }
    if (newRole === 'OUTLET_SELLER' && employee.department !== 'Sales') {
      setDepartment('Sales')
    }
  }

  const setGroup = (group: string, on: boolean) => {
    setSelected((prev) => {
      const next = { ...prev }
      for (const item of menuItems) {
        if (item.group === group) next[item.key] = on
      }
      return next
    })
  }

  const submit = async () => {
    setError(null)
    setSaving(true)
    const menuAccess =
      outletId === 'none' ? Object.keys(selected).filter((key) => selected[key]) : ['distributors']
    try {
      await api.put(`/labour/employees/${employee.id}/access`, {
        email,
        username: username || undefined,
        password: password || undefined,
        isActive,
        roleCode: role,
        department,
        menuAccess,
        outletCustomerId: outletId === 'none' ? null : Number(outletId),
      })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not save access'))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4 mt-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs mb-1 block">Department</Label>
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Select department" />
            </SelectTrigger>
            <SelectContent>
              {DEPARTMENT_OPTIONS.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">Role</Label>
          <Select value={role} onValueChange={handleRoleChange}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Select role" />
            </SelectTrigger>
            <SelectContent>
              {rolesForDirectory(isFloorOperator(employee) ? 'operators' : 'staff').map((r) => (
                <SelectItem key={r.code} value={r.code}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs mb-1 block">Assigned shop / distributor</Label>
          <Select
            value={outletId}
            onValueChange={(val) => {
              setOutletId(val)
              if (val !== 'none') {
                setSelected((prev) => ({ ...prev, distributors: true, sales: false }))
                if (role !== 'OUTLET_SELLER') setRole('OUTLET_SELLER')
              }
            }}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Office user — sees all distributors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None — office / factory (sees all)</SelectItem>
              {outlets.map((outlet) => (
                <SelectItem key={outlet.id} value={String(outlet.id)}>
                  {outlet.name} ({outlet.code}) · {kindLabel(outlet.kind)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1 text-[11px] text-zinc-500">
            Pick an internal distributor or market shop. Pages are granted automatically. Leave
            this on None for office staff, then tick the factory pages they need.
          </p>
        </div>
        <div>
          <Label className="text-xs mb-1 block">Login email</Label>
          <Input
            type="email"
            className="h-8 text-xs"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@factory.com"
          />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Username</Label>
          <Input
            className="h-8 text-xs"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Defaults from email"
          />
        </div>
        <div>
          <Label className="text-xs mb-1 block">
            {employee.access ? 'Update password' : 'Password'}
          </Label>
          <Input
            type="password"
            className="h-8 text-xs"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={employee.access ? 'Update password (leave blank to keep current)' : 'Set login password (min 8 characters, letter and number)'}
          />
        </div>
        <div className="flex items-center gap-2 pt-5">
          <input
            type="checkbox"
            id="accActive"
            className="rounded border-zinc-300"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          <Label htmlFor="accActive" className="text-xs cursor-pointer">
            Login account is active
          </Label>
        </div>
      </div>

      {outletId === 'none' && (
      <div className="pt-2 border-t border-zinc-100">
        <p className="text-xs font-semibold text-zinc-900 mb-2">Permitted menu pages</p>
        <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
          {groups.map((group) => {
            const items = menuItems.filter((i) => i.group === group)
            const allChecked = items.every((i) => selected[i.key])
            return (
              <div key={group} className="rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-2.5">
                <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-zinc-200">
                  <span className="font-semibold text-xs text-zinc-900">{group}</span>
                  <button
                    type="button"
                    onClick={() => setGroup(group, !allChecked)}
                    className="text-[11px] font-medium text-zinc-600 hover:text-zinc-900"
                  >
                    {allChecked ? 'Deselect all' : 'Select all'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {items.map((item) => (
                    <label key={item.key} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selected[item.key])}
                        onChange={() => toggle(item.key)}
                        className="rounded border-zinc-300"
                      />
                      <span className="text-zinc-700">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      )}

      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" className="h-8 text-xs font-semibold" disabled={saving} onClick={submit}>
          {saving ? 'Saving…' : 'Save access'}
        </Button>
      </div>
    </div>
  )
}

function ShiftPanelForm({
  employee,
  shifts,
  onClose,
  onSaved,
}: {
  employee: Employee
  shifts: ShiftOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const [selected, setSelected] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {}
    for (const id of employee.shiftIds || []) initial[id] = true
    return initial
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setError(null)
    setSaving(true)
    const shiftIds = Object.keys(selected)
      .filter((k) => selected[Number(k)])
      .map(Number)
    try {
      await api.put(`/labour/employees/${employee.id}/shifts`, { shiftIds })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      setError(String((body && body.err) || 'Could not save shifts'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4 mt-2">
      <div className="grid gap-2">
        {shifts.map((shift) => (
          <label
            key={shift.id}
            className="flex items-center gap-2.5 p-2.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={Boolean(selected[shift.id])}
              onChange={() => setSelected((prev) => ({ ...prev, [shift.id]: !prev[shift.id] }))}
              className="rounded border-zinc-300"
            />
            <div>
              <p className="text-xs font-semibold text-zinc-900">{shift.name}</p>
              {shift.startTime && shift.endTime && (
                <p className="text-[11px] text-zinc-500">
                  {shift.startTime} – {shift.endTime}
                </p>
              )}
            </div>
          </label>
        ))}
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" className="h-8 text-xs font-semibold" disabled={saving} onClick={submit}>
          {saving ? 'Saving…' : 'Update shifts'}
        </Button>
      </div>
    </div>
  )
}

export function NewEmployeeForm({
  kind = 'staff',
  payTypes,
  employmentTypes,
  shifts,
  onSaved,
}: {
  kind?: 'staff' | 'operators'
  payTypes: string[]
  employmentTypes: string[]
  shifts: ShiftOption[]
  onSaved: (created?: { id: number }) => void | Promise<void>
}) {
  const isOperators = kind === 'operators'
  const [form, setForm] = useState({
    firstname: '',
    lastname: '',
    phone: '',
    department: 'Production',
    designation: isOperators ? 'Operator' : 'Worker',
    roleType: isOperators ? 'OPERATOR' : 'WORKER',
    employmentType: 'PERMANENT',
    payType: 'DAILY',
    payRate: '',
    overtimeRate: '',
  })
  const [selectedShifts, setSelectedShifts] = useState<Record<number, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    const shiftIds = Object.keys(selectedShifts)
      .filter((key) => selectedShifts[Number(key)])
      .map(Number)
    try {
      const { data } = await api.post('/labour/employees', {
        firstname: form.firstname.trim(),
        lastname: form.lastname.trim(),
        phone: form.phone.trim() || null,
        department: isOperators ? 'Production' : form.department,
        designation: form.designation,
        roleType: form.roleType,
        directoryKind: isOperators ? 'operators' : 'staff',
        employmentType: form.employmentType,
        payType: form.payType,
        payRate: form.payRate ? Number(form.payRate) : 0,
        overtimeRate: form.overtimeRate ? Number(form.overtimeRate) : 0,
        shiftIds,
      })
      await onSaved(data?.data)
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not save the staff member'))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 mt-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label className="text-xs mb-1 block">First name</Label>
          <Input className="h-8 text-xs" required value={form.firstname} onChange={set('firstname')} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Surname</Label>
          <Input className="h-8 text-xs" required value={form.lastname} onChange={set('lastname')} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Phone</Label>
          <Input className="h-8 text-xs" value={form.phone} onChange={set('phone')} />
        </div>
        {!isOperators && (
            <div>
              <Label className="text-xs mb-1 block">Department</Label>
              <Select
                value={form.department}
                onValueChange={(val) => setForm((prev) => ({ ...prev, department: val }))}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {DEPARTMENT_OPTIONS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        )}
            <div>
              <Label className="text-xs mb-1 block">Role</Label>
              <Select
                value={form.roleType}
                onValueChange={(val) => {
                  const match = ROLE_OPTIONS.find((r) => r.code === val)
                  setForm((prev) => ({
                    ...prev,
                    roleType: val,
                    designation: match?.label || val,
                    payType: payTypeForRole(val, prev.payType),
                  }))
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {rolesForDirectory(isOperators ? 'operators' : 'staff').map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        <div>
          <Label className="text-xs mb-1 block">Employment type</Label>
          <Select
            value={form.employmentType}
            onValueChange={(val) => setForm((prev) => ({ ...prev, employmentType: val }))}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {employmentTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">How are they paid?</Label>
          <Select
            value={form.payType}
            onValueChange={(val) => setForm((prev) => ({ ...prev, payType: val }))}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {payTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {PAY_TYPE_LABEL[t] ?? t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">
            {payRateLabel(form.payType)}
          </Label>
          <Input
            className="h-8 text-xs"
            type="number"
            inputMode="decimal"
            value={form.payRate}
            onChange={set('payRate')}
            placeholder={payRatePlaceholder(form.payType)}
          />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Overtime rate (₦/hr)</Label>
          <Input
            className="h-8 text-xs"
            type="number"
            inputMode="decimal"
            value={form.overtimeRate}
            onChange={set('overtimeRate')}
          />
        </div>
      </div>

      <div className="pt-2 border-t border-zinc-100">
        <p className="text-xs font-semibold text-zinc-900 mb-1">Assigned shifts</p>
        <p className="text-[11px] text-zinc-500 mb-2">
          Needed so they appear on the Attendance sheet for that shift.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {shifts.map((s) => (
            <label
              key={s.id}
              className="flex items-center gap-2 p-2 rounded-lg border border-zinc-200 hover:bg-zinc-50 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean(selectedShifts[s.id])}
                onChange={() =>
                  setSelectedShifts((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                }
                className="rounded border-zinc-300"
              />
              <span className="text-xs font-medium text-zinc-800">{s.name}</span>
            </label>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
        <Button
          type="submit"
          size="sm"
          className="h-8 text-xs font-semibold"
          disabled={saving || !form.firstname || !form.lastname}
        >
          {saving ? 'Saving…' : isOperators ? 'Save operator' : 'Save staff member'}
        </Button>
      </div>
    </form>
  )
}

function EditEmployeeForm({
  kind = 'staff',
  employee,
  payTypes,
  employmentTypes,
  shifts,
  onClose,
  onSaved,
}: {
  kind?: 'staff' | 'operators'
  employee: Employee
  payTypes: string[]
  employmentTypes: string[]
  shifts: ShiftOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const isOperators = kind === 'operators'
  const user = useAuthStore((s) => s.user)
  const currentOrgId = Number(user?.organization?.id || 0)
  const parentId = Number(user?.organization?.parentId || 0)
  const siblingFactories = (user?.accessibleFactories || []).filter(
    (factory) =>
      factory.factoryType !== 'GROUP' &&
      parentId > 0 &&
      Number(factory.parentId) === parentId,
  )
  const canMoveFactory = isOperators && Boolean(user?.isGroupAdmin) && siblingFactories.length > 1
  const nameParts = (employee.name || '').trim().split(' ')
  const defaultFirst = employee.firstname || nameParts[0] || ''
  const defaultLast = employee.lastname || nameParts.slice(1).join(' ') || ''

  const [factoryId, setFactoryId] = useState(String(currentOrgId || ''))
  const [form, setForm] = useState({
    firstname: defaultFirst,
    lastname: defaultLast,
    phone: employee.phone || '',
    department: employee.department || 'Production',
    designation: employee.designation || 'Worker',
    roleType: String(employee.roleType || (isOperators ? 'OPERATOR' : 'WORKER')).toUpperCase(),
    employmentType: employee.employmentType || 'PERMANENT',
    payType: employee.payType || 'DAILY',
    payRate: String(employee.payRate ?? ''),
    overtimeRate: String(employee.overtimeRate ?? ''),
    isActive: employee.isActive !== false,
  })

  const [selectedShifts, setSelectedShifts] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {}
    for (const id of employee.shiftIds || []) initial[id] = true
    if (!Object.keys(initial).length && employee.defaultShiftId) {
      initial[employee.defaultShiftId] = true
    }
    return initial
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    const shiftIds = Object.keys(selectedShifts)
      .filter((key) => selectedShifts[Number(key)])
      .map(Number)
    try {
      await api.patch(`/labour/employees/${employee.id}`, {
        firstname: form.firstname.trim(),
        lastname: form.lastname.trim(),
        phone: form.phone.trim() || null,
        department: isOperators ? 'Production' : form.department,
        designation: form.designation,
        roleType: form.roleType,
        directoryKind: isOperators ? 'operators' : 'staff',
        employmentType: form.employmentType,
        payType: form.payType,
        payRate: form.payRate ? Number(form.payRate) : 0,
        overtimeRate: form.overtimeRate ? Number(form.overtimeRate) : 0,
        isActive: form.isActive,
        shiftIds,
      })
      const nextFactoryId = Number(factoryId)
      if (canMoveFactory && nextFactoryId > 0 && nextFactoryId !== currentOrgId) {
        await api.patch(`/group/employees/${currentOrgId}/${employee.id}`, {
          organizationId: nextFactoryId,
        })
      }
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not update the staff member'))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 mt-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label className="text-xs mb-1 block">First name</Label>
          <Input className="h-8 text-xs" required value={form.firstname} onChange={set('firstname')} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Surname</Label>
          <Input className="h-8 text-xs" required value={form.lastname} onChange={set('lastname')} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Phone</Label>
          <Input className="h-8 text-xs" value={form.phone} onChange={set('phone')} />
        </div>
        {canMoveFactory ? (
          <div>
            <Label className="text-xs mb-1 block">Factory</Label>
            <Select value={factoryId} onValueChange={setFactoryId}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select factory" />
              </SelectTrigger>
              <SelectContent>
                {siblingFactories.map((factory) => (
                  <SelectItem key={factory.id} value={String(factory.id)}>
                    {factory.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        {!isOperators && (
            <div>
              <Label className="text-xs mb-1 block">Department</Label>
              <Select
                value={form.department}
                onValueChange={(val) => setForm((prev) => ({ ...prev, department: val }))}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {DEPARTMENT_OPTIONS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        )}
            <div>
              <Label className="text-xs mb-1 block">Role</Label>
              <Select
                value={form.roleType}
                onValueChange={(val) => {
                  const match = ROLE_OPTIONS.find((r) => r.code === val)
                  setForm((prev) => ({
                    ...prev,
                    roleType: val,
                    designation: match?.label || val,
                    payType: payTypeForRole(val, prev.payType),
                  }))
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {rolesForDirectory(isOperators ? 'operators' : 'staff').map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        <div>
          <Label className="text-xs mb-1 block">Employment type</Label>
          <Select
            value={form.employmentType}
            onValueChange={(val) => setForm((prev) => ({ ...prev, employmentType: val }))}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {employmentTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">How are they paid?</Label>
          <Select
            value={form.payType}
            onValueChange={(val) => setForm((prev) => ({ ...prev, payType: val }))}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {payTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {PAY_TYPE_LABEL[t] ?? t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1 block">
            {payRateLabel(form.payType)}
          </Label>
          <Input
            className="h-8 text-xs font-semibold"
            type="number"
            inputMode="decimal"
            value={form.payRate}
            onChange={set('payRate')}
            placeholder={payRatePlaceholder(form.payType)}
          />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Overtime rate (₦/hr)</Label>
          <Input
            className="h-8 text-xs"
            type="number"
            inputMode="decimal"
            value={form.overtimeRate}
            onChange={set('overtimeRate')}
          />
        </div>
        <div className="flex items-center gap-2 pt-6">
          <input
            type="checkbox"
            id="editActive"
            className="rounded border-zinc-300"
            checked={form.isActive}
            onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
          />
          <Label htmlFor="editActive" className="text-xs cursor-pointer">
            {isOperators ? 'Operator is active' : 'Employee is active'}
          </Label>
        </div>
      </div>

      <div className="pt-2 border-t border-zinc-100">
        <p className="text-xs font-semibold text-zinc-900 mb-1">Assigned shifts</p>
        <p className="text-[11px] text-zinc-500 mb-2">
          Needed so they appear on the Attendance sheet for that shift.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {shifts.map((s) => (
            <label
              key={s.id}
              className="flex items-center gap-2 p-2 rounded-lg border border-zinc-200 hover:bg-zinc-50 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean(selectedShifts[s.id])}
                onChange={() =>
                  setSelectedShifts((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                }
                className="rounded border-zinc-300"
              />
              <span className="text-xs font-medium text-zinc-800">{s.name}</span>
            </label>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
        <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          className="h-8 text-xs font-semibold"
          disabled={saving || !form.firstname.trim() || !form.lastname.trim()}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </form>
  )
}

