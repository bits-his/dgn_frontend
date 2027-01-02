type Num = number | null | undefined

function n(v: Num) {
  return Number(v || 0)
}

function r2(v: number) {
  return +v.toFixed(2)
}

function pct(part: number, whole: number) {
  return whole > 0 ? r2((part / whole) * 100) : 0
}

function shortName(name: string) {
  return name.length > 16 ? `${name.slice(0, 14)}…` : name
}

export type FactorySlice<T> = {
  id: number
  name: string
  factoryType: string
  data: T | null
}

export type AnalyticsDashboard = {
  production?: {
    unitsProduced: number
    unitsGood: number
    unitsReject: number
    rejectPercent: number
    avgOeePercent: number | null
    processYieldPercent: number
  }
  sales?: { revenue: number; factoryRevenue?: number; shopRevenue?: number; costOfGoodsSold?: number; grossMargin?: number; grossMarginPercent?: number; saleCount: number }
  spend?: { approvedExpenses: number; factoryPoolExpenses?: number; wageBill?: number }
  money?: { receivables: number; cashIn: number; cashOut: number; netCash: number }
  inventory?: { rawKg: number; fgUnits: number; fgValue?: number; lowStockCount: number; availableMaterialKg?: number }
  materialFlow?: {
    boughtRawKg?: number
    boughtCost?: number
    wasteKg?: number
    availableMaterialKg?: number
    crushedKg?: number
    washedKg?: number
    driedKg?: number
  }
  machines?: Array<{
    machineId: number
    machineName: string
    produced: number
    good: number
    rejectPercent: number
    downtimeMinutes: number
    oeePercent: number | null
  }>
  operators?: Array<{
    operatorName: string
    good: number
    rejectPercent: number
    qualityPercent: number
    score: number
    operatorId: number | null
  }>
  series?: Array<{ businessDate?: string; shortLabel: string; revenue: number; unitsProduced: number }>
  productionByProduct?: Array<{ productName: string; qtyGood: number; qtyProduced: number; stockValue?: number }>
  finishedGoodsStock?: Array<{ productName: string; qtyOnHand: number; stockValue: number }>
  customerBalances?: {
    totalReceivable: number
    totalPayable: number
    rows: Array<{ customerId: number; customerName: string; net: number }>
  }
  alerts?: { total: number; unacknowledged: number; bySeverity: Record<string, number> }
}

export type AnalyticsPipeline = {
  summary: Record<string, number>
  byStage: Array<{
    stage: string
    label: string
    runs: number
    inputKg: number
    usableKg: number
    wasteKg: number
    secondGradeKg: number
    yieldPct: number
    labourCost: number
    energyCost: number
    chemicalCost?: number
    detergentCost?: number
    otherCost?: number
    totalCost: number
    costPerKg: number
  }>
  trend: Array<{ businessDate: string; stage: string; inputKg: number; usableKg: number; yieldPct: number }>
  costBreakdown?: Array<{
    stage: string
    label: string
    labourCost: number
    energyCost: number
    chemicalCost: number
    detergentCost: number
    otherCost: number
    totalCost: number
  }>
  colorBreakdown: Array<{ color: string; kg: number; pct: number }>
  scrapBuying: {
    totalKg: number
    totalCost: number
    costPerKg: number
    runs: number
    bySupplier: Array<{ name: string; kg: number; cost: number; runs: number }>
  }
}

export type AnalyticsProcurement = {
  summary: { totalKg: number; totalCost: number; avgCostPerKg: number; totalRuns: number; supplierCount: number }
  suppliers: Array<{
    supplierId: number
    name: string
    kg: number
    cost: number
    costPerKg: number
    runs: number
    wasteKg: number
    wastePct: number
    sharePercent: number
  }>
  byCategory: Array<{ category: string; kg: number; cost: number; costPerKg: number }>
  overallTrend: Array<{ month: string; kg: number; cost: number; costPerKg: number }>
}

export type AnalyticsShifts = {
  shifts: Array<{
    shiftId: number
    shiftName: string
    dates: number
    presentWorkers: number
    unitsGood: number
    unitsReject: number
    unitsProduced: number
    rejectPercent: number
    downtimeMinutes: number
    availabilityPercent: number | null
    labourCost: number
  }>
}

export type AnalyticsAttendance = {
  summary: { totalRecords: number; uniqueWorkers: number; activeEmployees: number; avgDailyPresent: number }
  daily: Array<{ businessDate: string; present: number }>
  byShift: Array<{ shiftId: number; shiftName: string; present: number; days: number; avgPerDay: number }>
}

export type AnalyticsExpenses = {
  summary: { totalAmount: number; expenseCount: number }
  byCategory: Array<{ category: string; costClass: string; amount: number; sharePercent: number }>
  byMonth: Array<{ month: string; amount: number }>
  byClass: Array<{ costClass: string; amount: number; sharePercent: number }>
}

export function factoryComparisonRows(
  dashboards: Array<FactorySlice<AnalyticsDashboard>>,
  pipelines: Array<FactorySlice<AnalyticsPipeline>>,
) {
  return dashboards.map((row) => {
    const d = row.data
    const p = pipelines.find((item) => item.id === row.id)?.data
    const revenue = n(d?.sales?.factoryRevenue ?? d?.sales?.revenue) + n(d?.sales?.shopRevenue)
    const cogs = n(d?.sales?.costOfGoodsSold)
    const expenses = n(d?.spend?.factoryPoolExpenses ?? d?.spend?.approvedExpenses)
    const wages = n(d?.spend?.wageBill)
    return {
      id: row.id,
      name: shortName(row.name),
      fullName: row.name,
      factoryType: row.factoryType,
      revenue,
      cogs,
      expenses: expenses + wages,
      grossProfit: revenue - cogs,
      profit: revenue - cogs - expenses - wages,
      scrapKg: n(d?.materialFlow?.boughtRawKg ?? p?.summary.scrapBoughtKg),
      produced: n(d?.production?.unitsProduced),
      good: n(d?.production?.unitsGood),
      rejectPercent: n(d?.production?.rejectPercent),
      crushingYield: n(p?.summary.crushingYieldPct),
      washingYield: n(p?.summary.washingYieldPct),
      recovery: n(p?.summary.overallRecoveryPct),
      receivables: n(d?.money?.receivables),
    }
  })
}

export function mergeDashboards(
  rows: Array<AnalyticsDashboard | null | undefined>,
  factoryNames: string[] = [],
): AnalyticsDashboard | undefined {
  const list = rows
    .map((data, idx) => (data ? { data, name: factoryNames[idx] || '' } : null))
    .filter(Boolean) as Array<{ data: AnalyticsDashboard; name: string }>
  if (!list.length) return undefined
  if (list.length === 1) return list[0].data

  const unitsProduced = list.reduce((s, row) => s + n(row.data.production?.unitsProduced), 0)
  const unitsGood = list.reduce((s, row) => s + n(row.data.production?.unitsGood), 0)
  const unitsReject = list.reduce((s, row) => s + n(row.data.production?.unitsReject), 0)
  const oeeWeight = list.reduce((s, row) => s + (row.data.production?.avgOeePercent != null ? n(row.data.production?.unitsProduced) : 0), 0)
  const oeeWeighted = list.reduce((s, row) => s + (row.data.production?.avgOeePercent != null ? n(row.data.production?.avgOeePercent) * n(row.data.production?.unitsProduced) : 0), 0)
  const yieldVals = list.map((row) => row.data.production?.processYieldPercent).filter((v) => v != null) as number[]
  const yieldWeight = list.reduce((s, row) => s + (row.data.production?.processYieldPercent != null ? Math.max(n(row.data.materialFlow?.boughtRawKg), n(row.data.production?.unitsProduced), 1) : 0), 0)
  const yieldWeighted = list.reduce((s, row) => s + (row.data.production?.processYieldPercent != null
    ? n(row.data.production?.processYieldPercent) * Math.max(n(row.data.materialFlow?.boughtRawKg), n(row.data.production?.unitsProduced), 1)
    : 0), 0)

  const seriesMap = new Map<string, { businessDate?: string; shortLabel: string; revenue: number; unitsProduced: number }>()
  for (const row of list) {
    const d = row.data
    for (const point of d.series || []) {
      const key = point.businessDate || point.shortLabel
      const cur = seriesMap.get(key) || { businessDate: point.businessDate, shortLabel: point.shortLabel, revenue: 0, unitsProduced: 0 }
      cur.revenue += n(point.revenue)
      cur.unitsProduced += n(point.unitsProduced)
      seriesMap.set(key, cur)
    }
  }

  const productMap = new Map<string, { productName: string; qtyGood: number; qtyProduced: number; stockValue: number }>()
  for (const item of list) {
    for (const row of item.data.productionByProduct || []) {
      const cur = productMap.get(row.productName) || { productName: row.productName, qtyGood: 0, qtyProduced: 0, stockValue: 0 }
      cur.qtyGood += n(row.qtyGood)
      cur.qtyProduced += n(row.qtyProduced)
      cur.stockValue += n(row.stockValue)
      productMap.set(row.productName, cur)
    }
  }

  const fgMap = new Map<string, { productName: string; qtyOnHand: number; stockValue: number }>()
  for (const item of list) {
    for (const row of item.data.finishedGoodsStock || []) {
      const cur = fgMap.get(row.productName) || { productName: row.productName, qtyOnHand: 0, stockValue: 0 }
      cur.qtyOnHand += n(row.qtyOnHand)
      cur.stockValue += n(row.stockValue)
      fgMap.set(row.productName, cur)
    }
  }

  const machines = list.flatMap((item, idx) =>
    (item.data.machines || []).map((m) => ({
      ...m,
      machineId: m.machineId + idx * 100000,
      machineName: item.name ? `${m.machineName} · ${item.name}` : m.machineName,
    })),
  )

  return {
    production: {
      unitsProduced,
      unitsGood,
      unitsReject,
      rejectPercent: pct(unitsReject, unitsProduced),
      avgOeePercent: oeeWeight > 0 ? r2(oeeWeighted / oeeWeight) : null,
      processYieldPercent: yieldWeight > 0 ? r2(yieldWeighted / yieldWeight) : (yieldVals.length ? r2(yieldVals.reduce((s, v) => s + v, 0) / yieldVals.length) : 0),
    },
    sales: (() => {
      const factoryRevenue = list.reduce((s, row) => s + n(row.data.sales?.factoryRevenue ?? row.data.sales?.revenue), 0)
      const cogs = list.reduce((s, row) => s + n(row.data.sales?.costOfGoodsSold), 0)
      const grossMargin = factoryRevenue - cogs
      return {
        revenue: list.reduce((s, row) => s + n(row.data.sales?.revenue), 0),
        factoryRevenue,
        shopRevenue: list.reduce((s, row) => s + n(row.data.sales?.shopRevenue), 0),
        costOfGoodsSold: cogs,
        grossMargin: r2(grossMargin),
        grossMarginPercent: pct(grossMargin, factoryRevenue),
        saleCount: list.reduce((s, row) => s + n(row.data.sales?.saleCount), 0),
      }
    })(),
    spend: {
      approvedExpenses: list.reduce((s, row) => s + n(row.data.spend?.approvedExpenses), 0),
      factoryPoolExpenses: list.reduce((s, row) => s + n(row.data.spend?.factoryPoolExpenses ?? row.data.spend?.approvedExpenses), 0),
      wageBill: list.reduce((s, row) => s + n(row.data.spend?.wageBill), 0),
    },
    money: {
      receivables: list.reduce((s, row) => s + n(row.data.money?.receivables), 0),
      cashIn: list.reduce((s, row) => s + n(row.data.money?.cashIn), 0),
      cashOut: list.reduce((s, row) => s + n(row.data.money?.cashOut), 0),
      netCash: list.reduce((s, row) => s + n(row.data.money?.netCash), 0),
    },
    inventory: {
      rawKg: list.reduce((s, row) => s + n(row.data.inventory?.rawKg), 0),
      fgUnits: list.reduce((s, row) => s + n(row.data.inventory?.fgUnits), 0),
      fgValue: list.reduce((s, row) => s + n(row.data.inventory?.fgValue), 0),
      lowStockCount: list.reduce((s, row) => s + n(row.data.inventory?.lowStockCount), 0),
      availableMaterialKg: list.reduce((s, row) => s + n(row.data.inventory?.availableMaterialKg), 0),
    },
    materialFlow: {
      boughtRawKg: list.reduce((s, row) => s + n(row.data.materialFlow?.boughtRawKg), 0),
      boughtCost: list.reduce((s, row) => s + n(row.data.materialFlow?.boughtCost), 0),
      wasteKg: list.reduce((s, row) => s + n(row.data.materialFlow?.wasteKg), 0),
      availableMaterialKg: list.reduce((s, row) => s + n(row.data.materialFlow?.availableMaterialKg), 0),
      crushedKg: list.reduce((s, row) => s + n(row.data.materialFlow?.crushedKg), 0),
      washedKg: list.reduce((s, row) => s + n(row.data.materialFlow?.washedKg), 0),
      driedKg: list.reduce((s, row) => s + n(row.data.materialFlow?.driedKg), 0),
    },
    machines,
    operators: list.flatMap((item) =>
      (item.data.operators || []).map((op) => ({
        ...op,
        operatorName: item.name ? `${op.operatorName} · ${item.name}` : op.operatorName,
      })),
    ).sort((a, b) => n(b.good) - n(a.good)),
    series: Array.from(seriesMap.values()).sort((a, b) => String(a.businessDate || a.shortLabel).localeCompare(String(b.businessDate || b.shortLabel))),
    productionByProduct: Array.from(productMap.values()),
    finishedGoodsStock: Array.from(fgMap.values()),
    customerBalances: {
      totalReceivable: list.reduce((s, row) => s + n(row.data.customerBalances?.totalReceivable), 0),
      totalPayable: list.reduce((s, row) => s + n(row.data.customerBalances?.totalPayable), 0),
      rows: list.flatMap((item) => item.data.customerBalances?.rows || []).sort((a, b) => Math.abs(n(b.net)) - Math.abs(n(a.net))),
    },
    alerts: {
      total: list.reduce((s, row) => s + n(row.data.alerts?.total), 0),
      unacknowledged: list.reduce((s, row) => s + n(row.data.alerts?.unacknowledged), 0),
      bySeverity: {},
    },
  }
}

export function mergePipelines(rows: Array<AnalyticsPipeline | null | undefined>): AnalyticsPipeline | undefined {
  const list = rows.filter(Boolean) as AnalyticsPipeline[]
  if (!list.length) return undefined
  if (list.length === 1) return list[0]

  const stageMap = new Map<string, AnalyticsPipeline['byStage'][number]>()
  for (const p of list) {
    for (const stage of p.byStage || []) {
      const cur = stageMap.get(stage.stage) || {
        ...stage,
        runs: 0, inputKg: 0, usableKg: 0, wasteKg: 0, secondGradeKg: 0,
        labourCost: 0, energyCost: 0, chemicalCost: 0, detergentCost: 0, otherCost: 0, totalCost: 0, costPerKg: 0, yieldPct: 0,
      }
      cur.runs += n(stage.runs)
      cur.inputKg += n(stage.inputKg)
      cur.usableKg += n(stage.usableKg)
      cur.wasteKg += n(stage.wasteKg)
      cur.secondGradeKg += n(stage.secondGradeKg)
      cur.labourCost += n(stage.labourCost)
      cur.energyCost += n(stage.energyCost)
      cur.chemicalCost = n(cur.chemicalCost) + n(stage.chemicalCost)
      cur.detergentCost = n(cur.detergentCost) + n(stage.detergentCost)
      cur.otherCost = n(cur.otherCost) + n(stage.otherCost)
      cur.totalCost += n(stage.totalCost)
      stageMap.set(stage.stage, cur)
    }
  }
  const byStage = Array.from(stageMap.values()).map((s) => ({
    ...s,
    yieldPct: pct(s.usableKg, s.inputKg),
    costPerKg: s.usableKg > 0 ? r2(s.totalCost / s.usableKg) : 0,
  }))

  const trendMap = new Map<string, AnalyticsPipeline['trend'][number]>()
  for (const p of list) {
    for (const row of p.trend || []) {
      const key = `${row.businessDate}:${row.stage}`
      const cur = trendMap.get(key) || { businessDate: row.businessDate, stage: row.stage, inputKg: 0, usableKg: 0, yieldPct: 0 }
      cur.inputKg += n(row.inputKg)
      cur.usableKg += n(row.usableKg)
      trendMap.set(key, cur)
    }
  }
  const trend = Array.from(trendMap.values()).map((row) => ({ ...row, yieldPct: pct(row.usableKg, row.inputKg) }))

  const colorMap = new Map<string, { color: string; kg: number; pct: number }>()
  for (const p of list) {
    for (const row of p.colorBreakdown || []) {
      const cur = colorMap.get(row.color) || { color: row.color, kg: 0, pct: 0 }
      cur.kg += n(row.kg)
      colorMap.set(row.color, cur)
    }
  }
  const colorTotal = Array.from(colorMap.values()).reduce((s, c) => s + c.kg, 0)
  const colorBreakdown = Array.from(colorMap.values())
    .map((c) => ({ ...c, pct: pct(c.kg, colorTotal) }))
    .sort((a, b) => b.kg - a.kg)

  const supplierMap = new Map<string, { name: string; kg: number; cost: number; runs: number }>()
  for (const p of list) {
    for (const row of p.scrapBuying?.bySupplier || []) {
      const cur = supplierMap.get(row.name) || { name: row.name, kg: 0, cost: 0, runs: 0 }
      cur.kg += n(row.kg)
      cur.cost += n(row.cost)
      cur.runs += n(row.runs)
      supplierMap.set(row.name, cur)
    }
  }
  const scrapKg = list.reduce((s, p) => s + n(p.scrapBuying?.totalKg ?? p.summary.scrapBoughtKg), 0)
  const scrapCost = list.reduce((s, p) => s + n(p.scrapBuying?.totalCost ?? p.summary.scrapBoughtCost), 0)
  const crush = byStage.find((s) => s.stage === 'CRUSHING')
  const wash = byStage.find((s) => s.stage === 'WASHING')
  const recovered = n(wash?.usableKg || crush?.usableKg)

  return {
    summary: {
      scrapBoughtKg: scrapKg,
      scrapBoughtCost: scrapCost,
      scrapCostPerKg: scrapKg > 0 ? r2(scrapCost / scrapKg) : 0,
      scrapRuns: list.reduce((s, p) => s + n(p.scrapBuying?.runs ?? p.summary.scrapRuns), 0),
      crushingUsableKg: n(crush?.usableKg),
      crushingYieldPct: n(crush?.yieldPct),
      crushingRuns: n(crush?.runs),
      washingUsableKg: n(wash?.usableKg),
      washingYieldPct: n(wash?.yieldPct),
      washingRuns: n(wash?.runs),
      secondGradeKg: byStage.reduce((s, r) => s + n(r.secondGradeKg), 0),
      overallRecoveryPct: scrapKg > 0 ? pct(recovered, scrapKg) : 0,
    },
    byStage,
    trend,
    costBreakdown: byStage.map((s) => ({
      stage: s.stage,
      label: s.label,
      labourCost: s.labourCost,
      energyCost: s.energyCost,
      chemicalCost: n(s.chemicalCost),
      detergentCost: n(s.detergentCost),
      otherCost: n(s.otherCost),
      totalCost: s.totalCost,
    })),
    colorBreakdown,
    scrapBuying: {
      totalKg: scrapKg,
      totalCost: scrapCost,
      costPerKg: scrapKg > 0 ? r2(scrapCost / scrapKg) : 0,
      runs: list.reduce((s, p) => s + n(p.scrapBuying?.runs), 0),
      bySupplier: Array.from(supplierMap.values()).sort((a, b) => b.kg - a.kg),
    },
  }
}

export function mergeProcurement(rows: Array<AnalyticsProcurement | null | undefined>): AnalyticsProcurement | undefined {
  const list = rows.filter(Boolean) as AnalyticsProcurement[]
  if (!list.length) return undefined
  if (list.length === 1) return list[0]
  const supplierMap = new Map<string, AnalyticsProcurement['suppliers'][number]>()
  for (const p of list) {
    for (const row of p.suppliers || []) {
      const cur = supplierMap.get(row.name) || { ...row, kg: 0, cost: 0, runs: 0, wasteKg: 0, wastePct: 0, costPerKg: 0, sharePercent: 0 }
      cur.kg += n(row.kg)
      cur.cost += n(row.cost)
      cur.runs += n(row.runs)
      cur.wasteKg += n(row.wasteKg)
      supplierMap.set(row.name, cur)
    }
  }
  const totalKg = list.reduce((s, p) => s + n(p.summary.totalKg), 0)
  const totalCost = list.reduce((s, p) => s + n(p.summary.totalCost), 0)
  const suppliers = Array.from(supplierMap.values())
    .map((s) => ({
      ...s,
      costPerKg: s.kg > 0 ? r2(s.cost / s.kg) : 0,
      wastePct: s.kg > 0 ? pct(s.wasteKg, s.kg) : 0,
      sharePercent: pct(s.kg, totalKg),
    }))
    .sort((a, b) => b.kg - a.kg)
  const catMap = new Map<string, { category: string; kg: number; cost: number; costPerKg: number }>()
  for (const p of list) {
    for (const row of p.byCategory || []) {
      const cur = catMap.get(row.category) || { category: row.category, kg: 0, cost: 0, costPerKg: 0 }
      cur.kg += n(row.kg)
      cur.cost += n(row.cost)
      catMap.set(row.category, cur)
    }
  }
  const trendMap = new Map<string, { month: string; kg: number; cost: number; costPerKg: number }>()
  for (const p of list) {
    for (const row of p.overallTrend || []) {
      const cur = trendMap.get(row.month) || { month: row.month, kg: 0, cost: 0, costPerKg: 0 }
      cur.kg += n(row.kg)
      cur.cost += n(row.cost)
      trendMap.set(row.month, cur)
    }
  }
  return {
    summary: {
      totalKg,
      totalCost,
      avgCostPerKg: totalKg > 0 ? r2(totalCost / totalKg) : 0,
      totalRuns: list.reduce((s, p) => s + n(p.summary.totalRuns), 0),
      supplierCount: suppliers.length,
    },
    suppliers,
    byCategory: Array.from(catMap.values()).map((c) => ({ ...c, costPerKg: c.kg > 0 ? r2(c.cost / c.kg) : 0 })),
    overallTrend: Array.from(trendMap.values())
      .map((t) => ({ ...t, costPerKg: t.kg > 0 ? r2(t.cost / t.kg) : 0 }))
      .sort((a, b) => a.month.localeCompare(b.month)),
  }
}

export function mergeShifts(rows: Array<AnalyticsShifts | null | undefined>): AnalyticsShifts | undefined {
  const list = rows.filter(Boolean) as AnalyticsShifts[]
  if (!list.length) return undefined
  if (list.length === 1) return list[0]
  const map = new Map<string, AnalyticsShifts['shifts'][number]>()
  for (const row of list) {
    for (const shift of row.shifts || []) {
      const cur = map.get(shift.shiftName) || { ...shift, dates: 0, presentWorkers: 0, unitsGood: 0, unitsReject: 0, unitsProduced: 0, downtimeMinutes: 0, labourCost: 0 }
      cur.dates += n(shift.dates)
      cur.presentWorkers += n(shift.presentWorkers)
      cur.unitsGood += n(shift.unitsGood)
      cur.unitsReject += n(shift.unitsReject)
      cur.unitsProduced += n(shift.unitsProduced)
      cur.downtimeMinutes += n(shift.downtimeMinutes)
      cur.labourCost += n(shift.labourCost)
      map.set(shift.shiftName, cur)
    }
  }
  return {
    shifts: Array.from(map.values()).map((s) => ({
      ...s,
      rejectPercent: pct(s.unitsReject, s.unitsProduced),
    })),
  }
}

export function mergeAttendance(rows: Array<AnalyticsAttendance | null | undefined>): AnalyticsAttendance | undefined {
  const list = rows.filter(Boolean) as AnalyticsAttendance[]
  if (!list.length) return undefined
  if (list.length === 1) return list[0]
  const dailyMap = new Map<string, { businessDate: string; present: number }>()
  for (const row of list) {
    for (const day of row.daily || []) {
      const cur = dailyMap.get(day.businessDate) || { businessDate: day.businessDate, present: 0 }
      cur.present += n(day.present)
      dailyMap.set(day.businessDate, cur)
    }
  }
  const daily = Array.from(dailyMap.values()).sort((a, b) => a.businessDate.localeCompare(b.businessDate))
  const shiftMap = new Map<string, AnalyticsAttendance['byShift'][number]>()
  for (const row of list) {
    for (const shift of row.byShift || []) {
      const cur = shiftMap.get(shift.shiftName) || { ...shift, present: 0, days: 0, avgPerDay: 0 }
      cur.present += n(shift.present)
      cur.days = Math.max(cur.days, n(shift.days))
      shiftMap.set(shift.shiftName, cur)
    }
  }
  return {
    summary: {
      totalRecords: list.reduce((s, r) => s + n(r.summary.totalRecords), 0),
      uniqueWorkers: list.reduce((s, r) => s + n(r.summary.uniqueWorkers), 0),
      activeEmployees: list.reduce((s, r) => s + n(r.summary.activeEmployees), 0),
      avgDailyPresent: daily.length ? r2(daily.reduce((s, d) => s + d.present, 0) / daily.length) : 0,
    },
    daily,
    byShift: Array.from(shiftMap.values()).map((s) => ({
      ...s,
      avgPerDay: s.days > 0 ? r2(s.present / s.days) : 0,
    })),
  }
}

export function mergeExpenses(rows: Array<AnalyticsExpenses | null | undefined>): AnalyticsExpenses | undefined {
  const list = rows.filter(Boolean) as AnalyticsExpenses[]
  if (!list.length) return undefined
  if (list.length === 1) return list[0]
  const catMap = new Map<string, AnalyticsExpenses['byCategory'][number]>()
  for (const row of list) {
    for (const cat of row.byCategory || []) {
      const cur = catMap.get(cat.category) || { ...cat, amount: 0, sharePercent: 0 }
      cur.amount += n(cat.amount)
      catMap.set(cat.category, cur)
    }
  }
  const total = list.reduce((s, r) => s + n(r.summary.totalAmount), 0)
  const monthMap = new Map<string, { month: string; amount: number }>()
  for (const row of list) {
    for (const m of row.byMonth || []) {
      const cur = monthMap.get(m.month) || { month: m.month, amount: 0 }
      cur.amount += n(m.amount)
      monthMap.set(m.month, cur)
    }
  }
  return {
    summary: {
      totalAmount: total,
      expenseCount: list.reduce((s, r) => s + n(r.summary.expenseCount), 0),
    },
    byCategory: Array.from(catMap.values()).map((c) => ({ ...c, sharePercent: pct(c.amount, total) })),
    byMonth: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    byClass: [],
  }
}
