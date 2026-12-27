import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus, Search, Pencil, Trash2, Eye, Users, Plus, X, ChevronDown, ChevronUp, CheckCircle2, Clock } from 'lucide-react'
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
  members?: Array<{ id: number; name: string; isActive: boolean; isOperator: boolean }>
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

function isFloorOperator(row: { roleType?: string | null; designation?: string | null }) {
  const role = String(row.roleType || '').toUpperCase()
  const title = String(row.designation || '').toUpperCase()
  return role === 'OPERATOR' || title === 'OPERATOR'
}

const PAY_TYPE_LABEL: Record<string, string> = {
  MONTHLY: 'Monthly salary',
  DAILY: 'Daily wage',
  HOURLY: 'Per hour',
  PIECE_RATE: 'Per piece',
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

  const [searchParams, setSearchParams] = useSearchParams()
  const tab = isOperators ? (searchParams.get('tab') || 'operators') : 'operators'
  const setTab = (t: string) => setSearchParams({ tab: t }, { replace: true })

  return (
    <PageLayout
      title={isOperators ? 'Operators' : 'Staff'}
      description={
        isOperators
          ? 'Floor operators — set wage rates, shifts, and teams. Attendance on Attendance; wages on Payroll.'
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
      {/* Tab bar — operators only */}
      {isOperators && (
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
          canAccess={canAccess && !isOperators}
        />
      </div>
      {isOperators && (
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

  const authUser = useAuthStore((s) => s.user)
  const showOperatorTargets = isOperators && Boolean(authUser?.organization?.enableWorkTargets)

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
      }
    },
  })

  const teamsQuery = useQuery({
    queryKey: ['operator-teams'],
    enabled: isOperators,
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

  const filtered = useMemo(() => {
    const list = (employees.data?.rows ?? []).filter((e) =>
      isOperators ? isFloorOperator(e) : !isFloorOperator(e),
    )
    let result = list
    if (isOperators && teamFilter !== 'all') {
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
  }, [employees.data?.rows, search, isOperators, teamFilter])

  const showMarketShops = authUser?.organization?.enableMarketShops !== false

  const columns = useMemo<ColumnDef<Employee>[]>(
    () => {
      const adminRoles = new Set(['ADMIN', 'FACTORY_MANAGER', 'MANAGEMENT', 'CEO'])
      const all: ColumnDef<Employee>[] = [
      {
        accessorKey: 'name',
        header: isOperators ? 'Operator' : 'Staff Member',
        cell: ({ row }) => {
          const e = row.original
          const isAdminRow =
            adminRoles.has(String(e.access?.roleCode || e.roleType || '').toUpperCase()) ||
            String(e.department || '').toLowerCase() === 'administration'
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {isOperators ? (
                <Link
                  to={`/operators/${e.id}`}
                  className="font-semibold text-xs text-zinc-900 hover:underline"
                >
                  {e.name}
                </Link>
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
      ...(isOperators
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
    if (!isOperators) return all
    return all.filter((col) => !['access'].includes(String(col.id)))
  },
    [canManage, canAccess, isOperators, navigate, teams, setAssignTeamFor]
  )

  return (
    <div className="space-y-3">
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
          {isOperators && teams.length > 0 && (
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
        <div className="flex items-center gap-2">
          {isOperators && canManage && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5"
              onClick={() => setManageTeams(true)}
            >
              <Users className="size-3.5" />
              Manage teams
            </Button>
          )}
          <div className="text-xs text-zinc-500">
            {filtered.length} {isOperators ? 'operator' : 'staff member'}
            {filtered.length === 1 ? '' : 's'}
          </div>
        </div>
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
                Update name, wage rate, and shifts. Wages are calculated on Payroll from attendance.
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
      {isOperators && (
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
      {assignTeamFor && (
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
            Create and name teams, set a default shift, and assign operators from the list.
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
                                Apply these shifts to all operators in this team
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
                          {team.members?.filter((m) => m.isOperator).length ?? 0} ops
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

type MemberPerf = {
  id: number
  name: string
  isActive: boolean
  shift: string | null
  attendanceStatus: string | null
  todayOutput: { qtyGood: number; qtyReject: number; jobs: number; products: string[] }
  target: { actual: number; target: number; unit: string; met: boolean; bonusEarned: number } | null
}

type TeamPerf = {
  id: number
  name: string
  color: string | null
  shiftIds: number[]
  isActive: boolean
  memberCount: number
  members: MemberPerf[]
  todaySummary: {
    totalGoodOutput: number
    totalRejectOutput: number
    activeMembers: number
    targetsMet: number
    totalTargets: number
  }
}

function fmtN(n: number, d = 1) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: d })
}

function AttendanceBadge({ status }: { status: string | null }) {
  if (!status) return <span className="text-[11px] text-zinc-400">—</span>
  const map: Record<string, { label: string; cls: string }> = {
    PRESENT: { label: 'Present', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
    ABSENT:  { label: 'Absent',  cls: 'bg-red-50 text-red-700 border-red-200' },
    LATE:    { label: 'Late',    cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    HALF:    { label: 'Half day',cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  }
  const info = map[status.toUpperCase()] ?? { label: status, cls: 'bg-zinc-100 text-zinc-600 border-zinc-200' }
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${info.cls}`}>
      {info.label}
    </span>
  )
}

function TargetBar({ target }: { target: MemberPerf['target'] }) {
  if (!target) return <span className="text-[11px] text-zinc-400">No target</span>
  const pct = target.target > 0 ? Math.min(100, Math.round((target.actual / target.target) * 100)) : 0
  return (
    <div className="space-y-0.5 min-w-[80px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] tabular-nums font-semibold text-zinc-900">
          {fmtN(target.actual)} / {fmtN(target.target)} {target.unit}
        </span>
        {target.met
          ? <CheckCircle2 className="size-3 text-teal-600 shrink-0" />
          : <Clock className="size-3 text-amber-500 shrink-0" />}
      </div>
      <div className="h-1.5 w-full rounded-full bg-zinc-200">
        <div
          className={`h-1.5 rounded-full transition-all ${target.met ? 'bg-teal-500' : 'bg-amber-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {target.bonusEarned > 0 && (
        <p className="text-[10px] font-medium text-teal-700">+₦{fmtN(target.bonusEarned, 0)} bonus</p>
      )}
    </div>
  )
}

function SummaryChip({
  label, value, color,
}: { label: string; value: string; color: 'teal' | 'blue' | 'amber' | 'red' | 'zinc' }) {
  const cls = {
    teal:  'bg-teal-50  text-teal-800  border-teal-200',
    blue:  'bg-blue-50  text-blue-800  border-blue-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red:   'bg-red-50   text-red-700   border-red-200',
    zinc:  'bg-zinc-100 text-zinc-700  border-zinc-200',
  }[color]
  return (
    <div className={`flex flex-col items-center px-2 py-0.5 rounded-lg border ${cls}`}>
      <span className="text-[10px] font-medium opacity-70 whitespace-nowrap">{label}</span>
      <span className="text-xs font-bold tabular-nums">{value}</span>
    </div>
  )
}

function TeamPerfCard({
  team,
  canManage,
  onAddMember,
  onRemoveMember,
}: {
  team: TeamPerf
  canManage: boolean
  onAddMember: (team: TeamPerf) => void
  onRemoveMember: (team: TeamPerf, member: MemberPerf) => void
}) {
  const [expanded, setExpanded] = useState(true)
  const s = team.todaySummary
  const accent = team.color || '#6b7280'

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-sm">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-4 py-3 cursor-pointer select-none"
        style={{ borderLeft: `4px solid ${accent}` }}
        onClick={() => setExpanded((p) => !p)}
      >
        <span
          className="size-8 rounded-full flex items-center justify-center shrink-0 text-white text-[11px] font-bold"
          style={{ backgroundColor: accent }}
        >
          {team.name.slice(0, 2).toUpperCase()}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-zinc-900 truncate">{team.name}</p>
          <p className="text-[11px] text-zinc-500">
            {team.memberCount} operator{team.memberCount !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 flex-wrap justify-end">
          <SummaryChip label="Active today"  value={`${s.activeMembers} / ${team.memberCount}`} color="teal" />
          {s.totalTargets > 0 && (
            <SummaryChip
              label="Targets met"
              value={`${s.targetsMet} / ${s.totalTargets}`}
              color={s.targetsMet === s.totalTargets ? 'teal' : 'amber'}
            />
          )}
        </div>
        {canManage && (
          <button
            type="button"
            className="shrink-0 inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
            onClick={(e) => {
              e.stopPropagation()
              onAddMember(team)
            }}
          >
            <Plus className="size-3" />
            Add member
          </button>
        )}
        <button className="ml-2 text-zinc-400 hover:text-zinc-700 shrink-0">
          {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
      </div>

      {/* Mobile chips */}
      <div className="sm:hidden flex items-center gap-1.5 flex-wrap px-4 pb-2 border-b border-zinc-100">
        <SummaryChip label="Active" value={`${s.activeMembers}/${team.memberCount}`} color="teal" />
        {s.totalTargets > 0 && (
          <SummaryChip label="Targets" value={`${s.targetsMet}/${s.totalTargets}`} color={s.targetsMet === s.totalTargets ? 'teal' : 'amber'} />
        )}
      </div>

      {/* Members table */}
      {expanded && (
        <div className="overflow-x-auto">
          {team.members.length === 0 ? (
            <div className="px-4 py-6 text-center space-y-2">
              <p className="text-xs text-zinc-400">No operators in this team yet.</p>
              {canManage && (
                <button
                  type="button"
                  className="text-xs font-semibold text-zinc-700 hover:underline"
                  onClick={() => onAddMember(team)}
                >
                  Add the first member
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-zinc-100 bg-zinc-50/80">
                  <th className="px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 w-full">Operator</th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 whitespace-nowrap">Attendance</th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 whitespace-nowrap">Target</th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 whitespace-nowrap">Shift</th>
                  {canManage && (
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 whitespace-nowrap"></th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {team.members.map((m) => (
                  <tr key={m.id} className={`hover:bg-zinc-50 transition-colors ${!m.isActive ? 'opacity-50' : ''}`}>
                    <td className="px-4 py-2.5">
                      <Link to={`/operators/${m.id}`} className="text-xs font-semibold text-zinc-900 hover:underline">
                        {m.name}
                      </Link>
                      {!m.isActive && <span className="ml-1.5 text-[10px] text-zinc-400">(inactive)</span>}
                      {m.todayOutput.products.length > 0 && (
                        <p className="text-[11px] text-zinc-500 mt-0.5 truncate max-w-[180px]">
                          {m.todayOutput.products.join(', ')}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5"><AttendanceBadge status={m.attendanceStatus} /></td>
                    <td className="px-3 py-2.5"><TargetBar target={m.target} /></td>
                    <td className="px-3 py-2.5">
                      <span className="text-xs text-zinc-700 whitespace-nowrap">{m.shift || '—'}</span>
                    </td>
                    {canManage && (
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline"
                          onClick={() => onRemoveMember(team, m)}
                        >
                          Remove
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

function UnassignedCard({ members }: { members: MemberPerf[] }) {
  const [expanded, setExpanded] = useState(false)
  if (members.length === 0) return null
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer select-none" onClick={() => setExpanded((p) => !p)}>
        <span className="size-8 rounded-full bg-zinc-300 flex items-center justify-center shrink-0">
          <Users className="size-4 text-zinc-600" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-bold text-zinc-700">Unassigned</p>
          <p className="text-[11px] text-zinc-500">{members.length} operator{members.length !== 1 ? 's' : ''} not in any team</p>
        </div>
        <button className="text-zinc-400 hover:text-zinc-700">
          {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
      </div>
      {expanded && (
        <div className="overflow-x-auto border-t border-zinc-200">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-zinc-100/60">
                <th className="px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Operator</th>
                <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Attendance</th>
                <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-2.5">
                    <Link to={`/operators/${m.id}`} className="text-xs font-semibold text-zinc-900 hover:underline">{m.name}</Link>
                  </td>
                  <td className="px-3 py-2.5"><AttendanceBadge status={m.attendanceStatus} /></td>
                  <td className="px-3 py-2.5"><TargetBar target={m.target} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function TeamsView({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [manageOpen, setManageOpen] = useState(false)
  const [pickerTeam, setPickerTeam] = useState<TeamPerf | null>(null)

  const teamsQuery = useQuery({
    queryKey: ['operator-teams'],
    queryFn: async () => {
      const { data } = await api.get('/labour/teams')
      return data.data as OperatorTeam[]
    },
  })

  const perfQuery = useQuery({
    queryKey: ['team-performance'],
    queryFn: async () => {
      const { data } = await api.get('/labour/teams/performance')
      return data as { data: TeamPerf[]; today: string }
    },
    refetchInterval: 60_000,
  })

  const employeesQuery = useQuery({
    // Distinct key from Workforce's ['labour-employees']: same key would cache
    // a different result shape and crash whichever component reads it last.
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
        teamId?: number | null
      }>
    },
  })

  // Same endpoint, different shape: only the shift catalog, under its own key.
  const shiftsQuery = useQuery({
    queryKey: ['teams-shifts'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      return (Array.isArray(data?.shifts) ? data.shifts : []) as ShiftOption[]
    },
  })
  const shifts = shiftsQuery.data ?? []

  const teams = (Array.isArray(perfQuery.data?.data) ? perfQuery.data.data : []) as TeamPerf[]
  const today = perfQuery.data?.today ?? new Date().toISOString().slice(0, 10)

  const allOperators = (employeesQuery.data ?? []).filter((e) => {
    const role = String(e.roleType || '').toUpperCase()
    const title = String(e.designation || '').toUpperCase()
    return role === 'OPERATOR' || title === 'OPERATOR'
  })

  const unassigned: MemberPerf[] = allOperators
    .filter((e) => !e.teamId)
    .map((e) => ({
      id: e.id,
      name: e.name || `${e.firstname || ''} ${e.lastname || ''}`.trim(),
      isActive: true,
      shift: null,
      attendanceStatus: null,
      todayOutput: { qtyGood: 0, qtyReject: 0, jobs: 0, products: [] },
      target: null,
    }))

  const totalOps = teams.reduce((s, t) => s + t.memberCount, 0) + unassigned.length
  const totalActive = teams.reduce((s, t) => s + t.todaySummary.activeMembers, 0)

  const invalidateTeams = () => {
    queryClient.invalidateQueries({ queryKey: ['operator-teams'] })
    queryClient.invalidateQueries({ queryKey: ['team-performance'] })
    queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
    queryClient.invalidateQueries({ queryKey: ['teams-roster-operators'] })
  }

  const handleRemoveMember = async (team: TeamPerf, member: MemberPerf) => {
    if (!confirm(`Remove ${member.name} from ${team.name}?`)) return
    try {
      await api.patch(`/labour/employees/${member.id}/team`, { teamId: null })
      invalidateTeams()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: { err?: string } } }).response?.data
      alert(body?.err || 'Failed to remove member')
    }
  }

  const isLoading = perfQuery.isLoading

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-zinc-500">Today · {today}</p>
        {canManage && (
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs font-semibold gap-1.5" onClick={() => setManageOpen(true)}>
            <Users className="size-3.5" />
            Manage teams
          </Button>
        )}
      </div>

      {/* Summary tiles */}
      {teams.length > 0 && (
        <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(7rem,1fr))]">
          {[
            { label: 'Teams',         value: String(teams.length),   color: 'bg-blue-50  border-blue-100  text-blue-900' },
            { label: 'Operators',     value: String(totalOps),       color: 'bg-zinc-50  border-zinc-200  text-zinc-900' },
            { label: 'Active today',  value: String(totalActive),    color: 'bg-teal-50  border-teal-100  text-teal-900' },
          ].map((tile) => (
            <div key={tile.label} className={`rounded-lg border px-3 py-2 min-w-0 ${tile.color}`}>
              <p className="text-[10px] font-medium opacity-60 truncate">{tile.label}</p>
              <p className="text-lg font-bold tabular-nums leading-tight">{tile.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Loading / empty */}
      {isLoading && <p className="py-10 text-center text-sm text-zinc-400">Loading teams…</p>}

      {!isLoading && teams.length === 0 && unassigned.length === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 py-16 text-center space-y-2">
          <Users className="size-10 text-zinc-300 mx-auto" />
          <p className="text-sm font-semibold text-zinc-500">No teams yet</p>
          <p className="text-xs text-zinc-400">Click "Manage teams" to create your first team, then assign operators.</p>
        </div>
      )}

      {/* Team cards */}
      {teams.map((team) => (
        <TeamPerfCard
          key={team.id}
          team={team}
          canManage={canManage}
          onAddMember={(t) => setPickerTeam(t)}
          onRemoveMember={handleRemoveMember}
        />
      ))}

      {/* Unassigned */}
      <UnassignedCard members={unassigned} />

      {/* Manage teams dialog */}
      <ManageTeamsDialog
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        teams={teamsQuery.data ?? []}
        shifts={shifts}
        onSaved={() => invalidateTeams()}
      />

      {/* Add member picker */}
      {pickerTeam && (
        <AddMemberDialog
          team={pickerTeam}
          operators={allOperators.map((e) => ({
            id: e.id,
            name: e.name || `${e.firstname || ''} ${e.lastname || ''}`.trim(),
            teamId: e.teamId ?? null,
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
  team: TeamPerf
  operators: Array<{ id: number; name: string; teamId: number | null }>
  onClose: () => void
  onSaved: () => void
}) {
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const memberIds = new Set(team.members.map((m) => m.id))
  // Candidates: operators not already in this team. Operators in other teams can be moved here.
  const candidates = operators
    .filter((o) => !memberIds.has(o.id))
    .filter((o) => !search.trim() || o.name.toLowerCase().includes(search.trim().toLowerCase()))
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
            Pick operators to join this team. Operators already in another team will be moved here.
            {(team.shiftIds?.length ?? 0) > 0 && ' Team shifts will be applied automatically.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <Input
              className="pl-8 h-8 text-xs w-full"
              placeholder="Search operator…"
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
                {search.trim() ? 'No operators match your search.' : 'All operators are already in this team.'}
              </p>
            ) : (
              candidates.map((o) => (
                <div key={o.id} className="flex items-center gap-2 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-zinc-800 truncate">{o.name}</p>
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
      (isFloorOperator(employee) ? 'OPERATOR' : 'PROD_SUPERVISOR'),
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
              {ROLE_OPTIONS.map((r) => (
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
        designation: isOperators ? 'Operator' : form.designation,
        roleType: isOperators ? 'OPERATOR' : 'STAFF',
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
          <>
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
            <div>
              <Label className="text-xs mb-1 block">Role / Designation</Label>
              <Select
                value={form.designation}
                onValueChange={(val) => setForm((prev) => ({ ...prev, designation: val }))}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r.code} value={r.label}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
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
            {form.payType === 'MONTHLY' ? 'Salary (₦)' : 'Rate (₦)'}
          </Label>
          <Input
            className="h-8 text-xs"
            type="number"
            inputMode="decimal"
            value={form.payRate}
            onChange={set('payRate')}
            placeholder={form.payType === 'MONTHLY' ? 'e.g. 150000' : 'e.g. 3500'}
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
  const nameParts = (employee.name || '').trim().split(' ')
  const defaultFirst = employee.firstname || nameParts[0] || ''
  const defaultLast = employee.lastname || nameParts.slice(1).join(' ') || ''

  const [form, setForm] = useState({
    firstname: defaultFirst,
    lastname: defaultLast,
    phone: employee.phone || '',
    department: employee.department || 'Production',
    designation: employee.designation || 'Worker',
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
        designation: isOperators ? 'Operator' : form.designation,
        roleType: isOperators ? 'OPERATOR' : 'STAFF',
        employmentType: form.employmentType,
        payType: form.payType,
        payRate: form.payRate ? Number(form.payRate) : 0,
        overtimeRate: form.overtimeRate ? Number(form.overtimeRate) : 0,
        isActive: form.isActive,
        shiftIds,
      })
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
        {!isOperators && (
          <>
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
            <div>
              <Label className="text-xs mb-1 block">Role / Designation</Label>
              <Select
                value={form.designation}
                onValueChange={(val) => setForm((prev) => ({ ...prev, designation: val }))}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r.code} value={r.label}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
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
            {form.payType === 'MONTHLY' ? 'Salary (₦)' : 'Rate (₦)'}
          </Label>
          <Input
            className="h-8 text-xs font-semibold"
            type="number"
            inputMode="decimal"
            value={form.payRate}
            onChange={set('payRate')}
            placeholder={form.payType === 'MONTHLY' ? 'e.g. 150000' : 'e.g. 3500'}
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

