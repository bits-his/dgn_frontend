import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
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
import { PlatformSecurityPage } from '@/pages/platform/PlatformSecurityPage'
import { AccountSecurityPage } from '@/pages/AccountSecurityPage'
import { FactoryBillingPage } from '@/pages/FactoryBillingPage'
import { PlatformOverviewPage } from '@/pages/platform/PlatformOverviewPage'
import { PlatformFactoriesPage } from '@/pages/platform/PlatformFactoriesPage'
import { PlatformCreateFactoryPage } from '@/pages/platform/PlatformCreateFactoryPage'
import { PlatformFactoryDetailPage } from '@/pages/platform/PlatformFactoryDetailPage'
import { PlatformAuditPage } from '@/pages/platform/PlatformAuditPage'
import { PlatformAnalyticsPage } from '@/pages/platform/PlatformAnalyticsPage'
import { PlatformErrorsPage } from '@/pages/platform/PlatformErrorsPage'
import { PlatformErrorDetailPage } from '@/pages/platform/PlatformErrorDetailPage'
import { ActivityTracker } from '@/components/ActivityTracker'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { PlatformBillingPage } from '@/pages/platform/PlatformBillingPage'
import { PlatformInvoiceCreatePage } from '@/pages/platform/PlatformInvoiceCreatePage'
import { PlatformInvoicePage } from '@/pages/platform/PlatformInvoicePage'
import { PlatformInvoicePrintPage } from '@/pages/platform/PlatformInvoicePrintPage'
import { PlatformInvoiceReceiptPage, PlatformPaymentReceiptPage } from '@/pages/platform/PlatformReceiptPage'
import { PlatformPlansPage } from '@/pages/platform/PlatformPlansPage'
import { PlatformPlanEditPage } from '@/pages/platform/PlatformPlanEditPage'
import { PlatformSubscriptionPage } from '@/pages/platform/PlatformSubscriptionPage'
import { PlatformAdminsPage } from '@/pages/platform/PlatformAdminsPage'
import { PlatformAdminCreatePage } from '@/pages/platform/PlatformAdminCreatePage'
import { FactoryMenuGate } from '@/components/FactoryMenuGate'
import { HomePage } from '@/pages/HomePage'
import { ScrapReceivingListPage } from '@/pages/ScrapReceivingListPage'
import { ScrapReceivingPage } from '@/pages/ScrapReceivingPage'
import { ScrapReceivingDetailPage } from '@/pages/ScrapReceivingDetailPage'
import { BatchesPage } from '@/pages/BatchesPage'
import { BatchDetailPage } from '@/pages/BatchDetailPage'
import { SuppliersPage } from '@/pages/SuppliersPage'
import { MastersPage } from '@/pages/MastersPage'
import { SecondGradePage } from '@/pages/SecondGradePage'
import { ProcessStageListPage } from '@/pages/ProcessStageListPage'
import { ProcessStagePage } from '@/pages/ProcessStagePage'
import { IntelligencePage } from '@/pages/IntelligencePage'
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
// import { QcPage } from '@/pages/QcPage'
// import { QcTrendsPage } from '@/pages/QcTrendsPage'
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
import { AlertsPage } from '@/pages/AlertsPage'
import { ReportPage } from '@/pages/ReportPage'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { GroupOverviewPage } from '@/pages/GroupOverviewPage'
import { InterCompanyPage } from '@/pages/InterCompanyPage'
import { TollingPage } from '@/pages/TollingPage'
import { useAuthStore } from '@/stores/auth-store'
import { installClearZeroOnNumberFocus } from '@/lib/clearZeroOnFocus'
import { extractSlugFromPath, updatePwaManifest } from '@/lib/pwaManifest'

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
          <ErrorBoundary>
          <ActivityTracker />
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
                <Route path="/platform/security" element={<PlatformSecurityPage />} />
              </Route>
              <Route path="/sales/:saleNumber/invoice" element={<SaleInvoicePage />} />
              <Route path="/sales/:saleNumber/receipt" element={<SaleReceiptPage />} />
              <Route path="/shop/sales/:saleNumber/invoice" element={<ShopSaleInvoicePage />} />
              <Route path="/shop/sales/:saleNumber/receipt" element={<ShopSaleReceiptPage />} />
              <Route element={<FactoryMenuGate />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/account" element={<AccountSecurityPage />} />
                <Route path="/billing" element={<FactoryBillingPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/alerts" element={<AlertsPage />} />
                <Route path="/group" element={<GroupOverviewPage />} />
                <Route path="/inter-company" element={<InterCompanyPage />} />
                <Route path="/tolling" element={<TollingPage />} />
                <Route path="/announcements" element={<AnnouncementsPage />} />
                <Route path="/floor" element={<Navigate to="/receiving" replace />} />
                <Route path="/receiving" element={<ScrapReceivingListPage />} />
                <Route path="/receiving/new" element={<ScrapReceivingPage />} />
                <Route path="/receiving/:id/edit" element={<ScrapReceivingPage />} />
                <Route path="/receiving/:id" element={<ScrapReceivingDetailPage />} />
                <Route path="/process/second-grade" element={<SecondGradePage />} />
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
                {/* Quality control is not in use.
                <Route path="/qc" element={<QcPage />} />
                <Route path="/qc/trends" element={<QcTrendsPage />} />
                */}
                <Route path="/sales" element={<SalesPage />} />
                <Route path="/sales/new" element={<NewSalePage />} />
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
                <Route path="/intelligence" element={<IntelligencePage />} />
                <Route path="/reports" element={<ReportPage />} />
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
          </ErrorBoundary>
        </BrowserRouter>
      </AuthHydrator>
    </QueryClientProvider>
  )
}

export default App
