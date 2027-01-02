import { Fragment, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer, RefreshCw } from 'lucide-react'
import { api } from '@/lib/api'
import { getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { PageLayout } from '@/components/PageLayout'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'
import { DateRangePreset } from '@/components/DateRangePreset'
import { formatBusinessDate } from '@/lib/dates'
import { dateRangeApiParams, dateRangeLabel, type DateRangeState } from '@/lib/dateRange'
import { cn } from '@/lib/utils'

type StoreItem = {
  itemName: string
  form: string
  uom: string
  qty: number
  unitValue: number | null
  value: number | null
  valuationType?: 'COST' | 'SELLING'
}

type StoreStockRow = {
  locationCode: string | null
  storeName: string
  totalQty: number
  uom: string
  totalValue: number | null
  valuationType?: 'COST' | 'SELLING'
  items: StoreItem[]
}

type FactoryReportData = {
  from: string
  to: string
  rangePreset: string
  label: string
  currency: string
  organization?: { id: number; name: string; factoryType: string } | null
  financials: {
    totalRevenue: number
    factoryRevenue: number
    shopRevenue: number
    finishedRevenue: number
    pelletRevenue: number
    crushedRevenue: number
    discounts: number
    refunds: number
    cogs: number
    grossProfit: number
    grossMarginPercent: number
    operatingExpensesTotal: number
    batchExpensesTotal: number
    unallocatedExpenses: number
    payrollTotal: number
    unallocatedPayroll: number
    allocatedOverheadPool: number
    allocatedPeriods: string[]
    netProfit: number
    netMarginPercent: number
    cashCollected: number
    periodCollections?: number
    advanceDepositsInPeriod?: number
    shopRemittances?: number
    shopTransferCount?: number
    wageAdvancesIssued?: number
    wageAdvancesRecovered?: number
    staffLoansOutstanding?: number
    paymentVouchersPaid?: number
    balanceDue: number
    totalCustomerReceivables?: number
    totalCustomerAdvances?: number
  }
  scrapBuying: {
    summary: {
      receiptsCount: number
      grossWeight: number
      tareWeight: number
      wasteWeight: number
      netWeight: number
      purchaseCost: number
      transportCost: number
      loadingCost: number
      unloadingCost: number
      scaleCost: number
      netBagCost: number
      sortingCost: number
      supervisorCost: number
      otherCost: number
      totalInboundCost: number
      avgCostPerKg: number
    }
    bySupplier: Array<{
      supplierId: number | null
      name: string
      code: string | null
      runs: number
      netWeight: number
      purchaseCost: number
      extraCosts: number
      totalCost: number
      avgCostPerKg: number
    }>
    receipts: Array<{
      id: number
      batchNumber: string
      businessDate: string | null
      receivedAt: string
      supplierName: string
      materialName: string
      inboundForm: string
      netWeight: number
      wasteWeight: number
      pricePerKg: number
      purchaseCost: number
      extraCosts: number
      totalInboundCost: number
      stage: string
    }>
  }
  expenses: {
    summary: {
      approvedTotal: number
      factoryOverheadTotal: number
      batchDirectTotal: number
      unallocatedFactoryTotal: number
      pendingTotal: number
      expenseCount: number
    }
    byCategory: Array<{
      category: string
      costClass: string
      allocationScope: string
      count: number
      amount: number
    }>
    items: Array<{
      id: number
      expenseNumber: string
      businessDate: string | null
      category: string
      description: string
      vendorName: string | null
      allocationScope: string
      batchNumber: string | null
      paymentMethod: string
      amount: number
      status: string
    }>
  }
  payroll: {
    summary: {
      runCount: number
      payrollApprovedNet: number
      payrollPaid: number
      payrollDraftNet: number
      directLabourOffset: number
      netPayrollPool: number
      unallocatedPayrollPool: number
    }
    runs: Array<{
      id: number
      runNumber: string
      periodKey: string
      employeeCount: number
      totalGross: number
      totalNet: number
      totalPaid: number
      status: string
    }>
  }
  pipeline: {
    byStage: Array<{
      stage: string
      label: string
      runs: number
      inputKg: number
      usableKg: number
      wasteKg: number
      secondGradeKg?: number
      totalCost: number
      yieldPct: number
    }>
  }
  production: {
    summary: {
      runCount: number
      qtyProduced: number
      qtyGood: number
      qtyReject: number
      rejectPercent: number
      downtimeMinutes?: number
    }
    byProduct: Array<{
      productId: number | null
      productName: string
      uom: string
      runs: number
      qtyProduced: number
      qtyGood: number
      qtyReject: number
      rejectPercent: number
    }>
  }
  sales: {
    summary: {
      commercialSaleCount: number
      totalRevenue: number
      cogs: number
      grossProfit: number
      cashCollected: number
      balanceDue: number
    }
    items: Array<{
      id: number
      saleNumber: string
      businessDate: string | null
      customerName: string
      saleType: string
      saleKind: string
      qty: number
      totalAmount: number
      totalCost: number
      grossMargin: number
      amountPaid: number
      balanceDue: number
      paymentStatus: string
    }>
  }
  inventory: {
    rawScrapKg: number
    crushedKg: number
    washedKg: number
    recycleStoreKg: number
    prodStoreKg: number
    rawAndWipValue?: number
    finishedGoodsUnits: number
    finishedGoodsValue: number
    stores?: StoreStockRow[]
  }
  maintenance?: {
    summary: { count: number; totalCost: number; downtimeMinutes: number }
    items: Array<{
      id: number
      machineName: string
      title: string
      maintenanceType: string
      status: string
      downtimeMinutes: number
      cost: number
      performedDate: string | null
    }>
  }
  workforceAndQuality?: {
    attendance: { total: number; present: number; late: number; absent: number; hoursWorked: number; overtimeHours: number }
    qc: { total: number; passed: number; failed: number; rework: number }
  }
  interCompany?: {
    summary: { ordersCount: number; dispatchedKg: number; receivedKg: number; totalAmount: number; paidAmount: number }
    items: Array<{
      id: number
      orderNumber: string
      direction: 'OUT' | 'IN'
      counterparty: string
      colorCode: string | null
      dispatchedKg: number
      receivedKg: number | null
      totalAmount: number
      paidAmount: number
      status: string
    }>
  }
  tolling?: {
    summary: { jobsCount: number; inputKg: number; outputPelletKg: number; wasteKg: number; totalFee: number; paidAmount: number }
    items: Array<{
      id: number
      jobNumber: string
      clientName: string
      role: 'PROCESSOR' | 'OWNER'
      inputSentKg: number
      outputPelletKg: number
      wasteKg: number
      totalFee: number
      paidAmount: number
      status: string
    }>
  }
}

function money(n: number | null | undefined) {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return `₦${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function kg(n: number | null | undefined) {
  return `${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`
}

function num(n: number | null | undefined) {
  return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })
}

function saleKindLabel(kind: string) {
  const k = String(kind || '').toUpperCase()
  if (k === 'PELLET') return 'Pellet'
  if (k === 'CRUSHED') return 'Crushed'
  return 'Finished'
}

export function FactoryReportPage() {
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const [rangeState, setRangeState] = useState<DateRangeState>({ rangePreset: 'this_month' })
  const params = dateRangeApiParams(rangeState)
  const rangeLabel = dateRangeLabel(rangeState)

  const reportQuery = useQuery({
    queryKey: ['factory-report', orgId, params],
    queryFn: async () => {
      const { data } = await api.get('/reports/factory-summary', { params })
      return data.data as FactoryReportData
    },
  })

  const d = reportQuery.data
  const orgName = d?.organization?.name || user?.organization?.name || 'Factory'
  const orgMeta = [
    d?.currency || user?.organization?.currency || 'NGN',
    user?.organization?.timezone || 'Africa/Lagos',
  ]
    .filter(Boolean)
    .join(' · ')

  const activeStages = d ? d.pipeline.byStage.filter((st) => st.runs > 0) : []
  const stores = d?.inventory?.stores || []
  const hasScrap = Boolean(d && d.scrapBuying.receipts.length > 0)
  const hasExpensesOrPayroll = Boolean(
    d && (d.expenses.items.length > 0 || d.payroll.runs.length > 0),
  )
  const hasOps = Boolean(
    d && (activeStages.length > 0 || d.production.byProduct.length > 0),
  )
  const hasSales = Boolean(d && d.sales.items.length > 0)
  const hasInterCompanyOrTolling = Boolean(
    d && ((d.interCompany?.items.length || 0) > 0 || (d.tolling?.items.length || 0) > 0),
  )
  const hasMaintenanceOrOpsHealth = Boolean(
    d &&
      ((d.maintenance?.items.length || 0) > 0 ||
        (d.workforceAndQuality?.attendance.total || 0) > 0 ||
        (d.workforceAndQuality?.qc.total || 0) > 0),
  )
  const hasInventory = stores.length > 0

  const operationalSections = d
    ? [
        {
          id: 'sales',
          title: 'Sales & Collections',
          hasData: hasSales,
          emptyText: 'No commercial sales recorded.',
          render: () => (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 print:text-zinc-800">
                <span>
                  Finished: <strong className="text-zinc-900">{money(d.financials.finishedRevenue)}</strong>
                  {d.financials.pelletRevenue > 0 ? ` · Pellets: ${money(d.financials.pelletRevenue)}` : ''}
                  {d.financials.crushedRevenue > 0 ? ` · Crushed: ${money(d.financials.crushedRevenue)}` : ''}
                  {d.financials.shopRevenue > 0 ? ` · Shop: ${money(d.financials.shopRevenue)}` : ''}
                </span>
                <span>
                  Collected <strong className="text-emerald-700 print:text-black">{money(d.sales.summary.cashCollected)}</strong>
                  {' · '}Unpaid <strong className="text-amber-700 print:text-black">{money(d.sales.summary.balanceDue)}</strong>
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                      <th className="py-1.5 pr-3">Date</th>
                      <th className="py-1.5 pr-3">Customer</th>
                      <th className="py-1.5 pr-3">Type</th>
                      <th className="py-1.5 pr-3 text-right">Amount</th>
                      <th className="py-1.5 pr-3 text-right">Cost</th>
                      <th className="py-1.5 pr-3 text-right">Margin</th>
                      <th className="py-1.5 pr-3 text-right">Paid</th>
                      <th className="py-1.5 text-right">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                    {d.sales.items.map((s) => (
                      <tr key={s.id} className="print:break-inside-avoid">
                        <td className="py-1.5 pr-3 whitespace-nowrap text-zinc-600">{formatBusinessDate(s.businessDate)}</td>
                        <td className="py-1.5 pr-3 font-medium text-zinc-900">{s.customerName}</td>
                        <td className="py-1.5 pr-3 text-[11px] text-zinc-500">{saleKindLabel(s.saleKind)}</td>
                        <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{money(s.totalAmount)}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">{money(s.totalCost)}</td>
                        <td className={cn('py-1.5 pr-3 text-right font-semibold tabular-nums print:text-black', s.grossMargin < 0 ? 'text-rose-700' : 'text-emerald-700')}>
                          {money(s.grossMargin)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{money(s.amountPaid)}</td>
                        <td className={cn('py-1.5 text-right tabular-nums print:text-black', s.balanceDue > 0.01 ? 'font-semibold text-amber-700' : 'text-zinc-500')}>
                          {money(s.balanceDue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ),
        },
        {
          id: 'scrap',
          title: 'Scrap & Raw Materials Bought',
          hasData: hasScrap,
          emptyText: 'No scrap purchases recorded.',
          render: () => {
            const s = d.scrapBuying.summary
            const extraTotal = +(s.totalInboundCost - s.purchaseCost).toFixed(2)
            const expenseMix = [
              { label: 'Transport', val: s.transportCost },
              { label: 'Loading', val: s.loadingCost },
              { label: 'Unloading', val: s.unloadingCost },
              { label: 'Scale', val: s.scaleCost },
              { label: 'Net bags', val: s.netBagCost },
              { label: 'Sorting', val: s.sortingCost },
              { label: 'Supervisor', val: s.supervisorCost },
              { label: 'Other', val: s.otherCost },
            ].filter((x) => x.val > 0.001)
            return (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 print:text-zinc-800">
                  <span>
                    {s.receiptsCount} buys · Net <strong className="text-zinc-900">{kg(s.netWeight)}</strong>
                    {s.wasteWeight > 0 ? ` · Waste ${kg(s.wasteWeight)}` : ''}
                    {' · '}Avg <strong className="text-zinc-900">{money(s.avgCostPerKg)}/kg</strong>
                  </span>
                  <span>
                    Material <strong className="text-zinc-900">{money(s.purchaseCost)}</strong>
                    {' · '}Expenses <strong className="text-zinc-900">{money(extraTotal)}</strong>
                    {' · '}Total <strong className="text-zinc-900">{money(s.totalInboundCost)}</strong>
                  </span>
                </div>
                {expenseMix.length > 0 ? (
                  <p className="text-[11px] text-zinc-500">
                    Buying expense breakdown: {expenseMix.map((x) => `${x.label} ${money(x.val)}`).join(' · ')}
                  </p>
                ) : null}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                        <th className="py-1.5 pr-3">Date</th>
                        <th className="py-1.5 pr-3">Supplier</th>
                        <th className="py-1.5 pr-3">Material</th>
                        <th className="py-1.5 pr-3 text-right">Net kg</th>
                        <th className="py-1.5 pr-3 text-right">Purchase</th>
                        <th className="py-1.5 pr-3 text-right">Expenses</th>
                        <th className="py-1.5 pr-3 text-right">Total</th>
                        <th className="dgn-print-hide py-1.5 text-right">Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                      {d.scrapBuying.receipts.map((r) => (
                        <tr key={r.id} className="print:break-inside-avoid">
                          <td className="py-1.5 pr-3 whitespace-nowrap text-zinc-600">{formatBusinessDate(r.businessDate)}</td>
                          <td className="py-1.5 pr-3 font-medium text-zinc-900">{r.supplierName}</td>
                          <td className="py-1.5 pr-3 text-zinc-600">
                            {r.materialName} ({r.inboundForm})
                            {r.wasteWeight > 0 ? ` · ${kg(r.wasteWeight)} waste` : ''}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{kg(r.netWeight)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{money(r.purchaseCost)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">{money(r.extraCosts)}</td>
                          <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{money(r.totalInboundCost)}</td>
                          <td className="dgn-print-hide py-1.5 text-right">
                            <Link
                              to={`/receiving/${r.id}/report`}
                              className="text-[11px] font-semibold text-[var(--accent-strong)] hover:underline"
                            >
                              Summary
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {d.scrapBuying.bySupplier.length > 1 ? (
                  <p className="text-[11px] text-zinc-600">
                    Top suppliers: {d.scrapBuying.bySupplier.slice(0, 5).map((sup) => `${sup.name} (${kg(sup.netWeight)} · ${money(sup.totalCost)})`).join(' · ')}
                  </p>
                ) : null}
              </div>
            )
          },
        },
        {
          id: 'ops',
          title: 'Processing & Production',
          hasData: hasOps,
          emptyText: 'No processing or production runs recorded.',
          render: () => {
            const totalWaste = activeStages.reduce((s, st) => s + Number(st.wasteKg || 0), 0)
            const totalSecondGrade = activeStages.reduce((s, st) => s + Number(st.secondGradeKg || 0), 0)
            return (
              <div className="space-y-3">
                {activeStages.length > 0 ? (
                  <div className="space-y-1.5">
                    {(totalWaste > 0 || totalSecondGrade > 0) ? (
                      <p className="text-[11px] text-zinc-600">
                        Total process waste: <strong className="text-zinc-900">{kg(totalWaste)}</strong>
                        {totalSecondGrade > 0 ? ` · Second grade recovered: ${kg(totalSecondGrade)}` : ''}
                      </p>
                    ) : null}
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                            <th className="py-1.5 pr-3">Stage</th>
                            <th className="py-1.5 pr-3 text-right">Runs</th>
                            <th className="py-1.5 pr-3 text-right">Input</th>
                            <th className="py-1.5 pr-3 text-right">Usable</th>
                            <th className="py-1.5 pr-3 text-right">Waste</th>
                            <th className="py-1.5 pr-3 text-right">Yield</th>
                            <th className="py-1.5 text-right">Stage Cost</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                          {activeStages.map((st) => (
                            <tr key={st.stage} className="print:break-inside-avoid">
                              <td className="py-1.5 pr-3 font-semibold">{st.label}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">{st.runs}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">{kg(st.inputKg)}</td>
                              <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{kg(st.usableKg)}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">{kg(st.wasteKg)}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">{st.yieldPct}%</td>
                              <td className="py-1.5 text-right font-semibold tabular-nums">{money(st.totalCost)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}

                {d.production.byProduct.length > 0 ? (
                  <div className="overflow-x-auto">
                    <p className="mb-1 text-xs font-semibold text-zinc-700">
                      Finished Goods ({d.production.summary.runCount} runs · {num(d.production.summary.qtyGood)} good · {num(d.production.summary.qtyReject)} reject)
                    </p>
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                          <th className="py-1.5 pr-3">Product</th>
                          <th className="py-1.5 pr-3 text-right">Runs</th>
                          <th className="py-1.5 pr-3 text-right">Produced</th>
                          <th className="py-1.5 pr-3 text-right">Good</th>
                          <th className="py-1.5 text-right">Reject</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                        {d.production.byProduct.map((p, idx) => (
                          <tr key={p.productId ?? idx} className="print:break-inside-avoid">
                            <td className="py-1.5 pr-3 font-semibold">{p.productName}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums">{p.runs}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums">{num(p.qtyProduced)} {p.uom}</td>
                            <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{num(p.qtyGood)} {p.uom}</td>
                            <td className="py-1.5 text-right tabular-nums">{num(p.qtyReject)} ({p.rejectPercent}%)</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            )
          },
        },
        {
          id: 'expenses',
          title: 'Expenses & Payroll',
          hasData: hasExpensesOrPayroll,
          emptyText: 'No operating expenses or payroll recorded.',
          render: () => (
            <div className="space-y-3">
              {d.expenses.byCategory.length > 0 ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-700">
                  {d.expenses.byCategory.map((c, idx) => (
                    <span key={idx}>
                      {c.category}: <strong className="tabular-nums text-zinc-900">{money(c.amount)}</strong>
                    </span>
                  ))}
                </div>
              ) : null}

              {d.expenses.items.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                        <th className="py-1.5 pr-3">Date</th>
                        <th className="py-1.5 pr-3">Category</th>
                        <th className="py-1.5 pr-3">Description</th>
                        <th className="py-1.5 pr-3">Scope</th>
                        <th className="py-1.5 pr-3">Status</th>
                        <th className="py-1.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                      {d.expenses.items.map((ex) => (
                        <tr key={ex.id} className="print:break-inside-avoid">
                          <td className="py-1.5 pr-3 whitespace-nowrap text-zinc-600">{formatBusinessDate(ex.businessDate)}</td>
                          <td className="py-1.5 pr-3 font-medium">{ex.category}</td>
                          <td className="py-1.5 pr-3 text-zinc-600">{ex.description}</td>
                          <td className="py-1.5 pr-3 text-[11px] text-zinc-500">{ex.batchNumber || ex.allocationScope}</td>
                          <td className="py-1.5 pr-3 text-[11px]">{ex.status}</td>
                          <td className="py-1.5 text-right font-semibold tabular-nums">{money(ex.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {d.payroll.runs.length > 0 ? (
                <div className="overflow-x-auto">
                  <p className="mb-1 text-xs font-semibold text-zinc-700">
                    Payroll ({d.payroll.summary.runCount} runs · Net pool after batch labour: {money(d.payroll.summary.netPayrollPool)})
                  </p>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                        <th className="py-1.5 pr-3">Run</th>
                        <th className="py-1.5 pr-3">Period</th>
                        <th className="py-1.5 pr-3 text-right">Staff</th>
                        <th className="py-1.5 pr-3 text-right">Gross</th>
                        <th className="py-1.5 pr-3 text-right">Net</th>
                        <th className="py-1.5 pr-3 text-right">Paid</th>
                        <th className="py-1.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                      {d.payroll.runs.map((p) => (
                        <tr key={p.id} className="print:break-inside-avoid">
                          <td className="py-1.5 pr-3 font-mono font-semibold">{p.runNumber}</td>
                          <td className="py-1.5 pr-3">{p.periodKey}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{p.employeeCount}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{money(p.totalGross)}</td>
                          <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{money(p.totalNet)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{money(p.totalPaid)}</td>
                          <td className="py-1.5 text-right text-[11px]">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ),
        },
        {
          id: 'intercompany',
          title: 'Inter-Factory Orders & Tolling',
          hasData: hasInterCompanyOrTolling,
          emptyText: 'No sister-factory orders or contract tolling jobs in this period.',
          render: () => (
            <div className="space-y-3">
              {d.interCompany && d.interCompany.items.length > 0 ? (
                <div className="overflow-x-auto">
                  <p className="mb-1 text-xs font-semibold text-zinc-700">
                    Inter-Factory Orders ({d.interCompany.summary.ordersCount} · {kg(d.interCompany.summary.dispatchedKg)} · Total {money(d.interCompany.summary.totalAmount)} · Paid {money(d.interCompany.summary.paidAmount)})
                  </p>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                        <th className="py-1.5 pr-3">Factory</th>
                        <th className="py-1.5 pr-3">Direction</th>
                        <th className="py-1.5 pr-3">Color</th>
                        <th className="py-1.5 pr-3 text-right">Dispatched</th>
                        <th className="py-1.5 pr-3 text-right">Amount</th>
                        <th className="py-1.5 pr-3 text-right">Paid</th>
                        <th className="py-1.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                      {d.interCompany.items.map((ic) => (
                        <tr key={ic.id} className="print:break-inside-avoid">
                          <td className="py-1.5 pr-3 font-medium text-zinc-900">{ic.counterparty}</td>
                          <td className="py-1.5 pr-3 text-zinc-600">{ic.direction === 'OUT' ? 'Sent out' : 'Received'}</td>
                          <td className="py-1.5 pr-3 text-zinc-600">{ic.colorCode || 'Mixed'}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{kg(ic.dispatchedKg)}</td>
                          <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{money(ic.totalAmount)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{money(ic.paidAmount)}</td>
                          <td className="py-1.5 text-right text-[11px]">{ic.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {d.tolling && d.tolling.items.length > 0 ? (
                <div className="overflow-x-auto">
                  <p className="mb-1 text-xs font-semibold text-zinc-700">
                    Tolling Jobs ({d.tolling.summary.jobsCount} · Input {kg(d.tolling.summary.inputKg)} · Output {kg(d.tolling.summary.outputPelletKg)} · Fees {money(d.tolling.summary.totalFee)})
                  </p>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                        <th className="py-1.5 pr-3">Client / Owner</th>
                        <th className="py-1.5 pr-3 text-right">Input</th>
                        <th className="py-1.5 pr-3 text-right">Output</th>
                        <th className="py-1.5 pr-3 text-right">Waste</th>
                        <th className="py-1.5 pr-3 text-right">Fee</th>
                        <th className="py-1.5 pr-3 text-right">Paid</th>
                        <th className="py-1.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                      {d.tolling.items.map((tj) => (
                        <tr key={tj.id} className="print:break-inside-avoid">
                          <td className="py-1.5 pr-3 font-medium text-zinc-900">{tj.clientName}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{kg(tj.inputSentKg)}</td>
                          <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{kg(tj.outputPelletKg)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">{kg(tj.wasteKg)}</td>
                          <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{money(tj.totalFee)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{money(tj.paidAmount)}</td>
                          <td className="py-1.5 text-right text-[11px]">{tj.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ),
        },
        {
          id: 'ops-health',
          title: 'Maintenance, Quality & Attendance',
          hasData: hasMaintenanceOrOpsHealth,
          emptyText: 'No maintenance logs, QC checks, or attendance recorded.',
          render: () => (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-zinc-600">
                {d.workforceAndQuality && d.workforceAndQuality.attendance.total > 0 ? (
                  <span>
                    Attendance: <strong className="text-zinc-900">{d.workforceAndQuality.attendance.present}</strong> present
                    {d.workforceAndQuality.attendance.late > 0 ? ` · ${d.workforceAndQuality.attendance.late} late` : ''}
                    {d.workforceAndQuality.attendance.absent > 0 ? ` · ${d.workforceAndQuality.attendance.absent} absent` : ''}
                    {d.workforceAndQuality.attendance.overtimeHours > 0 ? ` · ${num(d.workforceAndQuality.attendance.overtimeHours)}h OT` : ''}
                  </span>
                ) : null}
                {d.workforceAndQuality && d.workforceAndQuality.qc.total > 0 ? (
                  <span>
                    QC checks: <strong className="text-zinc-900">{d.workforceAndQuality.qc.passed}/{d.workforceAndQuality.qc.total}</strong> passed
                    {d.workforceAndQuality.qc.failed > 0 ? ` · ${d.workforceAndQuality.qc.failed} failed` : ''}
                    {d.workforceAndQuality.qc.rework > 0 ? ` · ${d.workforceAndQuality.qc.rework} rework` : ''}
                  </span>
                ) : null}
                {d.maintenance && d.maintenance.summary.count > 0 ? (
                  <span>
                    Maintenance: <strong className="text-zinc-900">{d.maintenance.summary.count} jobs</strong> · Cost <strong className="text-zinc-900">{money(d.maintenance.summary.totalCost)}</strong>
                    {d.maintenance.summary.downtimeMinutes > 0 ? ` · ${d.maintenance.summary.downtimeMinutes} mins downtime` : ''}
                  </span>
                ) : null}
              </div>

              {d.maintenance && d.maintenance.items.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                        <th className="py-1.5 pr-3">Date</th>
                        <th className="py-1.5 pr-3">Machine</th>
                        <th className="py-1.5 pr-3">Work done</th>
                        <th className="py-1.5 pr-3 text-right">Downtime</th>
                        <th className="py-1.5 text-right">Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 print:divide-zinc-200">
                      {d.maintenance.items.map((m) => (
                        <tr key={m.id} className="print:break-inside-avoid">
                          <td className="py-1.5 pr-3 whitespace-nowrap text-zinc-600">{formatBusinessDate(m.performedDate)}</td>
                          <td className="py-1.5 pr-3 font-medium text-zinc-900">{m.machineName}</td>
                          <td className="py-1.5 pr-3 text-zinc-600">{m.title} ({m.maintenanceType})</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">{m.downtimeMinutes ? `${m.downtimeMinutes} min` : '—'}</td>
                          <td className="py-1.5 text-right font-semibold tabular-nums">{money(m.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ),
        },
      ]
    : []

  const activeSections = operationalSections.filter((s) => s.hasData)
  const emptySections = operationalSections.filter((s) => !s.hasData)

  return (
    <PageLayout
      title="Factory Report"
      description={`${orgName} · ${rangeLabel} (${formatBusinessDate(d?.from)} – ${formatBusinessDate(d?.to)})`}
      printHideHeader
      className="print:bg-white print:p-0"
      cardClassName="print:border-0 print:bg-white print:shadow-none"
      contentClassName="print:p-0"
      actions={
        <div className="dgn-print-hide flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <DateRangePreset
            value={rangeState}
            onChange={setRangeState}
            className="w-full sm:w-auto"
            triggerClassName="w-full sm:w-[170px]"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => reportQuery.refetch()}
            title="Refresh report"
          >
            <RefreshCw className={cn('size-3.5', reportQuery.isFetching && 'animate-spin')} />
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 px-3 text-xs font-semibold"
            disabled={!d}
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" />
            <span>Print</span>
          </Button>
        </div>
      }
    >
      {reportQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-lg bg-zinc-100" />
          ))}
        </div>
      ) : reportQuery.isError || !d ? (
        <div className="rounded-lg bg-red-50 p-4 text-xs text-red-700">
          Could not load factory report.
        </div>
      ) : (
        <div className="space-y-5 print:space-y-4">
          {/* Print-only Invoice/Statement Header */}
          <header className="hidden print:flex items-start justify-between gap-4 border-b border-zinc-400 pb-4">
            <div className="flex items-center gap-3">
              <BrandMark size={48} className="size-12 shrink-0" />
              <div>
                <p className="text-lg font-bold leading-tight text-zinc-900">{orgName}</p>
                <p className="mt-0.5 text-xs text-zinc-600">{orgMeta}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                Statement
              </p>
              <p className="mt-0.5 text-base font-bold text-zinc-900">{rangeLabel}</p>
              <p className="mt-0.5 text-xs text-zinc-600">
                {formatBusinessDate(d.from)} – {formatBusinessDate(d.to)}
              </p>
              <p className="text-[11px] text-zinc-500">
                Printed {new Date().toLocaleDateString()}
              </p>
            </div>
          </header>

          {/* 1. Profit & Loss Summary */}
          <section className="rounded-lg bg-white p-3 sm:p-4 print:rounded-none print:p-0 print:border-b print:border-zinc-300 print:pb-4 print:break-inside-avoid">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                1. Profit &amp; Loss Summary
              </h2>
              <span className="text-[11px] text-zinc-500">
                {d.financials.allocatedPeriods.length > 0
                  ? `Overhead allocated (${d.financials.allocatedPeriods.join(', ')}) included in COGS`
                  : 'Unallocated expenses & payroll deducted below'}
              </span>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <dl className="divide-y divide-zinc-100 text-xs print:divide-zinc-200">
                <StatementRow label="Commercial sales revenue" value={money(d.financials.totalRevenue)} strong />
                <StatementRow label="Cost of goods sold (COGS)" value={`− ${money(d.financials.cogs)}`} muted />
                <StatementRow
                  label={`Gross profit (${d.financials.grossMarginPercent}%)`}
                  value={money(d.financials.grossProfit)}
                  strong
                />
                <StatementRow label="Operating expenses (unallocated)" value={`− ${money(d.financials.unallocatedExpenses)}`} muted />
                <StatementRow label="Payroll / wages (unallocated)" value={`− ${money(d.financials.unallocatedPayroll)}`} muted />
                <StatementRow
                  label={`Net profit (${d.financials.netMarginPercent}%)`}
                  value={money(d.financials.netProfit)}
                  highlight={d.financials.netProfit >= 0 ? 'good' : 'bad'}
                />
              </dl>

              <dl className="divide-y divide-zinc-100 text-xs print:divide-zinc-200">
                <StatementRow label="Cash collected on period sales" value={money(d.financials.cashCollected)} strong />
                {(d.financials.periodCollections || 0) > 0.01 ? (
                  <StatementRow label="Customer payments received (all invoices)" value={money(d.financials.periodCollections)} />
                ) : null}
                {(d.financials.advanceDepositsInPeriod || 0) > 0.01 ? (
                  <StatementRow label="New advance deposits received" value={money(d.financials.advanceDepositsInPeriod)} />
                ) : null}
                {(d.financials.shopRemittances || 0) > 0.01 ? (
                  <StatementRow label="Shop remittances banked" value={money(d.financials.shopRemittances)} />
                ) : null}
                <StatementRow
                  label="Total customer receivables (live)"
                  value={money(d.financials.totalCustomerReceivables ?? d.financials.balanceDue)}
                />
                {(d.financials.totalCustomerAdvances || 0) > 0.01 ? (
                  <StatementRow label="Customer advances held (live)" value={money(d.financials.totalCustomerAdvances)} />
                ) : null}
                <StatementRow label="Scrap bought (landed spend)" value={money(d.scrapBuying.summary.totalInboundCost)} />
                <StatementRow label="Approved expenses (all scopes)" value={money(d.expenses.summary.approvedTotal)} />
                <StatementRow label="Payroll approved / paid" value={`${money(d.payroll.summary.payrollApprovedNet)} / ${money(d.payroll.summary.payrollPaid)}`} />
                {(d.financials.wageAdvancesIssued || 0) > 0.01 || (d.financials.staffLoansOutstanding || 0) > 0.01 ? (
                  <StatementRow
                    label="Staff advances issued / Active loans"
                    value={`${money(d.financials.wageAdvancesIssued)} / ${money(d.financials.staffLoansOutstanding)}`}
                    muted
                  />
                ) : null}
                {(d.financials.paymentVouchersPaid || 0) > 0.01 ? (
                  <StatementRow label="Payment vouchers funded" value={money(d.financials.paymentVouchersPaid)} muted />
                ) : null}
                <StatementRow label="Discounts & returns" value={`${money(d.financials.discounts)} · ${money(d.financials.refunds)}`} muted />
              </dl>
            </div>
          </section>

          {/* Active Operational Sections */}
          {activeSections.map((sec, idx) => (
            <ReportSection key={sec.id} number={idx + 2} title={sec.title}>
              {sec.render()}
            </ReportSection>
          ))}

          {/* Current Stock on Hand by Store */}
          {hasInventory ? (
            <ReportSection number={activeSections.length + 2} title="Current Stock on Hand (Live)">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600">
                <span>
                  {(d.inventory.rawAndWipValue || 0) > 0
                    ? `Raw, WIP & pellet stock (at cost): ${money(d.inventory.rawAndWipValue)}`
                    : 'Raw, WIP & pellet stock valued at cost where available'}
                  {d.inventory.finishedGoodsValue > 0
                    ? ` · Finished goods (est. selling): ${money(d.inventory.finishedGoodsValue)}`
                    : ''}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-300 text-left text-[10px] uppercase tracking-wider text-zinc-500 print:text-zinc-700">
                      <th className="py-1.5 pr-3">Item / Color</th>
                      <th className="py-1.5 pr-3">Form</th>
                      <th className="py-1.5 pr-3 text-right">Qty on hand</th>
                      <th className="py-1.5 pr-3 text-right">Unit value</th>
                      <th className="py-1.5 text-right">Est. value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stores.map((st) => (
                      <FragmentRows key={st.locationCode || st.storeName} store={st} />
                    ))}
                  </tbody>
                </table>
              </div>
            </ReportSection>
          ) : null}

          {/* Empty / Zero-Activity Sections pushed to the bottom */}
          {emptySections.length > 0 || !hasInventory ? (
            <section className="rounded-lg bg-zinc-50/70 p-3 sm:p-4 print:rounded-none print:bg-white print:p-0 print:pt-2 print:break-inside-avoid">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 print:text-zinc-600">
                No activity in this period
              </p>
              <div className="divide-y divide-zinc-200/70 text-xs">
                {emptySections.map((sec) => (
                  <div key={sec.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span className="font-medium text-zinc-700">{sec.title}</span>
                    <span className="text-[11px] text-zinc-500">{sec.emptyText}</span>
                  </div>
                ))}
                {!hasInventory ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span className="font-medium text-zinc-700">Stock on Hand</span>
                    <span className="text-[11px] text-zinc-500">No inventory balances on hand.</span>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Print-only Footer */}
          <footer className="hidden print:block border-t border-zinc-300 pt-3 text-[11px] text-zinc-600">
            {orgName} · {formatBusinessDate(d.from)} – {formatBusinessDate(d.to)}
          </footer>
        </div>
      )}
    </PageLayout>
  )
}

function ReportSection({
  number,
  title,
  breakInsideAvoid = false,
  children,
}: {
  number: number
  title: string
  breakInsideAvoid?: boolean
  children: ReactNode
}) {
  return (
    <section
      className={cn(
        'rounded-lg bg-white p-3 sm:p-4 print:rounded-none print:border-b print:border-zinc-300 print:p-0 print:pb-4',
        breakInsideAvoid && 'print:break-inside-avoid',
      )}
    >
      <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-zinc-700">
        {number}. {title}
      </h2>
      {children}
    </section>
  )
}

function FragmentRows({ store }: { store: StoreStockRow }) {
  const isSelling = store.valuationType === 'SELLING'
  return (
    <Fragment>
      <tr className="border-t border-zinc-200 bg-zinc-50/80 print:break-inside-avoid print:bg-zinc-100">
        <td colSpan={2} className="py-1.5 pr-3 font-bold text-zinc-900">
          {store.storeName}
          {isSelling ? (
            <span className="ml-2 text-[10px] font-normal text-zinc-500">(selling value)</span>
          ) : null}
        </td>
        <td className="py-1.5 pr-3 text-right font-bold tabular-nums text-zinc-900">
          {num(store.totalQty)} {store.uom}
        </td>
        <td className="py-1.5 pr-3 text-right text-[11px] text-zinc-500">—</td>
        <td className="py-1.5 text-right font-bold tabular-nums text-zinc-900">
          {store.totalValue != null ? money(store.totalValue) : '—'}
        </td>
      </tr>
      {store.items.map((it, idx) => (
        <tr key={idx} className="border-t border-zinc-100 print:break-inside-avoid print:border-zinc-200">
          <td className="py-1.5 pl-3 pr-3 font-medium text-zinc-800">{it.itemName}</td>
          <td className="py-1.5 pr-3 text-zinc-600">{it.form}</td>
          <td className="py-1.5 pr-3 text-right tabular-nums">
            {num(it.qty)} {it.uom}
          </td>
          <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-600">
            {it.unitValue != null ? `${money(it.unitValue)}/${it.uom === 'pcs' ? 'pc' : it.uom}` : '—'}
          </td>
          <td className="py-1.5 text-right tabular-nums text-zinc-800">
            {it.value != null ? money(it.value) : '—'}
          </td>
        </tr>
      ))}
    </Fragment>
  )
}

function StatementRow({
  label,
  value,
  strong = false,
  muted = false,
  highlight,
}: {
  label: string
  value: string
  strong?: boolean
  muted?: boolean
  highlight?: 'good' | 'bad'
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className={cn(muted ? 'text-zinc-500' : 'text-zinc-700', (strong || highlight) && 'font-semibold text-zinc-900')}>
        {label}
      </dt>
      <dd
        className={cn(
          'tabular-nums',
          strong && 'font-bold text-zinc-900',
          muted && 'text-zinc-600',
          highlight === 'good' && 'font-bold text-emerald-700 print:text-black',
          highlight === 'bad' && 'font-bold text-rose-700 print:text-black',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
