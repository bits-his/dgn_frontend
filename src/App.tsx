import { Suspense, lazy, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { queryClient } from '@/lib/queryClient'
import { api } from '@/lib/api'
import { AppShell } from '@/components/AppShell'
import { PlatformShell } from '@/components/PlatformShell'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { LoginPage } from '@/pages/LoginPage'
import { PlatformLoginPage } from '@/pages/PlatformLoginPage'
import { ChangePasswordPage } from '@/pages/ChangePasswordPage'
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { ActivityTracker } from '@/components/ActivityTracker'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { OfflineBanner } from '@/components/OfflineBanner'

const PlatformSecurityPage = lazy(() => import('@/pages/platform/PlatformSecurityPage').then((m) => ({ default: m.PlatformSecurityPage })))
const PlatformOverviewPage = lazy(() => import('@/pages/platform/PlatformOverviewPage').then((m) => ({ default: m.PlatformOverviewPage })))
const PlatformFactoriesPage = lazy(() => import('@/pages/platform/PlatformFactoriesPage').then((m) => ({ default: m.PlatformFactoriesPage })))
const PlatformCreateFactoryPage = lazy(() => import('@/pages/platform/PlatformCreateFactoryPage').then((m) => ({ default: m.PlatformCreateFactoryPage })))
const PlatformFactoryDetailPage = lazy(() => import('@/pages/platform/PlatformFactoryDetailPage').then((m) => ({ default: m.PlatformFactoryDetailPage })))
const PlatformFactoryOnboardingPage = lazy(() => import('@/pages/platform/PlatformFactoryOnboardingPage').then((m) => ({ default: m.PlatformFactoryOnboardingPage })))
const PlatformAuditPage = lazy(() => import('@/pages/platform/PlatformAuditPage').then((m) => ({ default: m.PlatformAuditPage })))
const PlatformAnalyticsPage = lazy(() => import('@/pages/platform/PlatformAnalyticsPage').then((m) => ({ default: m.PlatformAnalyticsPage })))
const PlatformErrorsPage = lazy(() => import('@/pages/platform/PlatformErrorsPage').then((m) => ({ default: m.PlatformErrorsPage })))
const PlatformErrorDetailPage = lazy(() => import('@/pages/platform/PlatformErrorDetailPage').then((m) => ({ default: m.PlatformErrorDetailPage })))
const PlatformBillingPage = lazy(() => import('@/pages/platform/PlatformBillingPage').then((m) => ({ default: m.PlatformBillingPage })))
const PlatformInvoiceCreatePage = lazy(() => import('@/pages/platform/PlatformInvoiceCreatePage').then((m) => ({ default: m.PlatformInvoiceCreatePage })))
const PlatformInvoicePage = lazy(() => import('@/pages/platform/PlatformInvoicePage').then((m) => ({ default: m.PlatformInvoicePage })))
const PlatformInvoicePrintPage = lazy(() => import('@/pages/platform/PlatformInvoicePrintPage').then((m) => ({ default: m.PlatformInvoicePrintPage })))
const PlatformInvoiceReceiptPage = lazy(() => import('@/pages/platform/PlatformReceiptPage').then((m) => ({ default: m.PlatformInvoiceReceiptPage })))
const PlatformPaymentReceiptPage = lazy(() => import('@/pages/platform/PlatformReceiptPage').then((m) => ({ default: m.PlatformPaymentReceiptPage })))
const PlatformPlansPage = lazy(() => import('@/pages/platform/PlatformPlansPage').then((m) => ({ default: m.PlatformPlansPage })))
const PlatformPlanEditPage = lazy(() => import('@/pages/platform/PlatformPlanEditPage').then((m) => ({ default: m.PlatformPlanEditPage })))
const PlatformSubscriptionPage = lazy(() => import('@/pages/platform/PlatformSubscriptionPage').then((m) => ({ default: m.PlatformSubscriptionPage })))
const PlatformAdminsPage = lazy(() => import('@/pages/platform/PlatformAdminsPage').then((m) => ({ default: m.PlatformAdminsPage })))
const PlatformAdminCreatePage = lazy(() => import('@/pages/platform/PlatformAdminCreatePage').then((m) => ({ default: m.PlatformAdminCreatePage })))
const PlatformDbHealthPage = lazy(() => import('@/pages/platform/PlatformDbHealthPage').then((m) => ({ default: m.PlatformDbHealthPage })))
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })))
const FactoryReportPage = lazy(() => import('@/pages/FactoryReportPage').then((m) => ({ default: m.FactoryReportPage })))
import { FactoryMenuGate } from '@/components/FactoryMenuGate'
import { HomePage } from '@/pages/HomePage'
import { ScrapReceivingListPage } from '@/pages/ScrapReceivingListPage'
import { ScrapReceivingPage } from '@/pages/ScrapReceivingPage'
import { ScrapGradesPage } from '@/pages/ScrapGradesPage'
import { ScrapReceivingDetailPage } from '@/pages/ScrapReceivingDetailPage'
import { ScrapReceiptDocumentPage } from '@/pages/ScrapReceiptDocumentPage'
import { BatchesPage } from '@/pages/BatchesPage'
import { BatchDetailPage } from '@/pages/BatchDetailPage'
import { SuppliersPage } from '@/pages/SuppliersPage'
import { MastersPage } from '@/pages/MastersPage'
import { SecondGradePage } from '@/pages/SecondGradePage'
import { ProcessStageListPage } from '@/pages/ProcessStageListPage'
import { ProcessStagePage } from '@/pages/ProcessStagePage'
import { CrushSessionPage } from '@/pages/CrushSessionPage'
import { WashSessionPage } from '@/pages/WashSessionPage'
import { OverheadPage } from '@/pages/OverheadPage'
import { ProductionPage } from '@/pages/ProductionPage'
import { MachineProductionPage } from '@/pages/MachineProductionPage'
import { MachineWorkLogPage } from '@/pages/MachineWorkLogPage'
import { ProductionStorePage } from '@/pages/ProductionStorePage'
import { RecycleStorePage } from '@/pages/RecycleStorePage'
import { RecycleStoreHistoryPage } from '@/pages/RecycleStoreHistoryPage'
import { StoreLabelsReprintPage } from '@/pages/StoreLabelsReprintPage'
import { StoreAdditivePurchasePage } from '@/pages/StoreAdditivePurchasePage'
import { BatchLabelVerifyPage } from '@/pages/BatchLabelVerifyPage'
import { MaterialIssueHistoryPage } from '@/pages/MaterialIssueHistoryPage'
import { DamagedPage } from '@/pages/DamagedPage'
import { SecurityPage } from '@/pages/SecurityPage'
import { SecurityFormPage } from '@/pages/SecurityFormPage'
import { SecurityDetailPage } from '@/pages/SecurityDetailPage'
import { RecordProductionPage } from '@/pages/RecordProductionPage'
import { CompleteProductionPage } from '@/pages/CompleteProductionPage'
import { MachinePerformancePage } from '@/pages/MachinePerformancePage'
import { MachineDetailPage } from '@/pages/MachineDetailPage'
import { InventoryPage } from '@/pages/InventoryPage'
import { StockLedgerPage } from '@/pages/StockLedgerPage'
import { ProductStockMovementsPage } from '@/pages/ProductStockMovementsPage'
// Quality control is not in use.
// QC feature removed — historical DB models retained for batch-delete safety
import { SalesPage } from '@/pages/SalesPage'
import { NewSalePage } from '@/pages/NewSalePage'
import { SaleDetailPage } from '@/pages/SaleDetailPage'
import { SaleInvoicePage, SaleReceiptPage } from '@/pages/SaleDocumentPage'
import { DistributorsPage } from '@/pages/DistributorsPage'
import { DistributorDetailPage } from '@/pages/DistributorDetailPage'
import { RecordOutletSalePage } from '@/pages/RecordOutletSalePage'
import { ShopSalesPage } from '@/pages/ShopSalesPage'
import { ShopSaleDetailPage } from '@/pages/ShopSaleDetailPage'
import {
  ShopSaleInvoicePage,
  ShopSaleReceiptPage,
} from '@/pages/ShopSaleDocumentPage'
import { ShopBuyerDetailPage } from '@/pages/ShopBuyerDetailPage'
import { ShopCustomersPage } from '@/pages/ShopCustomersPage'
import { ProductPricingPage } from '@/pages/ProductPricingPage'
import { ProcessingMoneyPage } from '@/pages/ProcessingMoneyPage'
import { PaymentRequisitionsPage } from '@/pages/PaymentRequisitionsPage'
import { PaymentVouchersPage } from '@/pages/PaymentVouchersPage'
import { BankAccountsPage } from '@/pages/BankAccountsPage'
import { ExpensesPage } from '@/pages/ExpensesPage'
import { LabourPage } from '@/pages/LabourPage'
import { StaffFormPage } from '@/pages/StaffFormPage'
import { AttendancePage } from '@/pages/AttendancePage'
import { AttendanceRatesPage } from '@/pages/AttendanceRatesPage'
import { AttendanceCheckInPage } from '@/pages/AttendanceCheckInPage'
import { OperatorWorkPage } from '@/pages/OperatorWorkPage'
import { PayrollPage, PayrollRunPage, PayrollNewPage } from '@/pages/PayrollPage'
import { StaffLoansPage } from '@/pages/StaffLoansPage'
import { WorkTargetsPage } from '@/pages/WorkTargetsPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { AnnouncementsPage } from '@/pages/AnnouncementsPage'
import { AccountSecurityPage } from '@/pages/AccountSecurityPage'
import { FactoryBillingPage } from '@/pages/FactoryBillingPage'
import { AlertsPage } from '@/pages/AlertsPage'
import { GroupOverviewPage } from '@/pages/GroupOverviewPage'
const GroupFactoryDetailPage = lazy(() => import('@/pages/GroupFactoryDetailPage').then((m) => ({ default: m.GroupFactoryDetailPage })))
const GroupInventoryPage = lazy(() => import('@/pages/GroupInventoryPage').then((m) => ({ default: m.GroupInventoryPage })))
const GroupSalesPage = lazy(() => import('@/pages/GroupSalesPage').then((m) => ({ default: m.GroupSalesPage })))
const GroupExpensesPage = lazy(() => import('@/pages/GroupExpensesPage').then((m) => ({ default: m.GroupExpensesPage })))
const GroupPeoplePage = lazy(() => import('@/pages/GroupPeoplePage').then((m) => ({ default: m.GroupPeoplePage })))
const GroupAttendanceDetailPage = lazy(() => import('@/pages/GroupAttendanceDetailPage').then((m) => ({ default: m.GroupAttendanceDetailPage })))
const GroupPayrollDetailPage = lazy(() => import('@/pages/GroupPayrollDetailPage').then((m) => ({ default: m.GroupPayrollDetailPage })))
const GroupAlertsPage = lazy(() => import('@/pages/GroupAlertsPage').then((m) => ({ default: m.GroupAlertsPage })))
const GroupReportsPage = lazy(() => import('@/pages/GroupReportsPage').then((m) => ({ default: m.GroupReportsPage })))
const GroupOrdersPage = lazy(() => import('@/pages/GroupOrdersPage').then((m) => ({ default: m.GroupOrdersPage })))
const GroupSaleDetailPage = lazy(() => import('@/pages/GroupSaleDetailPage').then((m) => ({ default: m.GroupSaleDetailPage })))
const GroupSaleInvoicePage = lazy(() => import('@/pages/GroupSaleDocumentPage').then((m) => ({ default: m.GroupSaleInvoicePage })))
const GroupSaleReceiptPage = lazy(() => import('@/pages/GroupSaleDocumentPage').then((m) => ({ default: m.GroupSaleReceiptPage })))
const GroupCustomerDetailPage = lazy(() => import('@/pages/GroupCustomerDetailPage').then((m) => ({ default: m.GroupCustomerDetailPage })))
const GroupOrderDetailPage = lazy(() => import('@/pages/GroupOrderDetailPage').then((m) => ({ default: m.GroupOrderDetailPage })))
const GroupOrderInvoicePage = lazy(() => import('@/pages/GroupOrderDocumentPage').then((m) => ({ default: m.GroupOrderInvoicePage })))
const GroupStaffPage = lazy(() => import('@/pages/GroupStaffPage').then((m) => ({ default: m.GroupStaffPage })))
const GroupStaffFormPage = lazy(() => import('@/pages/GroupStaffFormPage').then((m) => ({ default: m.GroupStaffFormPage })))
const GroupWorkforcePage = lazy(() => import('@/pages/GroupWorkforcePage').then((m) => ({ default: m.GroupWorkforcePage })))
const GroupWorkforceFormPage = lazy(() => import('@/pages/GroupWorkforceFormPage').then((m) => ({ default: m.GroupWorkforceFormPage })))
import { InterCompanyPage } from '@/pages/InterCompanyPage'
import { TollingPage } from '@/pages/TollingPage'
import { TollingInvoicePage } from '@/pages/TollingInvoicePage'
import { useAuthStore } from '@/stores/auth-store'
import { installClearZeroOnNumberFocus } from '@/lib/clearZeroOnFocus'
import { extractSlugFromPath, updatePwaManifest } from '@/lib/pwaManifest'
import { consumePwaResumePath, rememberAppPath } from '@/lib/pwaResume'

function HomeOrGroup() {
  const user = useAuthStore((s) => s.user)
  if (user?.organization?.factoryType === 'GROUP') {
    return <Navigate to="/group" replace />
  }
  return <HomePage />
}

function ScopedAppShell() {
  const orgId = useAuthStore((s) => s.user?.organization?.id ?? 0)
  return <AppShell key={orgId} />
}

function ProductionRunRedirect() {
  const { id } = useParams()
  const runs = useQuery({
    queryKey: ['production-runs'],
    queryFn: async () => {
      const { data } = await api.get('/production/runs')
      return (data.data || []) as Array<{ id: number; batch?: { batchNumber: string } }>
    },
  })
  const run = runs.data?.find((r) => String(r.id) === id)
  if (runs.isLoading) return <p className="p-4 text-xs text-zinc-500">Loading batch details…</p>
  if (run?.batch?.batchNumber) {
    return <Navigate to={`/batches/${run.batch.batchNumber}`} replace />
  }
  return <Navigate to="/production" replace />
}

function CrushedSaleNewRedirect() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  if (!params.get('tab')) params.set('tab', 'crushed')
  const query = params.toString()
  return <Navigate to={`/pellet-sales/new${query ? `?${query}` : ''}`} replace />
}

function CrushedSaleDetailRedirect() {
  const { saleNumber } = useParams()
  return <Navigate to={`/pellet-sales/${saleNumber}`} replace />
}

function PlanEditRedirect() {
  const { id } = useParams()
  return <Navigate to={`/platform/billing/plans/${id}`} replace />
}

function SubscriptionDetailRedirect() {
  const { id } = useParams()
  return <Navigate to={`/platform/billing/subscriptions/${id}`} replace />
}

function PwaManifestSync() {
  const { pathname } = useLocation()
  const user = useAuthStore((s) => s.user)
  useEffect(() => {
    const pathSlug = extractSlugFromPath(pathname)
    const orgSlug = user?.organization?.slug || null
    const orgName = user?.organization?.name || null
    const isPlatform = pathname.startsWith('/platform')
    if (isPlatform) {
      updatePwaManifest({ slug: null, orgName: 'Factory Manager Platform' })
    } else if (pathSlug && (!orgSlug || pathSlug !== orgSlug.toLowerCase())) {
      updatePwaManifest({ slug: pathSlug, orgName: null })
    } else if (orgSlug || orgName) {
      updatePwaManifest({ slug: orgSlug, orgName })
    } else {
      updatePwaManifest({ slug: null, orgName: null })
    }
  }, [pathname, user?.organization?.slug, user?.organization?.name])
  return null
}

function AuthHydrator({ children }: { children: ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate)
  useEffect(() => {
    hydrate()
  }, [hydrate])
  return children
}

function PwaResume() {
  const location = useLocation()
  const navigate = useNavigate()
  const hydrated = useAuthStore((s) => s.hydrated)
  const user = useAuthStore((s) => s.user)

  useEffect(() => {
    if (!hydrated || !user) return
    const resumeTo = consumePwaResumePath(location.pathname, location.search)
    if (resumeTo) {
      navigate(resumeTo, { replace: true })
      return
    }
    rememberAppPath(location.pathname, location.search)
  }, [hydrated, user, location.pathname, location.search, navigate])

  return null
}

function App() {
  useEffect(() => {
    // Number inputs only — do not refetch every active query on focus/tab switch
    // (that stacked with React Query and made pages feel slow on every return).
    const uninstallClearZero = installClearZeroOnNumberFocus()
    return () => {
      uninstallClearZero()
    }
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <AuthHydrator>
        <BrowserRouter>
          <PwaManifestSync />
          <PwaResume />
          <OfflineBanner />
          <ErrorBoundary>
          <ActivityTracker />
          <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center text-xs text-zinc-400">Loading…</div>}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/login/:slug" element={<LoginPage />} />
            <Route path="/platform/login" element={<PlatformLoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/forgot-password/:slug" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/reset-password/:slug" element={<ResetPasswordPage />} />
            <Route path="/v/:batchNumber" element={<BatchLabelVerifyPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/change-password" element={<ChangePasswordPage />} />
              <Route element={<PlatformShell />}>
                <Route path="/platform" element={<PlatformOverviewPage />} />
                <Route path="/platform/factories" element={<PlatformFactoriesPage />} />
                <Route path="/platform/factories/new" element={<PlatformCreateFactoryPage />} />
                <Route path="/platform/factories/:id" element={<PlatformFactoryDetailPage />} />
                <Route path="/platform/factories/:id/opening-data" element={<PlatformFactoryOnboardingPage />} />
                <Route path="/platform/billing" element={<PlatformBillingPage />} />
                <Route path="/platform/billing/plans" element={<PlatformPlansPage />} />
                <Route path="/platform/billing/plans/:id" element={<PlatformPlanEditPage />} />
                <Route path="/platform/billing/subscriptions/:id" element={<PlatformSubscriptionPage />} />
                <Route path="/platform/subscriptions" element={<Navigate to="/platform/billing" replace />} />
                <Route path="/platform/subscriptions/plans" element={<Navigate to="/platform/billing/plans" replace />} />
                <Route path="/platform/subscriptions/plans/:id" element={<PlanEditRedirect />} />
                <Route path="/platform/subscriptions/:id" element={<SubscriptionDetailRedirect />} />
                <Route path="/platform/billing/invoices/new" element={<PlatformInvoiceCreatePage />} />
                <Route path="/platform/billing/invoices/:id" element={<PlatformInvoicePage />} />
                <Route path="/platform/billing/invoices/:id/print" element={<PlatformInvoicePrintPage />} />
                <Route path="/platform/billing/invoices/:id/receipt" element={<PlatformInvoiceReceiptPage />} />
                <Route path="/platform/billing/payments/:id/receipt" element={<PlatformPaymentReceiptPage />} />
                <Route path="/platform/admins" element={<PlatformAdminsPage />} />
                <Route path="/platform/admins/new" element={<PlatformAdminCreatePage />} />
                <Route path="/platform/health" element={<Navigate to="/platform" replace />} />
                <Route path="/platform/audit" element={<PlatformAuditPage />} />
                <Route path="/platform/analytics" element={<PlatformAnalyticsPage />} />
                <Route path="/platform/errors" element={<PlatformErrorsPage />} />
                <Route path="/platform/errors/:id" element={<PlatformErrorDetailPage />} />
                <Route path="/platform/db-health" element={<PlatformDbHealthPage />} />
                <Route path="/platform/security" element={<PlatformSecurityPage />} />
              </Route>
              <Route path="/tolling/:id/invoice" element={<TollingInvoicePage />} />
              <Route path="/shop/sales/:saleNumber/invoice" element={<ShopSaleInvoicePage />} />
              <Route path="/shop/sales/:saleNumber/receipt" element={<ShopSaleReceiptPage />} />
              <Route element={<FactoryMenuGate />}>
              <Route element={<ScopedAppShell />}>
                <Route path="/" element={<HomeOrGroup />} />
                <Route path="/account" element={<AccountSecurityPage />} />
                <Route path="/billing" element={<FactoryBillingPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/alerts" element={<AlertsPage />} />
                <Route path="/group" element={<GroupOverviewPage />} />
                <Route path="/group/factories/:id" element={<GroupFactoryDetailPage />} />
                <Route path="/group/inventory" element={<GroupInventoryPage />} />
                <Route path="/group/sales" element={<GroupSalesPage />} />
                <Route path="/group/sales/:orgId/:saleId" element={<GroupSaleDetailPage />} />
                <Route path="/group/sales/:orgId/:saleId/invoice" element={<GroupSaleInvoicePage />} />
                <Route path="/group/sales/:orgId/:saleId/receipt" element={<GroupSaleReceiptPage />} />
                <Route path="/group/customers/:orgId/:customerId" element={<GroupCustomerDetailPage />} />
                <Route path="/group/expenses" element={<GroupExpensesPage />} />
                <Route path="/group/people" element={<GroupPeoplePage />} />
                <Route path="/group/people/:orgId/attendance" element={<GroupAttendanceDetailPage />} />
                <Route path="/group/people/:orgId/payroll" element={<GroupPayrollDetailPage />} />
                <Route path="/group/alerts" element={<GroupAlertsPage />} />
                <Route path="/group/reports" element={<GroupReportsPage />} />
                <Route path="/group/orders" element={<GroupOrdersPage />} />
                <Route path="/group/orders/:kind/:id" element={<GroupOrderDetailPage />} />
                <Route path="/group/orders/:kind/:id/invoice" element={<GroupOrderInvoicePage />} />
                <Route path="/group/directory/operators" element={<GroupWorkforcePage directory="operators" />} />
                <Route path="/group/directory/operators/new" element={<GroupWorkforceFormPage directory="operators" />} />
                <Route
                  path="/group/directory/operators/:orgId/:id"
                  element={<GroupWorkforceFormPage directory="operators" />}
                />
                <Route path="/group/staff" element={<GroupStaffPage />} />
                <Route path="/group/staff/new" element={<GroupStaffFormPage />} />
                <Route path="/group/staff/:id" element={<GroupStaffFormPage />} />
                <Route path="/inter-company" element={<InterCompanyPage />} />
                <Route path="/tolling" element={<TollingPage />} />
                <Route path="/announcements" element={<AnnouncementsPage />} />
                <Route path="/floor" element={<Navigate to="/receiving" replace />} />
                <Route path="/receiving" element={<ScrapReceivingListPage />} />
                <Route path="/receiving/new" element={<ScrapReceivingPage />} />
                <Route path="/receiving/:id/edit" element={<ScrapReceivingPage />} />
                <Route path="/receiving/:id/grades" element={<ScrapGradesPage />} />
                <Route path="/receiving/:id/report" element={<ScrapReceiptDocumentPage />} />
                <Route path="/receiving/:id" element={<ScrapReceivingDetailPage />} />
                <Route path="/receiving/:id/invoice" element={<ScrapReceiptDocumentPage />} />
                <Route path="/receiving/:id/print" element={<ScrapReceiptDocumentPage />} />
                <Route path="/process/second-grade" element={<SecondGradePage />} />
                <Route path="/process/crushing/sessions/:id" element={<CrushSessionPage />} />
                <Route path="/process/washing/sessions/:id" element={<WashSessionPage stage="washing" />} />
                <Route path="/process/recycling/sessions/:id" element={<WashSessionPage stage="recycling" />} />
                <Route path="/process/recrushing/sessions/:id" element={<WashSessionPage stage="recrushing" />} />
                <Route path="/process/:stage" element={<ProcessStageListPage />} />
                <Route path="/process/:stage/new" element={<ProcessStagePage />} />
                <Route path="/production" element={<ProductionPage />} />
                <Route path="/production/store" element={<ProductionStorePage />} />
                <Route path="/recycle-store" element={<RecycleStorePage />} />
                <Route path="/recycle-store/history" element={<RecycleStoreHistoryPage />} />
                <Route path="/production/recycle-store" element={<Navigate to="/recycle-store" replace />} />
                <Route
                  path="/production/recycle-store/history"
                  element={<Navigate to="/recycle-store/history" replace />}
                />
                <Route path="/production/store/purchase" element={<StoreAdditivePurchasePage />} />
                <Route path="/production/store/labels" element={<StoreLabelsReprintPage />} />
                <Route path="/production/store/history" element={<MaterialIssueHistoryPage />} />
                <Route path="/production/damaged" element={<DamagedPage />} />
                <Route path="/production/damaged/new" element={<Navigate to="/production/damaged" replace />} />
                <Route path="/security" element={<SecurityPage />} />
                <Route path="/security/new" element={<SecurityFormPage />} />
                <Route path="/security/:id" element={<SecurityDetailPage />} />
                <Route path="/production/machines/:machineId/work" element={<MachineWorkLogPage />} />
                <Route path="/production/machines/:machineId" element={<MachineProductionPage />} />
                <Route path="/production/new" element={<RecordProductionPage />} />
                <Route path="/production/:id/work" element={<RecordProductionPage />} />
                <Route path="/production/:id" element={<ProductionRunRedirect />} />
                <Route path="/production/:id/complete" element={<CompleteProductionPage />} />
                <Route path="/machines" element={<MachinePerformancePage />} />
                <Route path="/machines/:id" element={<MachineDetailPage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/inventory/ledger" element={<StockLedgerPage />} />
                <Route
                  path="/inventory/products/:productId"
                  element={<ProductStockMovementsPage />}
                />
                <Route path="/pellet-sales" element={<SalesPage />} />
                <Route path="/pellet-sales/new" element={<NewSalePage />} />
                <Route path="/pellet-sales/:saleNumber/invoice" element={<SaleInvoicePage />} />
                <Route path="/pellet-sales/:saleNumber/receipt" element={<SaleReceiptPage />} />
                <Route path="/pellet-sales/:saleNumber" element={<SaleDetailPage />} />
                <Route path="/crushed-sales" element={<Navigate to="/pellet-sales" replace />} />
                <Route path="/crushed-sales/new" element={<CrushedSaleNewRedirect />} />
                <Route path="/crushed-sales/:saleNumber" element={<CrushedSaleDetailRedirect />} />
                <Route path="/sales" element={<SalesPage />} />
                <Route path="/sales/new" element={<NewSalePage />} />
                <Route path="/sales/:saleNumber/invoice" element={<SaleInvoicePage />} />
                <Route path="/sales/:saleNumber/receipt" element={<SaleReceiptPage />} />
                <Route path="/sales/:saleNumber" element={<SaleDetailPage />} />
                <Route path="/pricing" element={<ProductPricingPage />} />
                <Route path="/distributors" element={<DistributorsPage />} />
                <Route path="/distributors/:code" element={<DistributorDetailPage />} />
                <Route path="/shop/sales" element={<ShopSalesPage />} />
                <Route path="/shop/sales/new" element={<RecordOutletSalePage />} />
                <Route path="/shop/sales/:saleNumber" element={<ShopSaleDetailPage />} />
                <Route path="/shop/customers" element={<ShopCustomersPage />} />
                <Route path="/shop/customers/:buyerId" element={<ShopBuyerDetailPage />} />
                <Route path="/batches" element={<BatchesPage />} />
                <Route path="/batches/:batchNumber" element={<BatchDetailPage />} />
                <Route path="/expenses" element={<ExpensesPage />} />
                <Route path="/requisitions" element={<PaymentRequisitionsPage />} />
                <Route path="/payment-vouchers" element={<PaymentVouchersPage />} />
                <Route path="/wallet/:userId" element={<ProcessingMoneyPage />} />
                <Route path="/wallet" element={<ProcessingMoneyPage />} />
                <Route path="/processing-money/:userId" element={<ProcessingMoneyPage />} />
                <Route path="/processing-money" element={<ProcessingMoneyPage />} />
                <Route path="/bank-accounts" element={<BankAccountsPage />} />
                <Route path="/attendance" element={<AttendancePage />} />
                <Route path="/attendance/rates" element={<AttendanceRatesPage />} />
                <Route path="/attendance/check-in" element={<AttendanceCheckInPage />} />
                <Route path="/staff" element={<LabourPage directory="staff" />} />
                <Route path="/staff/new" element={<StaffFormPage directory="staff" />} />
                <Route path="/staff/:id" element={<StaffFormPage directory="staff" />} />
                <Route path="/staff/:id/access" element={<StaffFormPage directory="staff" />} />
                <Route path="/operators/new" element={<StaffFormPage directory="operators" />} />
                <Route path="/operators/:id" element={<OperatorWorkPage />} />
                <Route path="/operators" element={<LabourPage directory="operators" />} />
                <Route path="/labour" element={<Navigate to="/staff" replace />} />
                <Route path="/payroll" element={<PayrollPage />} />
                <Route path="/staff-loans" element={<StaffLoansPage />} />
                <Route path="/loans" element={<Navigate to="/staff-loans" replace />} />
                <Route path="/work-targets" element={<WorkTargetsPage />} />
                <Route path="/payroll/new" element={<PayrollNewPage />} />
                <Route path="/payroll/:runNumber" element={<PayrollRunPage />} />
                <Route path="/overhead" element={<OverheadPage />} />
                <Route path="/costs/overhead" element={<OverheadPage />} />
                <Route path="/intelligence" element={<Navigate to="/reports" replace />} />
                <Route path="/reports" element={<FactoryReportPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/suppliers" element={<SuppliersPage />} />
                <Route path="/masters" element={<MastersPage />} />
              </Route>
              </Route>
            </Route>
            <Route path="/:slug/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/:slug/reset-password" element={<ResetPasswordPage />} />
            <Route path="/:slug/login" element={<LoginPage />} />
            <Route path="/:slug" element={<LoginPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
      </AuthHydrator>
    </QueryClientProvider>
  )
}

export default App
