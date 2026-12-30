import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { User, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CheckOption } from '@/components/ui/toggle-card'
import {
  DEPARTMENT_OPTIONS,
  EMPLOYMENT_TYPE_OPTIONS,
  PAY_TYPE_OPTIONS,
  rolesForDirectory,
} from '@/lib/menuAccess'

type FactoryOption = { id: number; name: string; factoryType: string }

type ExistingPerson = {
  id: number
  organizationId: number
  firstname: string
  lastname: string
  phone: string | null
  department?: string | null
  roleType: string
  employmentType: string
  payType: string
  payRate: number
  isActive: boolean
  factoryName: string
}

export function GroupWorkforceFormPage({ directory = 'staff' }: { directory?: 'staff' | 'operators' }) {
  const { orgId, id } = useParams()
  const isEdit = Boolean(orgId && id)
  const isOperators = directory === 'operators'
  const listTo = isOperators ? '/group/directory/operators' : '/group/staff'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const preselectedOrgId = params.get('factory') || ''
  const directoryRoles = rolesForDirectory(directory)

  const metaQuery = useQuery({
    queryKey: ['group-employees', directory, 'meta'],
    queryFn: async () => {
      const { data } = await api.get('/group/employees', {
        params: { directory, activeOnly: 'false' },
      })
      return data.data as { factories: FactoryOption[] }
    },
  })

  const personQuery = useQuery({
    queryKey: ['group-employee', orgId, id],
    enabled: isEdit,
    queryFn: async () => {
      const { data } = await api.get(`/group/employees/${orgId}/${id}`)
      return data.data as ExistingPerson
    },
  })

  const factories = metaQuery.data?.factories || []
  const childFactories = factories.filter((f) => f.factoryType !== 'GROUP')
  const [organizationId, setOrganizationId] = useState(preselectedOrgId)
  const [firstname, setFirstname] = useState('')
  const [lastname, setLastname] = useState('')
  const [phone, setPhone] = useState('')
  const [department, setDepartment] = useState('')
  const [roleType, setRoleType] = useState(isOperators ? 'OPERATOR' : 'WORKER')
  const [employmentType, setEmploymentType] = useState('PERMANENT')
  const [payType, setPayType] = useState(isOperators ? 'DAILY' : 'MONTHLY')
  const [payRate, setPayRate] = useState('0')
  const [isActive, setIsActive] = useState(true)
  const [hydrated, setHydrated] = useState(!isEdit)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isEdit || !personQuery.data || hydrated) return
    const row = personQuery.data
    setOrganizationId(String(row.organizationId))
    setFirstname(row.firstname || '')
    setLastname(row.lastname || '')
    setPhone(row.phone || '')
    setDepartment(row.department || '')
    setRoleType(row.roleType || (isOperators ? 'OPERATOR' : 'WORKER'))
    setEmploymentType(row.employmentType || 'PERMANENT')
    setPayType(row.payType || (isOperators ? 'DAILY' : 'MONTHLY'))
    setPayRate(String(row.payRate ?? 0))
    setIsActive(row.isActive !== false)
    setHydrated(true)
  }, [isEdit, personQuery.data, hydrated, isOperators])

  useEffect(() => {
    if (isEdit) return
    const selected = factories.find((f) => String(f.id) === organizationId)
    if ((!organizationId || selected?.factoryType === 'GROUP') && childFactories.length > 0) {
      setOrganizationId(String(childFactories[0].id))
    }
  }, [isEdit, factories, childFactories, organizationId])

  const currentFactory = factories.find((f) => String(f.id) === organizationId) || null
  const pickerFactories = isEdit
    ? [
        ...(currentFactory?.factoryType === 'GROUP' ? [currentFactory] : []),
        ...childFactories,
      ]
    : childFactories

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        organizationId: Number(organizationId),
        firstname,
        lastname,
        phone,
        department: department || undefined,
        roleType,
        designation: roleType,
        directoryKind: isOperators ? 'operators' : 'staff',
        employmentType,
        payType,
        payRate: Number(payRate || 0),
        isActive,
      }
      if (isEdit) {
        await api.patch(`/group/employees/${orgId}/${id}`, payload)
      } else {
        await api.post('/group/employees', payload)
      }
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['group-employees'] })
      await qc.invalidateQueries({ queryKey: ['group-people'] })
      navigate(listTo)
    },
    onError: (err: unknown) => {
      const data = (err as { response?: { data?: { err?: string; errors?: Record<string, string> } } })
        ?.response?.data
      setError(data?.err || Object.values(data?.errors || {})[0] || 'Could not save this person.')
    },
  })

  return (
    <PageLayout
      back
      backTo={listTo}
      backLabel={isOperators ? 'Operators' : 'Staff'}
      title={
        isEdit
          ? `Edit ${firstname || (isOperators ? 'operator' : 'staff')}`
          : isOperators
            ? 'Add operator or helper'
            : 'Add staff'
      }
      description={
        isOperators
          ? isEdit
            ? 'Change their sub-factory, role, or pay. Role can be Operator or Helper.'
            : 'Assign them to a sub-factory. Role can be Operator or Helper.'
          : isEdit
            ? 'Change their sub-factory, role, or pay. Operator and Helper roles stay on the Operators list.'
            : 'Assign them to a sub-factory. Operator and Helper roles stay on the Operators list.'
      }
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
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <User className="size-3.5 text-slate-600" />
              Profile &amp; assignment
            </div>
            {isEdit && (
              <CheckOption
                checked={isActive}
                onChange={() => setIsActive((v) => !v)}
                label="Active"
                className="px-2 py-1"
              />
            )}
          </div>
          {isEdit && currentFactory?.factoryType === 'GROUP' ? (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
              This person is currently attached to the group. Choose a sub-factory below to move them.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium">Sub-factory</Label>
              <Select value={organizationId} onValueChange={setOrganizationId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Choose sub-factory" />
                </SelectTrigger>
                <SelectContent>
                  {pickerFactories
                    .filter((f) => f.factoryType !== 'GROUP' || String(f.id) === organizationId)
                    .map((f) => (
                      <SelectItem key={f.id} value={String(f.id)}>
                        {f.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <label className="space-y-1">
              <Label className="text-xs font-medium">First name</Label>
              <Input required value={firstname} onChange={(e) => setFirstname(e.target.value)} className="h-9 text-xs" />
            </label>
            <label className="space-y-1">
              <Label className="text-xs font-medium">Surname</Label>
              <Input required value={lastname} onChange={(e) => setLastname(e.target.value)} className="h-9 text-xs" />
            </label>
            <label className="space-y-1">
              <Label className="text-xs font-medium">Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 text-xs" placeholder="0803 000 0000" />
            </label>
            <div className="space-y-1">
              <Label className="text-xs font-medium">Department</Label>
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger className="h-9 text-xs">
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
            <div className="space-y-1">
              <Label className="text-xs font-medium">Role</Label>
              <Select
                value={roleType}
                onValueChange={(nextRole) => {
                  setRoleType(nextRole)
                  if (nextRole === 'PROD_SUPERVISOR') setPayType('PER_KG')
                }}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {directoryRoles.map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Wallet className="size-3.5 text-slate-600" />
            Pay &amp; employment
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium">Employment</Label>
              <Select value={employmentType} onValueChange={setEmploymentType}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EMPLOYMENT_TYPE_OPTIONS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium">Pay type</Label>
              <Select value={payType} onValueChange={setPayType}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAY_TYPE_OPTIONS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="space-y-1">
              <Label className="text-xs font-medium">{payType === 'PER_KG' ? 'Rate per kg (₦)' : 'Rate (₦)'}</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={payRate}
                onChange={(e) => setPayRate(e.target.value)}
                className="h-9 text-xs tabular-nums"
              />
            </label>
          </div>
        </section>

        {error ? <p className="text-xs font-medium text-red-600">{error}</p> : null}

        <div className="flex items-center justify-end gap-2">
          <Button type="button" size="sm" variant="outline" className="h-9 px-4 text-xs" onClick={() => navigate(listTo)}>
            Cancel
          </Button>
          <Button type="submit" size="sm" className="h-9 px-5 text-xs font-semibold" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : isEdit ? 'Save changes' : isOperators ? 'Add operator' : 'Add staff'}
          </Button>
        </div>
      </form>
    </PageLayout>
  )
}
