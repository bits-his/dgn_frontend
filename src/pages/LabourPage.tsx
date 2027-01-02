import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus, Search, Pencil, Trash2, Eye, Banknote } from 'lucide-react'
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
import { EmployeeBiometricPanel } from '@/components/EmployeeBiometricPanel'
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

type OutletOption = {
  id: number
  code: string
  name: string
  kind: string
  isActive: boolean
}

type ShiftOption = {
  id: number
  code: string
  name: string
  startTime?: string | null
  endTime?: string | null
}

type Employee = {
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
  enrolled?: boolean
  enrollmentStatus?: string | null
  deviceUserId?: string | null
  access?: EmployeeAccess | null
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
  const [addingStaff, setAddingStaff] = useState(false)

  return (
    <PageLayout
      title={isOperators ? 'Operators' : 'Staff'}
      description={
        isOperators
          ? 'Floor operators — set wage rates and shifts. Mark attendance on Attendance; wages calculate on Payroll.'
          : 'Workforce directory, wage rates, shifts, advances, and login access. Attendance is a separate page.'
      }
      actions={
        canManage ? (
          <Button
            size="sm"
            className="h-8 px-3 text-xs font-semibold gap-1.5"
            onClick={() => setAddingStaff(true)}
          >
            <UserPlus className="size-3.5" />
            {isOperators ? 'Add operator' : 'Add staff'}
          </Button>
        ) : null
      }
    >
      <Workforce
        directory={directory}
        canManage={canManage}
        canAccess={canAccess && !isOperators}
        adding={addingStaff}
        setAdding={setAddingStaff}
      />
    </PageLayout>
  )
}

function Workforce({
  directory = 'staff',
  canManage,
  canAccess,
  adding,
  setAdding,
}: {
  directory?: 'staff' | 'operators'
  canManage: boolean
  canAccess: boolean
  adding: boolean
  setAdding: (open: boolean) => void
}) {
  const isOperators = directory === 'operators'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [accessFor, setAccessFor] = useState<Employee | null>(null)
  const [shiftFor, setShiftFor] = useState<Employee | null>(null)
  const [advanceFor, setAdvanceFor] = useState<Employee | null>(null)
  const [editStaff, setEditStaff] = useState<Employee | null>(null)
  const [deletingStaff, setDeletingStaff] = useState<Employee | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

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
    if (!search.trim()) return list
    const q = search.trim().toLowerCase()
    return list.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        (e.department && e.department.toLowerCase().includes(q)) ||
        (e.designation && e.designation.toLowerCase().includes(q))
    )
  }, [employees.data?.rows, search, isOperators])

  const columns = useMemo<ColumnDef<Employee>[]>(
    () => {
      const all: ColumnDef<Employee>[] = [
      {
        accessorKey: 'name',
        header: isOperators ? 'Operator' : 'Staff Member',
        cell: ({ row }) => (
          <div>
            {isOperators ? (
              <Link
                to={`/operators/${row.original.id}`}
                className="font-semibold text-xs text-zinc-900 hover:underline"
              >
                {row.original.name}
              </Link>
            ) : (
              <p className="font-semibold text-xs text-zinc-900">{row.original.name}</p>
            )}
            {row.original.enrolled ? (
              <span className="mt-1 inline-flex rounded-full border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                Enrolled
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'department',
        accessorKey: 'department',
        header: 'Department / Role',
        cell: ({ row }) => (
          <div>
            <p className="text-xs text-zinc-800">{row.original.department || '—'}</p>
            {row.original.designation && (
              <p className="text-[11px] text-zinc-400">{row.original.designation}</p>
            )}
          </div>
        ),
      },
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
      {
        id: 'pay',
        header: 'Pay / Salary',
        cell: ({ row }) => (
          <div>
            <p className="text-[11px] text-zinc-400">
              {PAY_TYPE_LABEL[row.original.payType] ?? row.original.payType}
            </p>
            <p className="font-semibold text-xs tabular-nums text-zinc-900">
              {Number(row.original.payRate) > 0 ? (
                <>
                  {money(row.original.payRate)}
                  {row.original.payType === 'MONTHLY' ? (
                    <span className="text-[10px] font-normal text-zinc-500 ml-1">/mo</span>
                  ) : null}
                </>
              ) : (
                <span className="text-zinc-400 font-normal">Not set</span>
              )}
            </p>
            {Number(row.original.advanceBalance) > 0 && (
              <p className="text-[11px] font-medium text-amber-700 mt-0.5">
                Advance {money(row.original.advanceBalance || 0)}
              </p>
            )}
          </div>
        ),
      },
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
                  {a.outlet?.name ? (
                    <p className="mt-0.5 text-[11px] text-zinc-600">
                      {a.outlet.name} · {kindLabel(a.outlet.kind)}
                    </p>
                  ) : null}
                </>
              ) : (
                <span className="text-[11px] text-zinc-400">No login</span>
              )}
            </div>
          )
        },
      },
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
                onClick={() => setEditStaff(row.original)}
              >
                <Pencil className="size-3 mr-1" />
                Edit
              </Button>
            )}
            {canManage && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs font-semibold"
                onClick={() => setAdvanceFor(row.original)}
              >
                <Banknote className="size-3 mr-1" />
                Advance
              </Button>
            )}
            {canAccess && !isOperators && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs font-semibold"
                onClick={() => setAccessFor(row.original)}
              >
                {row.original.access ? 'Edit access' : 'Give access'}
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
    return all.filter((col) => !['access', 'department'].includes(String(col.id)))
  },
    [canManage, canAccess, isOperators, navigate]
  )

  return (
    <div className="space-y-3">
      {/* Search & filters bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
          <Input
            className="pl-8 h-8 text-xs w-full"
            placeholder={isOperators ? 'Search name…' : 'Search name, department…'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="text-xs text-zinc-500 self-end sm:self-center">
        {filtered.length} {isOperators ? 'operator' : 'staff member'}
        {filtered.length === 1 ? '' : 's'}
        </div>
      </div>

      {/* CustomTable1 with card removed around it */}
      <CustomTable1
        columns={columns}
        data={filtered}
        loading={employees.isLoading}
        card
      />

      {/* Add Staff Dialog */}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isOperators ? 'Add operator' : 'Add staff member'}</DialogTitle>
            <DialogDescription>
              {isOperators
                ? 'Set name, wage rate, and shifts. Operators cannot log in. Wages calculate on Payroll from attendance.'
                : 'Register a staff member, set wages/shifts, then give them login access.'}
            </DialogDescription>
          </DialogHeader>

          <NewEmployeeForm
            kind={directory}
            payTypes={employees.data?.payTypes ?? []}
            employmentTypes={employees.data?.employmentTypes ?? []}
            shifts={employees.data?.shifts ?? []}
            onSaved={async (created) => {
              setAdding(false)
              await queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
              await queryClient.invalidateQueries({ queryKey: ['masters-employees'] })
              queryClient.invalidateQueries({ queryKey: ['processing-wallet-holders'] })
              queryClient.invalidateQueries({ queryKey: ['processing-wallets'] })
              queryClient.invalidateQueries({ queryKey: ['attendance'] })
              if (!isOperators && canAccess && created?.id) {
                const refreshed = await employees.refetch()
                const row = refreshed.data?.rows.find((e) => e.id === created.id)
                if (row) setAccessFor(row)
              }
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Access Panel Dialog */}
      {accessFor && (
        <Dialog open={Boolean(accessFor)} onOpenChange={(open) => !open && setAccessFor(null)}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Login access · {accessFor.name}</DialogTitle>
              <DialogDescription>
                Tick the sidebar pages this person can open, then set their login credentials.
                Shop and distributor staff must also be assigned to one outlet so they only see
                that shop.
              </DialogDescription>
            </DialogHeader>

            <AccessPanelForm
              employee={accessFor}
              menuItems={SIDEBAR_MENU_ACCESS}
              outlets={employees.data?.outlets || []}
              onClose={() => setAccessFor(null)}
              onSaved={() => {
                setAccessFor(null)
                queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
                queryClient.invalidateQueries({ queryKey: ['masters-employees'] })
              }}
            />
          </DialogContent>
        </Dialog>
      )}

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

      {advanceFor && (
        <Dialog open={Boolean(advanceFor)} onOpenChange={(open) => !open && setAdvanceFor(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Wage advance · {advanceFor.name}</DialogTitle>
              <DialogDescription>
                Record cash collected against future wages. Payroll deducts the outstanding balance automatically.
                {Number(advanceFor.advanceBalance) > 0
                  ? ` Outstanding now: ${money(advanceFor.advanceBalance || 0)}.`
                  : ' No outstanding advance.'}
              </DialogDescription>
            </DialogHeader>
            <AdvanceForm
              employee={advanceFor}
              onClose={() => setAdvanceFor(null)}
              onSaved={() => {
                setAdvanceFor(null)
                queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
                queryClient.invalidateQueries({ queryKey: ['payroll-preview'] })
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
    </div>
  )
}

function AccessPanelForm({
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
            placeholder={employee.access ? 'Update password (leave blank to keep current)' : 'Set login password (min 6 characters)'}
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

function NewEmployeeForm({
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

function AdvanceForm({
  employee,
  onClose,
  onSaved,
}: {
  employee: Employee
  onClose: () => void
  onSaved: () => void
}) {
  const [amount, setAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await api.post('/labour/advances', {
        employeeId: employee.id,
        amount: Number(amount),
        paymentMethod,
        notes: notes.trim() || null,
      })
      onSaved()
    } catch (err: unknown) {
      const body = (err as { response?: { data?: Record<string, unknown> } }).response?.data
      if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not record advance'))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 mt-2">
      <div>
        <Label className="text-xs mb-1 block">Amount (₦)</Label>
        <Input
          className="h-8 text-xs"
          type="number"
          inputMode="decimal"
          required
          min="1"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="e.g. 10000"
        />
      </div>
      <div>
        <Label className="text-xs mb-1 block">Paid by</Label>
        <Select value={paymentMethod} onValueChange={setPaymentMethod}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {['CASH', 'TRANSFER', 'WALLET', 'POS'].map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label className="text-xs mb-1 block">Notes</Label>
        <Input
          className="h-8 text-xs"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional"
        />
      </div>
      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
        <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          className="h-8 text-xs font-semibold"
          disabled={saving || !(Number(amount) > 0)}
        >
          {saving ? 'Saving…' : 'Record advance'}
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

      <EmployeeBiometricPanel employeeId={employee.id} />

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

