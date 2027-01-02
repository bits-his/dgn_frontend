import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { queryClient } from '@/lib/queryClient'
import { api } from '@/lib/api'
import { AppShell } from '@/components/AppShell'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { LoginPage } from '@/pages/LoginPage'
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
import { CostIntelligencePage } from '@/pages/CostIntelligencePage'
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
import { QcPage } from '@/pages/QcPage'
import { QcTrendsPage } from '@/pages/QcTrendsPage'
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
import { SalesMarginPage } from '@/pages/SalesMarginPage'
import { ProductPricingPage } from '@/pages/ProductPricingPage'
import { ProcessingMoneyPage } from '@/pages/ProcessingMoneyPage'
import { PaymentRequisitionsPage } from '@/pages/PaymentRequisitionsPage'
import { PaymentVouchersPage } from '@/pages/PaymentVouchersPage'
import { BankAccountsPage } from '@/pages/BankAccountsPage'
import { ExpensesPage } from '@/pages/ExpensesPage'
import { LabourPage } from '@/pages/LabourPage'
import { AttendancePage } from '@/pages/AttendancePage'
import { LiveAttendancePage } from '@/pages/LiveAttendancePage'
import { AttendanceDevicesPage } from '@/pages/AttendanceDevicesPage'
import { AttendanceDeviceDetailPage } from '@/pages/AttendanceDeviceDetailPage'
import { OperatorWorkPage } from '@/pages/OperatorWorkPage'
import { PayrollPage, PayrollRunPage } from '@/pages/PayrollPage'
import { OverheadPage } from '@/pages/OverheadPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { AlertsPage } from '@/pages/AlertsPage'
import { useAuthStore } from '@/stores/auth-store'
import { installClearZeroOnNumberFocus } from '@/lib/clearZeroOnFocus'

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
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/v/:batchNumber" element={<BatchLabelVerifyPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/sales/:saleNumber/invoice" element={<SaleInvoicePage />} />
              <Route path="/sales/:saleNumber/receipt" element={<SaleReceiptPage />} />
              <Route path="/shop/sales/:saleNumber/invoice" element={<ShopSaleInvoicePage />} />
              <Route path="/shop/sales/:saleNumber/receipt" element={<ShopSaleReceiptPage />} />
              <Route element={<AppShell />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/alerts" element={<AlertsPage />} />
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
                <Route path="/production/recycle-store" element={<RecycleStorePage />} />
                <Route
                  path="/production/recycle-store/history"
                  element={<RecycleStoreHistoryPage />}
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
                <Route path="/qc" element={<QcPage />} />
                <Route path="/qc/trends" element={<QcTrendsPage />} />
                <Route path="/sales" element={<SalesPage />} />
                <Route path="/sales/new" element={<NewSalePage />} />
                <Route path="/sales/margins" element={<SalesMarginPage />} />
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
                <Route path="/attendance/live" element={<LiveAttendancePage />} />
                <Route path="/settings/attendance-devices" element={<AttendanceDevicesPage />} />
                <Route path="/settings/attendance-devices/:id" element={<AttendanceDeviceDetailPage />} />
                <Route path="/staff" element={<LabourPage directory="staff" />} />
                <Route path="/operators/:id" element={<OperatorWorkPage />} />
                <Route path="/operators" element={<LabourPage directory="operators" />} />
                <Route path="/labour" element={<Navigate to="/staff" replace />} />
                <Route path="/payroll" element={<PayrollPage />} />
                <Route path="/payroll/:runNumber" element={<PayrollRunPage />} />
                <Route path="/costs/overhead" element={<OverheadPage />} />
                <Route path="/costs" element={<CostIntelligencePage />} />
                <Route path="/suppliers" element={<SuppliersPage />} />
                <Route path="/masters" element={<MastersPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthHydrator>
    </QueryClientProvider>
  )
}

export default App
