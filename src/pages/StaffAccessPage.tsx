import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { useAuthStore } from '@/stores/auth-store'
import { SIDEBAR_MENU_ACCESS, userHasMenuKey } from '@/lib/menuAccess'
import { AccessPanelForm, type Employee } from '@/pages/LabourPage'

export function StaffAccessPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)

  const employees = useQuery({
    queryKey: ['labour-employees'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'false' } })
      return {
        rows: data.data as Employee[],
        outlets: data.outlets || [],
      }
    },
  })

  const employee = (employees.data?.rows || []).find((row) => String(row.id) === id)
  const menuItems = SIDEBAR_MENU_ACCESS.filter(
    (item) => !user?.factoryMenuAccess?.length || userHasMenuKey(user.factoryMenuAccess, item.key),
  )

  const back = () => {
    queryClient.invalidateQueries({ queryKey: ['labour-employees'] })
    navigate('/staff')
  }

  return (
    <PageLayout
      back
      backTo="/staff"
      backLabel="Staff"
      title={employee ? `Login access · ${employee.name}` : 'Login access'}
      description="Set the login and tick the pages this person can open."
    >
      {employees.isLoading ? (
        <p className="py-6 text-sm text-zinc-500">Loading…</p>
      ) : !employee ? (
        <p className="py-6 text-sm text-red-600">That staff member was not found.</p>
      ) : (
        <AccessPanelForm
          employee={employee}
          menuItems={menuItems}
          outlets={employees.data?.outlets || []}
          onClose={back}
          onSaved={back}
        />
      )}
    </PageLayout>
  )
}
