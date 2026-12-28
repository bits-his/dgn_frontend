import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { SIDEBAR_MENU_ACCESS, userHasMenuKey } from '@/lib/menuAccess'
import {
  AccessPanelForm,
  NewEmployeeForm,
  type Employee,
} from '@/pages/LabourPage'

export function StaffOnboardPage({ directory = 'staff' }: { directory?: 'staff' | 'operators' }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const isOperators = directory === 'operators'
  const canAccess = !isOperators && (hasPermission(user, 'labour.manage') || hasPermission(user, 'users.manage'))
  const [created, setCreated] = useState<Employee | null>(null)
  const listTo = isOperators ? '/operators' : '/staff'

  const employees = useQuery({
    queryKey: ['labour-employees'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'false' } })
      return {
        rows: data.data as Employee[],
        payTypes: data.payTypes as string[],
        employmentTypes: data.employmentTypes as string[],
        shifts: data.shifts || [],
        outlets: data.outlets || [],
      }
    },
  })

  const menuItems = SIDEBAR_MENU_ACCESS.filter(
    (item) => !user?.factoryMenuAccess?.length || userHasMenuKey(user.factoryMenuAccess, item.key),
  )

  const finish = async () => {
    await queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
    navigate(listTo)
  }

  return (
    <PageLayout
      back
      backTo={listTo}
      backLabel={isOperators ? 'Operators' : 'Staff'}
      title={isOperators ? 'Add operator' : created ? `Login access · ${created.name}` : 'Add staff'}
      description={
        isOperators
          ? 'Name, pay, and shifts. Operators do not get a login.'
          : created
            ? 'Set the login and the pages this person can open. You can skip this and do it later.'
            : 'Save the person first. Login access is the next step on this page.'
      }
    >
      {employees.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : created && canAccess ? (
        <div className="space-y-4">
          <AccessPanelForm
            employee={created}
            menuItems={menuItems}
            outlets={employees.data?.outlets || []}
            onClose={() => finish()}
            onSaved={() => finish()}
          />
          <Button variant="outline" onClick={() => finish()}>
            Skip login for now
          </Button>
        </div>
      ) : (
        <NewEmployeeForm
          kind={directory}
          payTypes={employees.data?.payTypes ?? []}
          employmentTypes={employees.data?.employmentTypes ?? []}
          shifts={employees.data?.shifts ?? []}
          onSaved={async (row) => {
            await queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
            await queryClient.invalidateQueries({ queryKey: ['masters-employees'] })
            queryClient.invalidateQueries({ queryKey: ['attendance'] })
            if (!canAccess || !row?.id) {
              navigate(listTo)
              return
            }
            const refreshed = await employees.refetch()
            const saved = refreshed.data?.rows.find((item) => item.id === row.id)
            if (saved) setCreated(saved)
            else navigate(listTo)
          }}
        />
      )}
    </PageLayout>
  )
}
