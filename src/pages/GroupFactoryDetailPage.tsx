import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { DashboardPage } from '@/pages/DashboardPage'

export function GroupFactoryDetailPage() {
  const { id } = useParams()
  const factoryId = Number(id)

  const snapQuery = useQuery({
    queryKey: ['group-factory-meta', factoryId],
    enabled: Number.isFinite(factoryId) && factoryId > 0,
    queryFn: async () => {
      const { data } = await api.get(`/group/factories/${factoryId}`)
      return data.data as { factory: { id: number; name: string; factoryType: string; enableMarketShops?: boolean } }
    },
  })

  return (
    <DashboardPage
      factoryId={factoryId}
      factoryTitle={snapQuery.data?.factory?.name || 'Factory Command Centre'}
      backTo="/group"
      backLabel="Overview"
      enableMarketShops={snapQuery.data?.factory?.enableMarketShops}
    />
  )
}
