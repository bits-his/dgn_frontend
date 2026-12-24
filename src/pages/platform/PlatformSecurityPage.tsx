import { PageLayout } from '@/components/PageLayout'
import { SecuritySettings } from '@/components/SecuritySettings'

export function PlatformSecurityPage() {
  return (
    <PageLayout
      title="Security"
      description="Manage two-factor sign-in, password, active devices, and recent account activity."
    >
      <SecuritySettings />
    </PageLayout>
  )
}
