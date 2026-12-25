import { useSearchParams } from 'react-router-dom'
import { PageLayout } from '@/components/PageLayout'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SalesMarginPage } from '@/pages/SalesMarginPage'
import { CostIntelligencePage } from '@/pages/CostIntelligencePage'
import { OverheadPage } from '@/pages/OverheadPage'

export function IntelligencePage() {
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab =
    rawTab === 'costs' || rawTab === 'overhead' || rawTab === 'margins'
      ? rawTab
      : 'margins'

  return (
    <PageLayout title="Intelligence" description="Margins, cost breakdown, and monthly overhead.">
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setParams(value === 'margins' ? {} : { tab: value })
        }}
      >
        <TabsList className="grid h-9 w-full grid-cols-3">
          <TabsTrigger value="margins" className="text-xs font-semibold">Margins</TabsTrigger>
          <TabsTrigger value="costs" className="text-xs font-semibold">Costs</TabsTrigger>
          <TabsTrigger value="overhead" className="text-xs font-semibold">Overhead</TabsTrigger>
        </TabsList>

        <TabsContent value="margins" className="mt-3">
          <SalesMarginPage embedded />
        </TabsContent>
        <TabsContent value="costs" className="mt-3">
          <CostIntelligencePage embedded />
        </TabsContent>
        <TabsContent value="overhead" className="mt-3">
          <OverheadPage embedded />
        </TabsContent>
      </Tabs>
    </PageLayout>
  )
}
