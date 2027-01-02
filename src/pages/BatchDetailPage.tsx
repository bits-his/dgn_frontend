import { useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Card } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { SORT_COLORS } from '@/lib/sortColors'
import { boughtAsLabel, materialKindLabel } from '@/lib/materialLabels'
import { formatBusinessDate, formatDateTime } from '@/lib/dates'
import { ArrowRight, ChevronDown, ChevronUp, Pencil, Printer, Wrench } from 'lucide-react'
import { PhotoGallery } from '@/components/MaintenanceLogExtras'
import { parsePhotoUrls } from '@/lib/maintenanceForm'
import type { PhotoMeta } from '@/lib/photoLocation'
import { useAuthStore } from '@/stores/auth-store'

function money(n: number | null | undefined) {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return `₦${Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function kg(n: number | null | undefined) {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return `${Number(n).toLocaleString()} kg`
}

const TX_REASON_LABEL: Record<string, string> = {
  RECEIVE: 'Buying',
  RECEIVING: 'Buying',
  RECEIPT: 'Buying',
  TRANSFER: 'Transfer',
  TRANSFER_IN: 'Transfer in',
  TRANSFER_OUT: 'Transfer out',
  CONSUMPTION: 'Used in stage',
  CONSUME: 'Used in stage',
  PROCESS_CONSUME: 'Used in stage',
  PROCESS_OUTPUT: 'Stage output',
  OUTPUT: 'Stage output',
  PRODUCTION_ISSUE: 'Sent to machine',
  PRODUCTION_OUTPUT: 'Finished goods',
  SALE: 'Sold',
  RETURN: 'Returned',
  WRITEOFF: 'Written off',
  WRITE_OFF: 'Written off',
  ADJUSTMENT: 'Adjustment',
  RECYCLE: 'Recycling',
  REWORK: 'Re-crushing',
  SCRAP: 'Waste',
}

function txReasonLabel(reason?: string | null, notes?: string | null) {
  const noteStr = String(notes || '').toLowerCase()
  if (noteStr.includes('merged from')) return 'Merged'
  if (noteStr.includes('crushing')) return 'Crushing'
  if (noteStr.includes('washing')) return 'Washing'
  if (noteStr.includes('sieving')) return 'Sieving'
  if (noteStr.includes('recrushing') || noteStr.includes('re-crush')) return 'Re-crushing'
  if (noteStr.includes('recycling')) return 'Recycling'
  if (noteStr.includes('sent for recycling')) return 'Sent to recycling'
  if (noteStr.includes('recycle store sale') || noteStr.includes('sold ')) return 'Sold'
  if (!reason) return 'Move'
  const key = String(reason).trim().toUpperCase().replace(/[\s-]+/g, '_')
  if (TX_REASON_LABEL[key]) return TX_REASON_LABEL[key]
  return String(reason)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())
}

function txSimpleNote(notes?: string | null) {
  if (!notes) return null
  return String(notes)
    .replace(/^(CRUSHING|WASHING|SIEVING|RECRUSHING|RECYCLING)\s+consume\s+/i, 'Used from ')
    .replace(/^(CRUSHING|WASHING|SIEVING|RECRUSHING|RECYCLING)\s+output\s+/i, 'Created ')
    .trim()
}

function formatMinutes(mins: number | null | undefined) {
  if (mins == null || !Number.isFinite(mins) || mins <= 0) return '0 min'
  const h = Math.floor(mins / 60)
  const m = Math.round(mins % 60)
  if (h > 0 && m > 0) return `${h}h ${m}m (${mins} mins)`
  if (h > 0) return `${h}h (${mins} mins)`
  return `${mins} mins`
}

function parseColorBreakdown(raw?: string | null) {
  if (!raw) return [] as Array<{ color: string; qtyKg: number; batchNumber?: string }>
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function colorLabel(code: string) {
  return SORT_COLORS.find((c) => c.code === code)?.name || code
}

const TYPE_LABEL: Record<string, string> = {
  SCRAP: 'Scrap',
  SORT: 'Sorted',
  CRUSH: 'Crushed',
  WASH: 'Washed',
  DRY: 'Dried',
  DAMAGED: 'Damaged',
  PROD: 'Finished goods',
  RECYCLE: 'Recycle',
  LOT: 'In process',
}

const STAGE_LABEL: Record<string, string> = {
  BUY: 'Scrap buying',
  SORTING: 'Sorting',
  CRUSHING: 'Crushing',
  WASHING: 'Washing',
  DRYING: 'Drying',
  RECRUSHING: 'Re-crushing',
  RECYCLING: 'Recycling',
  PRODUCTION: 'Production',
}

type CostSummary = {
  directTotal: number
  inheritedTotal: number
  accumulatedTotal: number
  directByClass: Record<string, number>
  inheritedByClass: Record<string, number>
  accumulatedByClass: Record<string, number>
  costPerKg: number | null
  trueRecycledCostPerKg: number | null
  remainingCostValue: number | null
  lineageAllocations: Array<{
    fromBatchNumber: string
    fromBatchType: string
    materialName?: string | null
    locationName?: string | null
    locationCode?: string | null
    qtyConsumed: number
    parentQtyIn: number
    allocationRatio: number
    allocatedAmount: number
    unitPrice?: number | null
  }>
  costScope: string
  overheadIncluded: boolean
  stageBreakdown?: Array<{
    key: string
    stage: string
    label: string
    qtyKg: number
    qtyReject?: number
    amount: number
    perKg: number | null
    runningTotal: number
    runningPerKg: number | null
    lines: Array<{ label: string; amount: number }>
    extras: Array<{ label: string; text: string }>
  }>
}

type ProcessRunRow = {
  id: number
  stage: string
  yieldPercent: number
  rejectPercent: number
  qtyInput: number
  qtyUsable: number
  qtyReject: number
  qtyWaste: number
  qtySecondGrade?: number
  secondGradePricePerKg?: number
  secondGradeValue?: number
  colorBreakdown?: string | null
  machineName?: string | null
  operatorName?: string | null
  teamName?: string | null
  labourCost?: number | null
  energyCost?: number | null
  loadingCost?: number | null
  transportCost?: number | null
  otherCost?: number | null
  waterQty?: number | null
  chemicalCost?: number | null
  detergentCost?: number | null
  moistureReading?: number | null
  downtimeMinutes?: number | null
  downtimeReason?: string | null
  notes?: string | null
}

export function BatchDetailPage() {
  const { batchNumber = '' } = useParams()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const crushedSalesOn = Boolean(user?.organization?.allowCrushedMaterialSale)
  const [stockAuditOpen, setStockAuditOpen] = useState(true)

  const detail = useQuery({
    queryKey: ['batch', batchNumber],
    queryFn: async () => {
      const { data } = await api.get(`/batches/${batchNumber}`)
      return data as {
        data: {
          batchNumber: string
          batchType: string
          status: string
          qtyIn: number
          qtyOut: number
          qtyRemaining: number
          qtyReject: number
          qtyWaste: number
          uom: string
          sortColor?: string | null
          notes?: string | null
          crushHoldOpen?: boolean
          crushSession?: { id: number; sessionNumber: string; status: string } | null
          material?: { name: string }
          location?: { name: string }
          product?: {
            id?: number
            name: string
            code?: string
            unitsPerDozen?: number
            uom?: string
          }
          machine?: {
            id?: number
            name: string
            code?: string
          }
          shift?: {
            id?: number
            name: string
          }
          startedAt?: string
          endedAt?: string
          businessDate?: string | null
          colorItems?: Array<{
            id: number
            batchId?: number
            color: string
            qtyCrushed: number
            qtyWashed?: number | null
            qtyWashWaste?: number | null
            qtyDried?: number | null
            qtyDryWaste?: number | null
            qtyRecycled?: number | null
            status?: string
          }>
          createdAt?: string
          createdBy?: { firstname: string; lastname: string }
          scrapReceipt?: {
            id?: number
            netWeight: number
            pricePerKg: number
            purchaseCost: number
            transportCost: number
            loadingCost: number
            unloadingCost: number
            scaleCost?: number
            netBagCost?: number
            sortingPricePerKg?: number
            sortingCost?: number
            supervisorPricePerKg?: number
            supervisorCost?: number
            otherCost?: number
            grossWeight?: number
            wasteWeight?: number
            gradesCompleted?: boolean | number
            gradesPending?: boolean
            wastePending?: boolean
            wasteCompleted?: boolean | number
            priceLines?: Array<{
              id?: number
              label?: string | null
              colorCode?: string | null
              weightKg: number | string
              pricePerKg: number | string
              lineTotal: number | string
            }>
            inboundForm?: string
            editable?: boolean
            lockReason?: string | null
            supplier?: { name: string }
            photoUrls?: string[] | string | null
            photoMeta?: PhotoMeta[] | string | null
          }
          batchMovements?: Array<{
            id: number
            direction: string
            reason: string
            qty: number
            uom: string
            businessDate?: string | null
            createdAt?: string | null
            referenceType?: string | null
            notes?: string | null
            locationName?: string | null
            actorName?: string | null
          }>
          movementSummary?: {
            startedQty: number
            remainingQty: number
            wasteQty: number
            outQty: number
          }
          processRuns?: ProcessRunRow[]
          productionRun?: {
            id: number
            status?: string
            qtyProduced: number
            qtyGood: number
            qtyReject: number
            rejectPercent: number
            qualityPercent: number
            availabilityPercent: number
            performancePercent: number
            oeePercent: number
            outputPerHour: number
            materialPerUnit: number
            materialConsumed: number
            materialVariance?: number
            operatorName?: string
            runtimeMinutes: number
            downtimeMinutes: number
            downtimeReason?: string
            scheduledMinutes?: number
            labourCost?: number
            energyCost?: number
            otherCost?: number
            startedAt?: string
            endedAt?: string
            notes?: string
            machine?: { id?: number; name: string; code?: string; ratedOutputPerHour?: number }
            product?: {
              id?: number
              name: string
              code?: string
              uom?: string
              unitsPerDozen?: number
              standardMaterialPerUnit?: number
            }
            shift?: { id?: number; name: string; startTime?: string; endTime?: string }
            inputBatch?: {
              id?: number
              batchNumber: string
              batchType?: string
              uom?: string
              qtyRemaining?: number
              material?: { name: string }
              location?: { name: string; code?: string }
            }
          }
          qcChecks?: Array<{
            id: number
            checkType: string
            decision: string
            sampleSize: number
            qtyAccepted: number
            qtyRejected: number
            qtyRework: number
            uom: string
            defectCount: number
            defectRatePercent: number
            criticalDefectCount: number
            weightPerPiece: number | null
            weightVariancePercent: number | null
            contaminationPercent: number | null
            moisturePercent: number | null
            inspectorName: string | null
            businessDate: string | null
            notes: string | null
            reworkBatch?: { batchNumber: string } | null
            defects?: Array<{ defectCode: string; severity: string; count: number }>
          }>
          costEntries?: Array<{
            id: number
            description: string
            costClass: string
            amount: number
            businessDate?: string | null
            createdAt?: string
          }>
          inventoryTransactions?: Array<{
            id: number
            direction: string
            reason: string
            notes?: string | null
            referenceType?: string | null
            referenceId?: string | number | null
            qty: number
            uom: string
            businessDate?: string | null
            location?: { name: string; code?: string }
            createdAt?: string
          }>
          inputs?: Array<{
            id: number
            qtyConsumed: number
            fromBatch?: {
              batchNumber: string
              batchType: string
              material?: { name: string }
              location?: { name: string; code?: string }
            }
          }>
          outputs?: Array<{
            id: number
            qtyConsumed: number
            toBatch?: { batchNumber: string; batchType: string }
          }>
          originScrapReceipt?: {
            id?: number
            netWeight: number
            pricePerKg: number
            purchaseCost: number
            transportCost: number
            loadingCost: number
            unloadingCost: number
            scaleCost?: number
            netBagCost?: number
            sortingPricePerKg?: number
            sortingCost?: number
            supervisorPricePerKg?: number
            supervisorCost?: number
            otherCost?: number
            grossWeight?: number
            wasteWeight?: number
            gradesCompleted?: boolean | number
            gradesPending?: boolean
            wastePending?: boolean
            wasteCompleted?: boolean | number
            priceLines?: Array<{
              id?: number
              label?: string | null
              colorCode?: string | null
              weightKg: number | string
              pricePerKg: number | string
              lineTotal: number | string
            }>
            inboundForm?: string
            editable?: boolean
            lockReason?: string | null
            supplier?: { name: string }
            photoUrls?: string[] | string | null
            photoMeta?: PhotoMeta[] | string | null
          }
          siblingBatches?: Array<{
            id: number
            batchNumber: string
            batchType: string
            status: string
            sortColor?: string | null
            qtyIn: number
            qtyRemaining: number
            uom: string
            locationName?: string | null
            materialName?: string | null
          }>
        }
        summary: {
          directCost: number
          totalCost: number
          inheritedCost: number
          costPerKg: number | null
          trueRecycledCostPerKg: number | null
          costPerUnit: number | null
          costPerDozen: number | null
          yieldPercent: number | null
          rejectPercent: number | null
          oeePercent: number | null
          qcDecision: string | null
          qcBlocked: boolean
        }
        costSummary: CostSummary | null
        auditLogs: Array<{ id: number; action: string; createdAt: string }>
      }
    },
    enabled: Boolean(batchNumber),
  })

  if (detail.isLoading) {
    return (
      <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading batch details">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-6 w-48 rounded-lg bg-zinc-200" />
            <div className="h-3.5 w-64 rounded bg-zinc-100" />
          </div>
          <div className="h-8 w-32 rounded-lg bg-zinc-200" />
        </div>
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-zinc-200 bg-white p-3.5">
          <div className="space-y-2">
            <div className="h-3 w-16 rounded bg-zinc-100" />
            <div className="h-4 w-32 rounded bg-zinc-200" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-20 rounded bg-zinc-100" />
            <div className="h-4 w-36 rounded bg-zinc-200" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-20 rounded bg-zinc-100" />
            <div className="h-4 w-32 rounded bg-zinc-200" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-2">
              <div className="h-3 w-20 rounded bg-zinc-100" />
              <div className="h-6 w-24 rounded bg-zinc-200" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
          <div className="h-4 w-40 rounded bg-zinc-200" />
          <div className="grid gap-2 sm:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-zinc-100" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <Card className="!p-4">
        <p className="text-red-600">Batch not found.</p>
        <Link to="/batches" className="mt-2 inline-block text-sm font-medium text-[var(--accent-strong)]">
          Back
        </Link>
      </Card>
    )
  }

  const batch = detail.data.data
  const receipt = batch.scrapReceipt || batch.originScrapReceipt
  const receiptPhotos = parsePhotoUrls(receipt?.photoUrls)
  const siblingBatches = batch.siblingBatches || []
  const processRuns = batch.processRuns || []
  const productionRun = batch.productionRun
  const summary = detail.data.summary
  const costSummary = detail.data.costSummary
  const isDry = batch.batchType === 'DRY' || batch.batchType === 'RECYCLE'
  const costPerKg = isDry ? summary.trueRecycledCostPerKg : summary.costPerKg
  const typeLabel = TYPE_LABEL[batch.batchType] || batch.batchType
  const stageRows = costSummary?.stageBreakdown || []
  const crushingRun = processRuns.find((r) => r.stage === 'CRUSHING')
  const washingRun = processRuns.find((r) => r.stage === 'WASHING')
  const crushedColors = parseColorBreakdown(crushingRun?.colorBreakdown)

  // Merge any SORTING stage into Scrap Buying ('BUY') stage, as sorting is part of scrap buying
  const displayStageRows = (() => {
    const sortingRow = stageRows.find((r) => r.stage === 'SORTING')
    const buyRow = stageRows.find((r) => r.stage === 'BUY')

    let rawRows: typeof stageRows = stageRows
    if (!sortingRow) {
      rawRows = stageRows.map((row) =>
        row.stage === 'BUY' && row.label === 'Buy scrap'
          ? { ...row, label: 'Scrap buying' }
          : row
      )
    } else if (buyRow) {
      rawRows = stageRows
        .filter((r) => r.stage !== 'SORTING')
        .map((row) => {
          if (row.stage === 'BUY') {
            const mergedLines = [...row.lines]
            if (sortingRow.amount > 0) {
              const sortingIdx = mergedLines.findIndex((l) =>
                l.label.toLowerCase().includes('sorting')
              )
              if (sortingIdx >= 0) {
                mergedLines[sortingIdx] = {
                  ...mergedLines[sortingIdx],
                  amount: +(mergedLines[sortingIdx].amount + sortingRow.amount).toFixed(2),
                }
              } else {
                mergedLines.push({ label: 'Sorting', amount: sortingRow.amount })
              }
            }
            const mergedAmount = +(row.amount + (sortingRow.amount || 0)).toFixed(2)
            const mergedReject = +((row.qtyReject || 0) + (sortingRow.qtyReject || 0)).toFixed(2)
            return {
              ...row,
              label: 'Scrap buying',
              amount: mergedAmount,
              qtyReject: mergedReject,
              perKg: row.qtyKg > 0 ? +(mergedAmount / row.qtyKg).toFixed(2) : null,
              lines: mergedLines,
            }
          }
          return row
        })
    } else {
      // If sortingRow exists but no BUY row, transform sortingRow into Scrap buying
      rawRows = stageRows.map((row) => {
        if (row.stage === 'SORTING') {
          return {
            ...row,
            stage: 'BUY',
            label: 'Scrap buying',
          }
        }
        return row
      })
    }

    let running = 0
    let rows = rawRows.map((row) => {
      running += Number(row.amount || 0)
      const qtyKg = Number(row.qtyKg || 0)
      return {
        ...row,
        runningTotal: +running.toFixed(2),
        runningPerKg: qtyKg > 0 ? +(running / qtyKg).toFixed(2) : null,
      }
    })

    // Only inject scrap receipt costs when stage breakdown has no BUY yet
    // (backend already builds BUY from the receipt — re-merging caused duplicate lines)
    const buyIdx = rows.findIndex((r) => r.stage === 'BUY')
    if (receipt && buyIdx < 0) {
      const receiptLines = [
        { label: 'Scrap buy', amount: Number(receipt.purchaseCost || 0) },
        { label: 'Transport', amount: Number(receipt.transportCost || 0) },
        { label: 'Loading', amount: Number(receipt.loadingCost || 0) },
        { label: 'Unloading', amount: Number(receipt.unloadingCost || 0) },
        { label: 'Scale fee', amount: Number(receipt.scaleCost || 0) },
        { label: 'Net bag cost', amount: Number(receipt.netBagCost || 0) },
        { label: 'Sorting', amount: Number(receipt.sortingCost || 0) },
        { label: 'Supervisor', amount: Number(receipt.supervisorCost || 0) },
        { label: 'Other', amount: Number(receipt.otherCost || 0) },
      ].filter((line) => line.amount > 0)
      const receiptTotal = +receiptLines
        .reduce((sum, line) => sum + line.amount, 0)
        .toFixed(2)
      const qtyKg = Number(receipt.netWeight || 0)
      const buyExtras = [
        ...(Number(receipt.pricePerKg) > 0
          ? [{ label: 'Buy price', text: `₦${Number(receipt.pricePerKg).toLocaleString()}/kg` }]
          : []),
        ...(receipt.supplier?.name
          ? [{ label: 'Supplier', text: receipt.supplier.name }]
          : []),
        ...(receipt.inboundForm
          ? [
              {
                label: 'Bought as',
                text: boughtAsLabel(receipt.inboundForm),
              },
            ]
          : []),
        ...(Number(receipt.sortingPricePerKg) > 0
          ? [
              {
                label: 'Sorting price',
                text: `₦${Number(receipt.sortingPricePerKg).toLocaleString()}/kg`,
              },
            ]
          : []),
        ...(Number(receipt.supervisorPricePerKg) > 0
          ? [
              {
                label: 'Supervisor price',
                text: `₦${Number(receipt.supervisorPricePerKg).toLocaleString()}/kg`,
              },
            ]
          : []),
      ]

      if (receiptTotal > 0) {
        rows = [
          {
            key: 'BUY-receipt',
            stage: 'BUY',
            label: 'Scrap buying',
            qtyKg,
            qtyReject: 0,
            amount: receiptTotal,
            perKg: qtyKg > 0 ? +(receiptTotal / qtyKg).toFixed(2) : null,
            runningTotal: receiptTotal,
            runningPerKg: qtyKg > 0 ? +(receiptTotal / qtyKg).toFixed(2) : null,
            lines: receiptLines,
            extras: buyExtras,
          },
          ...rows,
        ]

        let run = 0
        rows = rows.map((row) => {
          run += Number(row.amount || 0)
          const q = Number(row.qtyKg || 0)
          return {
            ...row,
            runningTotal: +run.toFixed(2),
            runningPerKg: q > 0 ? +(run / q).toFixed(2) : null,
          }
        })
      }
    }

    // Collapse duplicate BUY stages (same receipt counted twice in lineage)
    const buyStages = rows.filter((r) => r.stage === 'BUY')
    if (buyStages.length > 1) {
      const lineMap = new Map<string, { label: string; amount: number }>()
      let qtyKg = 0
      let qtyReject = 0
      const extras: Array<{ label: string; text: string }> = []
      buyStages.forEach((stage) => {
        qtyKg = Math.max(qtyKg, Number(stage.qtyKg || 0))
        qtyReject = Math.max(qtyReject, Number(stage.qtyReject || 0))
        ;(stage.lines || []).forEach((line) => {
          const key = String(line.label || '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim()
          if (!key) return
          const amount = Number(line.amount || 0)
          const prev = lineMap.get(key)
          if (!prev) {
            lineMap.set(key, { label: line.label, amount })
          } else if (Math.abs(prev.amount - amount) < 0.02) {
            // identical duplicate — keep once
          } else {
            lineMap.set(key, { label: prev.label, amount: +(prev.amount + amount).toFixed(2) })
          }
        })
        ;(stage.extras || []).forEach((ex) => {
          if (!extras.some((e) => e.label === ex.label)) extras.push(ex)
        })
      })
      const lines = Array.from(lineMap.values()).filter((l) => l.amount > 0)
      const amount = +lines.reduce((s, l) => s + l.amount, 0).toFixed(2)
      const mergedBuy = {
        ...buyStages[0],
        key: buyStages[0].key || 'BUY-merged',
        stage: 'BUY' as const,
        label: 'Scrap buying',
        qtyKg,
        qtyReject,
        amount,
        perKg: qtyKg > 0 ? +(amount / qtyKg).toFixed(2) : null,
        lines,
        extras,
      }
      const collapsed: typeof rows = []
      let buyInserted = false
      rows.forEach((row) => {
        if (row.stage === 'BUY') {
          if (!buyInserted) {
            collapsed.push(mergedBuy)
            buyInserted = true
          }
        } else {
          collapsed.push(row)
        }
      })
      rows = collapsed
      let run = 0
      rows = rows.map((row) => {
        run += Number(row.amount || 0)
        const q = Number(row.qtyKg || 0)
        return {
          ...row,
          runningTotal: +run.toFixed(2),
          runningPerKg: q > 0 ? +(run / q).toFixed(2) : null,
        }
      })
    }

    return rows
  })()

  const displayProcessRuns = processRuns.filter((r) => r.stage !== 'SORTING')

  const isProd = batch.batchType === 'PROD' || Boolean(productionRun)
  const hasRecrushing = displayProcessRuns.some((r) => r.stage === 'RECRUSHING')

  // Process stages (crush / wash / dry / …): summary + expense table only
  if (!isProd) {
    const boughtKg = Number(batch.scrapReceipt?.netWeight || batch.qtyIn || 0)
    const wasteKg = Number(batch.qtyReject || batch.qtyWaste || 0)
    const qtyKg = boughtKg
    const usableKg = Math.max(0, qtyKg - wasteKg)

    const colorCurrentKg = (item: {
      qtyCrushed?: number | null
      qtyWashed?: number | null
      qtyDried?: number | null
      qtyAvailable?: number | null
    }) => {
      if (item.qtyAvailable !== undefined && item.qtyAvailable !== null) {
        return Number(item.qtyAvailable)
      }
      if (item.qtyDried != null) return Number(item.qtyDried)
      if (item.qtyWashed != null) return Number(item.qtyWashed)
      return Number(item.qtyCrushed || 0)
    }

    const materialParts: Array<{ key: string; color: string; code?: string; rawKg: number }> =
      batch.colorItems && batch.colorItems.length > 0
        ? batch.colorItems.map((item) => ({
            key: String(item.id),
            color: item.color,
            code: item.color,
            rawKg: colorCurrentKg(item),
          }))
        : crushedColors.map((c, idx) => ({
            key: `${c.color}-${idx}`,
            color: c.color,
            code: c.color,
            rawKg: Number(c.qtyKg || 0),
          }))

    const materialRawTotal = +materialParts.reduce((s, p) => s + p.rawKg, 0).toFixed(3)
    let materialAllocated = 0
    const materialRows = materialParts.map((part, idx) => {
      let kgVal = part.rawKg
      if (materialRawTotal > 0 && Math.abs(materialRawTotal - usableKg) > 0.001) {
        kgVal =
          idx === materialParts.length - 1
            ? +(usableKg - materialAllocated).toFixed(3)
            : +((part.rawKg / materialRawTotal) * usableKg).toFixed(3)
      }
      materialAllocated += kgVal
      return { ...part, kg: Math.max(0, kgVal) }
    })
    const totalCost = Number(summary.totalCost || 0)
    const unitCost = usableKg > 0 ? +(totalCost / usableKg).toFixed(2) : 0

    const expenseRowsRaw: Array<{
      label: string
      amount: number
      amountPrimary?: string
      amountSecondary?: string
      dedupeKey?: string
      skipTotal?: boolean
    }> = []
    const pricePerKg = Number(receipt?.pricePerKg || 0)
    const sortingPricePerKg = Number(receipt?.sortingPricePerKg || 0)
    const supervisorPricePerKg = Number(receipt?.supervisorPricePerKg || 0)
    const isBuyStage = (stage: string) => stage === 'BUY'
    const isScrapBuyLabel = (label: string) => {
      const l = label.toLowerCase()
      return l.includes('scrap buy') || l.includes('buy scrap') || l.includes('material purchase')
    }
    if (displayStageRows.length > 0) {
      displayStageRows.forEach((row) => {
        const stageName = row.label || STAGE_LABEL[row.stage] || row.stage
        const buyStage = isBuyStage(row.stage)
        ;(row.lines || []).forEach((line) => {
          const amount = Number(line.amount || 0)
          if (!(amount > 0) && !isScrapBuyLabel(String(line.label || ''))) return
          const lineLabel = String(line.label || '').trim()
          const alreadyPrefixed = lineLabel.toLowerCase().startsWith(String(stageName).toLowerCase())
          const label = buyStage
            ? lineLabel
            : alreadyPrefixed
              ? lineLabel
              : `${stageName} ${lineLabel.toLowerCase()}`
          const rowItem: (typeof expenseRowsRaw)[number] = {
            label,
            amount: +amount.toFixed(2),
          }
          if (buyStage && isScrapBuyLabel(lineLabel) && pricePerKg > 0) {
            rowItem.amountPrimary = `${money(pricePerKg)}/kg`
            rowItem.amountSecondary = amount > 0 ? money(amount) : undefined
          } else if (buyStage && lineLabel.toLowerCase().includes('sorting') && sortingPricePerKg > 0) {
            rowItem.amountPrimary = `${money(sortingPricePerKg)}/kg`
            rowItem.amountSecondary = amount > 0 ? money(amount) : undefined
          } else if (buyStage && lineLabel.toLowerCase().includes('supervisor') && supervisorPricePerKg > 0) {
            rowItem.amountPrimary = `${money(supervisorPricePerKg)}/kg`
            rowItem.amountSecondary = amount > 0 ? money(amount) : undefined
          }
          expenseRowsRaw.push({
            ...rowItem,
            dedupeKey: `${row.key}|${lineLabel}|${amount.toFixed(2)}`,
          })
        })
      })
    } else {
      displayProcessRuns.forEach((run) => {
        const stageName = STAGE_LABEL[run.stage] || run.stage
        const add = (label: string, amount: number | null | undefined) => {
          const n = Number(amount || 0)
          if (!(n > 0)) return
          expenseRowsRaw.push({
            label: `${stageName} ${label.toLowerCase()}`,
            amount: +n.toFixed(2),
          })
        }
        add('Labour', run.labourCost)
        add('Energy', run.energyCost)
        add('Loading', run.loadingCost)
        add('Transport', run.transportCost)
        add('Other', run.otherCost)
        add('Water', run.waterQty)
        add('Chemical', run.chemicalCost)
        add('Detergent', run.detergentCost)
      })
    }
    // Drop exact duplicate expense lines (same label + same amount)
    const expenseRows: Array<{
      label: string
      amount: number
      amountPrimary?: string
      amountSecondary?: string
      skipTotal?: boolean
    }> = []
    const seenExpense = new Set<string>()
    expenseRowsRaw.forEach((row) => {
      const key = row.dedupeKey || `${row.label.toLowerCase()}|${row.amount.toFixed(2)}`
      if (seenExpense.has(key)) return
      seenExpense.add(key)
      expenseRows.push(row)
    })
    const expensesTotal = +expenseRows
      .filter((row) => !row.skipTotal)
      .reduce((sum, row) => sum + row.amount, 0)
      .toFixed(2)
    const isPurchaseLine = (label: string) => {
      const l = label.toLowerCase()
      return l.includes('scrap buy') || l.includes('buy scrap') || l.includes('material purchase')
    }
    const otherExpenses = +expenseRows
      .filter((row) => !isPurchaseLine(row.label))
      .reduce((sum, row) => sum + row.amount, 0)
      .toFixed(2)
    // Prefer summed expense lines; fall back to batch total cost
    const displayTotal = expensesTotal > 0 ? expensesTotal : totalCost

    const gradesPending =
      user?.organization?.scrapBuyMode === 'MULTI_PRICE_EXCLUDE_WASTE' &&
      Boolean(receipt?.id) &&
      String(receipt?.inboundForm || 'RAW').toUpperCase() === 'RAW' &&
      (receipt?.gradesPending === true ||
        receipt?.gradesCompleted === false ||
        receipt?.gradesCompleted === 0)
    const wastePending =
      user?.organization?.scrapBuyMode === 'MULTI_PRICE_EXCLUDE_WASTE' &&
      Boolean(receipt?.id) &&
      String(receipt?.inboundForm || 'RAW').toUpperCase() === 'RAW' &&
      (receipt?.wastePending === true ||
        receipt?.wasteCompleted === false ||
        receipt?.wasteCompleted === 0)

    const gradesAction =
      (gradesPending || wastePending) && receipt?.id ? (
        <Button
          size="sm"
          className="h-8 shrink-0 px-2.5 text-xs font-semibold cursor-pointer sm:px-3"
          asChild
        >
          <Link to={`/receiving/${receipt.id}/grades`}>
            <span>Update</span>
          </Link>
        </Button>
      ) : null

    const printAction = receipt?.id ? (
      <Button
        variant="outline"
        size="sm"
        className="h-8 shrink-0 px-2.5 text-xs font-semibold cursor-pointer sm:px-3"
        asChild
      >
        <Link to={`/receiving/${receipt.id}/report`}>
          <Printer className="h-3.5 w-3.5 shrink-0" />
          <span className="sm:hidden">Summary</span>
          <span className="hidden sm:inline">Purchase summary</span>
        </Link>
      </Button>
    ) : null

    const editAction =
      receipt?.id && receipt.editable !== false ? (
        <Button
          size="sm"
          className="h-8 shrink-0 px-2.5 text-xs font-semibold cursor-pointer sm:px-3"
          asChild
        >
          <Link to={`/receiving/${receipt.id}/edit`}>
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Edit</span>
            <span className="hidden sm:inline">Edit costs</span>
          </Link>
        </Button>
      ) : null

    const remaining = Number(batch.qtyRemaining || 0) > 0
    const washLeft = (batch.colorItems || []).reduce(
      (sum, item) =>
        sum +
        Math.max(
          0,
          Number(item.qtyCrushed || 0) - Number(item.qtyWashed || 0) - Number(item.qtyWashWaste || 0),
        ),
      0,
    )
    const recycleLeft = (batch.colorItems || []).reduce((sum, item) => {
      if (item.qtyWashed == null) return sum
      return sum + Math.max(0, Number(item.qtyWashed || 0) - Number(item.qtyRecycled || 0))
    }, 0)
    const nextAction =
      batch.batchType === 'CRUSH' && remaining && !hasRecrushing ? (
        <div className="flex flex-wrap gap-2">
          {crushedSalesOn ? (
            <Button size="sm" variant="outline" className="h-8 text-xs font-semibold" asChild>
              <Link to={`/pellet-sales/new?tab=crushed&batch=${encodeURIComponent(batch.batchNumber)}`}>
                Sell crushed
              </Link>
            </Button>
          ) : null}
          {washLeft > 0.001 || !(recycleLeft > 0.001) ? (
            <Button size="sm" className="h-8 text-xs font-semibold" asChild>
              <Link to={`/process/washing/new?batch=${encodeURIComponent(batch.batchNumber)}`}>
                Process washing →
              </Link>
            </Button>
          ) : (
            <Button size="sm" className="h-8 text-xs font-semibold" asChild>
              <Link to="/recycle-store">Recycle washed kg →</Link>
            </Button>
          )}
        </div>
      ) : batch.batchType === 'WASH' && remaining ? (
        <Button size="sm" className="h-8 text-xs font-semibold" asChild>
          <Link to={`/process/recrushing/new?batch=${encodeURIComponent(batch.batchNumber)}`}>
            Process re-crushing →
          </Link>
        </Button>
      ) : batch.batchType === 'DRY' && remaining ? (
        <Button size="sm" className="h-8 text-xs font-semibold" asChild>
          <Link to="/production/store">Move to Material Store →</Link>
        </Button>
      ) : batch.batchType === 'SCRAP' && remaining ? (
        <Button size="sm" className="h-8 text-xs font-semibold" asChild>
          <Link to={`/process/crushing/new?batch=${encodeURIComponent(batch.batchNumber)}`}>
            Process crushing →
          </Link>
        </Button>
      ) : null

    const flowCard = (
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
              {typeLabel}
            </span>
            <span className="text-xs font-semibold text-zinc-900">
              {batch.location?.name || 'Factory'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(batch.inputs || []).length > 0 ? (
              <>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  From
                </span>
                {(batch.inputs || []).slice(0, 3).map((link) =>
                  link.fromBatch ? (
                    <Link
                      key={link.id}
                      to={`/batches/${encodeURIComponent(link.fromBatch.batchNumber)}`}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-strong)] hover:bg-zinc-100"
                    >
                      {link.fromBatch.batchNumber}
                      <span className="font-sans font-normal text-zinc-500">
                        · {kg(link.qtyConsumed)}
                      </span>
                    </Link>
                  ) : null,
                )}
                {(batch.inputs || []).length > 3 ? (
                  <span className="text-[11px] text-zinc-500">
                    +{(batch.inputs || []).length - 3} more
                  </span>
                ) : null}
              </>
            ) : receipt?.supplier?.name ? (
              <span className="text-[11px] text-zinc-500">
                Bought from <strong className="text-zinc-800">{receipt.supplier.name}</strong>
              </span>
            ) : null}

            {(batch.outputs || []).length > 0 ? (
              <>
                <span className="ml-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  Moved to
                </span>
                {(batch.outputs || []).slice(0, 3).map((link) =>
                  link.toBatch ? (
                    <Link
                      key={link.id}
                      to={`/batches/${encodeURIComponent(link.toBatch.batchNumber)}`}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      {link.toBatch.batchNumber}
                      <span className="font-sans font-normal text-emerald-700/80">
                        · {TYPE_LABEL[link.toBatch.batchType] || link.toBatch.batchType}
                      </span>
                    </Link>
                  ) : null,
                )}
                {(batch.outputs || []).length > 3 ? (
                  <span className="text-[11px] text-zinc-500">
                    +{(batch.outputs || []).length - 3} more
                  </span>
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {batch.movementSummary ? (
          <div className="grid grid-cols-2 divide-x divide-zinc-100 border-t border-zinc-100 bg-zinc-50/60 sm:grid-cols-4">
            <div className="px-3 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Started</p>
              <p className="text-xs font-bold tabular-nums text-zinc-900">
                {Number(batch.movementSummary.startedQty || 0).toLocaleString()} {batch.uom || 'kg'}
              </p>
            </div>
            <div className="px-3 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Used / Out</p>
              <p className="text-xs font-bold tabular-nums text-zinc-700">
                {Number(batch.movementSummary.outQty || 0).toLocaleString()} {batch.uom || 'kg'}
              </p>
            </div>
            <div className="px-3 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Waste</p>
              <p className="text-xs font-bold tabular-nums text-rose-600">
                {Number(batch.movementSummary.wasteQty || 0).toLocaleString()} {batch.uom || 'kg'}
              </p>
            </div>
            <div className="px-3 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Left now</p>
              <p className="text-xs font-bold tabular-nums text-emerald-700">
                {Number(batch.movementSummary.remainingQty || 0).toLocaleString()} {batch.uom || 'kg'}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    )

    const txList = batch.inventoryTransactions || []
    const inputLinks = (batch.inputs || []).filter((l) => Boolean(l.fromBatch))
    const outputLinks = (batch.outputs || []).filter((l) => Boolean(l.toBatch))
    const hasLinkRows = inputLinks.length > 0 || outputLinks.length > 0

    const movementsCard =
      hasLinkRows || txList.length > 0 ? (
        <Card className="!overflow-hidden !p-0">
          <button
            type="button"
            className="flex w-full items-center justify-between px-3 py-2.5 sm:px-4 sm:py-3 text-left hover:bg-zinc-50 transition-colors"
            onClick={() => setStockAuditOpen((o) => !o)}
          >
            <div>
              <h2 className="text-sm font-semibold sm:text-base">Batch movements</h2>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                {inputLinks.length + outputLinks.length} batch link
                {inputLinks.length + outputLinks.length !== 1 ? 's' : ''}
                {' · '}
                {txList.length} move{txList.length !== 1 ? 's' : ''}
              </p>
            </div>
            {stockAuditOpen ? (
              <ChevronUp className="h-4 w-4 text-zinc-400 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-400 shrink-0" />
            )}
          </button>

          {stockAuditOpen && (
            <div className="border-t border-[var(--line)]">
              {hasLinkRows && (
                <div className="px-3 sm:px-4 py-2.5 space-y-1.5 border-b border-[var(--line)] bg-zinc-50/40">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                    Batch links
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {inputLinks.map((link) => (
                      <Link
                        key={`in-${link.id}`}
                        to={`/batches/${encodeURIComponent(link.fromBatch!.batchNumber)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2 py-1 text-[11px] text-blue-900 hover:bg-blue-100/70 transition-colors"
                      >
                        <span className="font-bold uppercase text-[9px] tracking-wider text-blue-600">
                          From
                        </span>
                        <span className="font-mono font-semibold">{link.fromBatch!.batchNumber}</span>
                        <span className="text-blue-700/80">
                          {TYPE_LABEL[link.fromBatch!.batchType] || link.fromBatch!.batchType}
                        </span>
                        <span className="font-semibold tabular-nums">· {kg(link.qtyConsumed)}</span>
                      </Link>
                    ))}
                    {outputLinks.map((link) => (
                      <Link
                        key={`out-${link.id}`}
                        to={`/batches/${encodeURIComponent(link.toBatch!.batchNumber)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] text-emerald-900 hover:bg-emerald-100/70 transition-colors"
                      >
                        <span className="font-bold uppercase text-[9px] tracking-wider text-emerald-600">
                          To
                        </span>
                        <span className="font-mono font-semibold">{link.toBatch!.batchNumber}</span>
                        <span className="text-emerald-700/80">
                          {TYPE_LABEL[link.toBatch!.batchType] || link.toBatch!.batchType}
                        </span>
                        <span className="font-semibold tabular-nums">· {kg(link.qtyConsumed)}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {txList.length > 0 && (
                <div>
                  <p className="px-3 sm:px-4 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                    Stock moves
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--line)] bg-zinc-50 text-xs text-[var(--ink-faint)]">
                          <th className="px-3 sm:px-4 py-2 font-semibold">Date</th>
                          <th className="px-3 py-2 font-semibold">Direction</th>
                          <th className="px-3 py-2 font-semibold">Location</th>
                          <th className="px-3 py-2 font-semibold">Details</th>
                          <th className="px-3 sm:px-4 py-2 font-semibold text-right">Qty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {txList.map((tx) => (
                          <tr key={tx.id} className="border-b border-[var(--line)] last:border-b-0">
                            <td className="px-3 sm:px-4 py-2 tabular-nums text-[var(--ink-muted)] whitespace-nowrap text-xs">
                              {tx.businessDate
                                ? formatBusinessDate(tx.businessDate)
                                : formatDateTime(tx.createdAt)}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  tx.direction === 'IN'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {tx.direction}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-xs text-zinc-700 whitespace-nowrap">
                              {tx.location?.name || '—'}
                            </td>
                            <td className="px-3 py-2 text-xs">
                              <p className="font-semibold text-zinc-900">{txReasonLabel(tx.reason, tx.notes)}</p>
                              {tx.notes && (
                                <p className="text-[11px] text-[var(--ink-muted)] leading-snug mt-0.5">
                                  {txSimpleNote(tx.notes)}
                                </p>
                              )}
                            </td>
                            <td className="px-3 sm:px-4 py-2 text-right tabular-nums font-semibold text-xs whitespace-nowrap">
                              {tx.qty} {tx.uom}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {null}
            </div>
          )}
        </Card>
      ) : null

    return (
      <PageLayout
        title={<span className="font-mono">{batch.batchNumber}</span>}
        description={`${typeLabel}${batch.sortColor ? ` · ${colorLabel(batch.sortColor)}` : ''}`}
        back
        backLabel="Back"
        onBack={() => navigate(-1)}
        actions={
          printAction || editAction || gradesAction || nextAction ? (
            <div className="flex items-center gap-2">
              {printAction}
              {gradesAction}
              {editAction}
              {nextAction}
            </div>
          ) : null
        }
      >
        <div className="space-y-3 sm:space-y-3.5">
          <Card className="!p-3">
            <h2 className="text-sm font-semibold">Summary</h2>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-[var(--line)] bg-zinc-50/80 px-2.5 py-2 sm:px-3.5 sm:py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">
                  Cost / kg
                </p>
                <p className="mt-0.5 text-base font-bold tabular-nums tracking-tight text-[var(--ink)] sm:text-xl">
                  {unitCost > 0
                    ? `${money(unitCost)}/kg`
                    : usableKg > 0 && displayTotal > 0 && !(batch.inputs && batch.inputs.length > 0)
                      ? `${money(+(displayTotal / usableKg).toFixed(2))}/kg`
                      : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--line)] bg-zinc-50/80 px-2.5 py-2 sm:px-3.5 sm:py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">
                  Left now
                </p>
                <p className="mt-0.5 text-base font-bold tabular-nums tracking-tight text-emerald-700 sm:text-xl">
                  {kg(Number(batch.qtyRemaining ?? usableKg))}
                </p>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 sm:gap-3">
              <Fact
                compact
                label="Date"
                value={formatBusinessDate(batch.businessDate) || formatDateTime(batch.createdAt) || '—'}
              />
              <Fact
                compact
                label="Material"
                value={
                  receipt?.inboundForm
                    ? boughtAsLabel(receipt.inboundForm)
                    : materialKindLabel({
                        inboundForm: receipt?.inboundForm,
                        batchType: batch.batchType,
                        materialName: batch.material?.name,
                      })
                }
              />
              <Fact
                compact
                label={(batch.inputs || []).length > 0 ? 'Merged quantity' : 'Quantity purchased'}
                value={kg((batch.inputs || []).length > 0 ? Number(batch.qtyIn || qtyKg) : Number(receipt?.netWeight || qtyKg))}
              />
              <Fact
                compact
                label="Buy price"
                value={pricePerKg > 0 ? `${money(pricePerKg)}/kg` : '—'}
              />
              <Fact compact label="Waste" value={kg(wasteKg)} />
              <Fact compact label="Other cost" value={money(Number(otherExpenses))} />
              <Fact compact label="Total cost" value={money(displayTotal)} />
              {batch.batchType === 'CRUSH' && crushingRun ? (
                <>
                  <Fact
                    compact
                    label={crushingRun.teamName ? 'Team' : 'Operator'}
                    value={crushingRun.teamName || crushingRun.operatorName || '—'}
                  />
                  <Fact compact label="Machine" value={crushingRun.machineName || '—'} />
                </>
              ) : null}
            </div>

            {displayStageRows.length > 0 && (
              <ul className="mt-2.5 divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {displayStageRows.map((row) => (
                  <li
                    key={row.key}
                    className="flex items-center justify-between gap-3 py-1.5 first:pt-2"
                  >
                    <span className="min-w-0 text-sm font-medium text-[var(--ink)]">
                      {row.label || STAGE_LABEL[row.stage] || row.stage}
                    </span>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-sm font-semibold text-[var(--ink)]">{money(row.amount)}</p>
                      {row.perKg != null && (
                        <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                          {money(row.perKg)}/kg
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {washingRun && Number(washingRun.qtySecondGrade || 0) > 0 && (
            <Card className="!p-3 sm:!p-4 border-amber-200 bg-amber-50/60">
              <h2 className="text-sm font-semibold text-amber-950">Second grade taken out</h2>
              <p className="mt-0.5 text-[11px] text-amber-800/80">
                Not waste — sold or held aside. That value is removed from remaining first-grade cost.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Fact compact label="Second grade" value={kg(washingRun.qtySecondGrade)} />
                <Fact compact label="Price / kg" value={`${money(washingRun.secondGradePricePerKg)}/kg`} />
                <Fact compact label="Value removed" value={money(washingRun.secondGradeValue)} />
                <Fact compact label="Updated cost / kg" value={costPerKg != null ? `${money(costPerKg)}/kg` : '—'} />
              </div>
            </Card>
          )}

          {materialRows.length > 0 && (
            <Card className="!overflow-hidden !p-0">
              <div className="border-b border-[var(--line)] px-3 py-2.5 sm:px-4 sm:py-3">
                <h2 className="text-sm font-semibold sm:text-base">Materials</h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] sm:text-xs">
                  Colours and kg available in this lot
                </p>
              </div>
              <ul className="divide-y divide-[var(--line)]">
                {materialRows.map((row) => (
                  <li
                    key={row.key}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4 sm:py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--ink)]">
                        {colorLabel(row.color)}
                      </p>
                      {row.code && (
                        <p className="text-[11px] font-mono text-[var(--ink-muted)]">{row.code}</p>
                      )}
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">{kg(row.kg)}</p>
                  </li>
                ))}
                <li className="flex items-center justify-between gap-3 bg-zinc-50 px-3 py-2.5 sm:px-4 sm:py-3">
                  <span className="text-sm font-semibold">Total</span>
                  <span className="text-sm font-semibold tabular-nums">{kg(usableKg)}</span>
                </li>
              </ul>
            </Card>
          )}

          {(gradesPending || wastePending) && receipt?.id ? (
            <Card className="border-amber-200 bg-amber-50 p-3 text-amber-950 sm:p-4">
              <p className="text-sm font-semibold">
                {[wastePending ? 'Waste pending' : null, gradesPending ? 'Grades pending' : null]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <div className="mt-3">
                <Button size="sm" className="h-8 text-xs font-semibold" asChild>
                  <Link to={`/receiving/${receipt.id}/grades`}>Update</Link>
                </Button>
              </div>
            </Card>
          ) : null}

          {Array.isArray(receipt?.priceLines) && receipt.priceLines.length > 0 && (
            <Card className="!overflow-hidden !p-0">
              <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2.5 sm:px-4 sm:py-3">
                <div>
                  <h2 className="text-sm font-semibold sm:text-base">Buying price lines</h2>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Gross {kg(Number(receipt.grossWeight || 0))} · Waste excluded {kg(Number(receipt.wasteWeight || 0))} · Payable {kg(Number(receipt.netWeight || 0))}
                  </p>
                </div>
              </div>
              <ul className="divide-y divide-[var(--line)]">
                {receipt.priceLines.map((pl, idx) => (
                  <li
                    key={pl.id || idx}
                    className="flex items-center justify-between gap-3 px-3 py-2 sm:px-4 sm:py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--ink)]">
                        {pl.label || pl.colorCode || `Line ${idx + 1}`}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {kg(Number(pl.weightKg || 0))} × ₦{Number(pl.pricePerKg || 0).toLocaleString()}/kg
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      ₦{Number(pl.lineTotal || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </p>
                  </li>
                ))}
                <li className="flex items-center justify-between gap-3 bg-zinc-50 px-3 py-2 sm:px-4 sm:py-2.5">
                  <span className="text-sm font-semibold">Total material purchase</span>
                  <span className="text-sm font-semibold tabular-nums">
                    ₦{Number(receipt.purchaseCost || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                </li>
              </ul>
            </Card>
          )}

          <Card className="!overflow-hidden !p-0">
            <div className="border-b border-[var(--line)] px-3 py-2.5 sm:px-4 sm:py-3">
              <h2 className="text-sm font-semibold sm:text-base">Expense details</h2>
            </div>
            <ul className="divide-y divide-[var(--line)]">
              {expenseRows.length === 0 ? (
                <li className="px-3 py-6 text-sm text-[var(--ink-muted)] sm:px-4">
                  No expense lines recorded yet.
                </li>
              ) : (
                expenseRows.map((row, idx) => (
                  <li
                    key={`${row.label}-${idx}`}
                    className="flex items-start justify-between gap-3 px-3 py-2.5 sm:px-4 sm:py-3"
                  >
                    <span className="min-w-0 break-words pt-0.5 text-sm font-medium text-[var(--ink)]">
                      {row.label}
                    </span>
                    <div className="shrink-0 text-right tabular-nums">
                      {row.amountPrimary ? (
                        <>
                          <p className="text-sm font-bold text-[var(--ink)] sm:text-base">
                            {row.amountPrimary}
                          </p>
                          {row.amountSecondary && (
                            <p className="text-[11px] font-medium text-[var(--ink-muted)] sm:text-xs">
                              {row.amountSecondary}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm font-medium text-[var(--ink)]">{money(row.amount)}</p>
                      )}
                    </div>
                  </li>
                ))
              )}
              <li className="flex items-center justify-between gap-3 bg-zinc-50 px-3 py-3 sm:px-4">
                <span className="text-sm font-semibold">Total</span>
                <span className="text-sm font-bold tabular-nums sm:text-base">
                  {money(displayTotal)}
                </span>
              </li>
            </ul>
          </Card>

          {receiptPhotos.length > 0 && (
            <Card className="!p-3 sm:!p-4">
              <h2 className="text-sm font-semibold sm:text-base">Photos</h2>
              <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] sm:text-xs">
                Attached on scrap buying
                {receipt?.supplier?.name ? ` · ${receipt.supplier.name}` : ''}
              </p>
              <div className="mt-3">
                <PhotoGallery photos={receiptPhotos} meta={receipt?.photoMeta} size="lg" />
              </div>
            </Card>
          )}

          {flowCard}
          {movementsCard}
        </div>
      </PageLayout>
    )
  }


  const prodGoodUnits = Number(productionRun?.qtyGood || batch.qtyOut || 0)
  const prodRejectUnits = Number(productionRun?.qtyReject || batch.qtyReject || 0)
  const prodTotalUnits = Number(productionRun?.qtyProduced || (prodGoodUnits + prodRejectUnits) || 0)
  const prodTotalCost = Number(summary.totalCost || 0)
  const prodUnitsPerDozen = Number(productionRun?.product?.unitsPerDozen || batch.product?.unitsPerDozen || 12)
  const prodCostPerPiece = summary.costPerUnit != null ? Number(summary.costPerUnit) : (prodGoodUnits > 0 ? prodTotalCost / prodGoodUnits : 0)
  const prodCostPerDozen = summary.costPerDozen != null ? Number(summary.costPerDozen) : (prodCostPerPiece * prodUnitsPerDozen)

  // Material In allocation & location info
  const firstAlloc = costSummary?.lineageAllocations?.[0]
  const inputBatchNumber = firstAlloc?.fromBatchNumber || productionRun?.inputBatch?.batchNumber || batch.inputs?.[0]?.fromBatch?.batchNumber || ''
  const inputMaterialName = firstAlloc?.materialName || productionRun?.inputBatch?.material?.name || batch.inputs?.[0]?.fromBatch?.material?.name || batch.material?.name || 'Raw Material'
  const inputLocationName = firstAlloc?.locationName || productionRun?.inputBatch?.location?.name || batch.inputs?.[0]?.fromBatch?.location?.name || 'Raw Material Store'
  const inputLocationCode = firstAlloc?.locationCode || productionRun?.inputBatch?.location?.code || ''
  const materialConsumed = Number(firstAlloc?.qtyConsumed || productionRun?.materialConsumed || batch.qtyIn || 0)
  const materialCost = Number(firstAlloc?.allocatedAmount || summary.inheritedCost || 0)
  const inputMaterialUnitPrice = firstAlloc?.unitPrice != null
    ? Number(firstAlloc.unitPrice)
    : (materialConsumed > 0 && materialCost > 0 ? materialCost / materialConsumed : 0)

  // Direct and overhead costs
  const labourCost = Number(productionRun?.labourCost || costSummary?.directByClass?.['LABOUR'] || 0)
  const energyCost = Number(productionRun?.energyCost || costSummary?.directByClass?.['UTILITIES'] || 0)
  const overheadCost = Number(costSummary?.accumulatedByClass?.['OVERHEAD'] || 0)
  const otherCost = Number(productionRun?.otherCost || costSummary?.directByClass?.['OTHER'] || 0)

  // OEE & execution metrics
  const oeePercent = Number(productionRun?.oeePercent || summary.oeePercent || 0)
  const qualityPercent = Number(productionRun?.qualityPercent || summary.yieldPercent || (prodTotalUnits > 0 ? +((prodGoodUnits / prodTotalUnits) * 100).toFixed(1) : 0))
  const rejectPercent = Number(productionRun?.rejectPercent || summary.rejectPercent || (prodTotalUnits > 0 ? +((prodRejectUnits / prodTotalUnits) * 100).toFixed(1) : 0))
  const runtimeMinutes = Number(productionRun?.runtimeMinutes || 0)
  const downtimeMinutes = Number(productionRun?.downtimeMinutes || 0)
  const downtimeReason = productionRun?.downtimeReason || ''
  const outputPerHour = Number(productionRun?.outputPerHour || 0)
  const isNotCompleted = isProd && (batch.status === 'IN_PROGRESS' || productionRun?.status === 'IN_PROGRESS' || !productionRun?.endedAt)

  return (
    <PageLayout
      title={<span className="font-mono">{batch.batchNumber}</span>}
      description={`${typeLabel} · Created ${formatBusinessDate(batch.businessDate) || formatDateTime(batch.createdAt)}`}
      back={true}
      backLabel="Back"
      onBack={() => navigate(-1)}
      actions={
        isNotCompleted && productionRun ? (
          <Button
            size="sm"
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shadow-xs"
            asChild
          >
            <Link to={`/production/${productionRun.id}/work`}>
              <Wrench className="size-3.5" />
              <span>Work & Logs →</span>
            </Link>
          </Button>
        ) : batch.batchType === 'CRUSH' && Number(batch.qtyRemaining || 0) > 0 ? (
          <Button
            size="sm"
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
            asChild
          >
            {(batch.colorItems || []).some(
              (item) =>
                Number(item.qtyCrushed || 0) - Number(item.qtyWashed || 0) - Number(item.qtyWashWaste || 0) > 0.001,
            ) ? (
              <Link to={`/process/washing/new?batch=${encodeURIComponent(batch.batchNumber)}`}>
                Process Washing →
              </Link>
            ) : (
              <Link to="/recycle-store">Recycle washed kg →</Link>
            )}
          </Button>
        ) : batch.batchType === 'WASH' && Number(batch.qtyRemaining || 0) > 0 ? (
          <Button
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm"
            asChild
          >
            <Link to={`/process/recrushing/new?batch=${encodeURIComponent(batch.batchNumber)}`}>
              Process re-crushing →
            </Link>
          </Button>
        ) : batch.batchType === 'DRY' && Number(batch.qtyRemaining || 0) > 0 ? (
          <Button
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm"
            asChild
          >
            <Link to="/production/store">Move to Material Store →</Link>
          </Button>
        ) : null
      }
    >
      <div className="space-y-3">

      <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-xs">
        <div className="grid gap-2.5 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">From</p>
            {(batch.inputs || []).length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {(batch.inputs || []).slice(0, 3).map((link) =>
                  link.fromBatch ? (
                    <Link
                      key={link.id}
                      to={`/batches/${encodeURIComponent(link.fromBatch.batchNumber)}`}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-strong)] hover:bg-zinc-100"
                    >
                      {link.fromBatch.batchNumber}
                      <span className="font-sans font-normal text-zinc-500">
                        · {kg(link.qtyConsumed)}
                      </span>
                    </Link>
                  ) : null,
                )}
                {(batch.inputs || []).length > 3 && (
                  <span className="text-[11px] text-zinc-500">
                    +{(batch.inputs || []).length - 3} more
                  </span>
                )}
              </div>
            ) : receipt?.supplier?.name ? (
              <p className="mt-0.5 text-xs font-semibold text-zinc-800 truncate">
                {receipt.supplier.name}{' '}
                <span className="font-normal text-zinc-500">· Scrap buy</span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-zinc-500">Origin batch</p>
            )}
          </div>
          {batch.movementSummary ? (
            <div className="col-span-full grid grid-cols-2 divide-x divide-zinc-100 border-t border-zinc-100 pt-2 sm:grid-cols-4">
              <div className="px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Started</p>
                <p className="text-xs font-bold tabular-nums text-zinc-900">
                  {Number(batch.movementSummary.startedQty || 0).toLocaleString()} {batch.uom || 'kg'}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Moved / Out</p>
                <p className="text-xs font-bold tabular-nums text-zinc-700">
                  {Number(batch.movementSummary.outQty || 0).toLocaleString()} {batch.uom || 'kg'}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Waste</p>
                <p className="text-xs font-bold tabular-nums text-rose-600">
                  {Number(batch.movementSummary.wasteQty || 0).toLocaleString()} {batch.uom || 'kg'}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Left now</p>
                <p className="text-xs font-bold tabular-nums text-emerald-700">
                  {Number(batch.movementSummary.remainingQty || 0).toLocaleString()} {batch.uom || 'kg'}
                </p>
              </div>
            </div>
          ) : null}

          <ArrowRight className="hidden sm:block size-3.5 text-zinc-300 shrink-0" />

          <div className="min-w-0 sm:border-x sm:border-zinc-100 sm:px-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Current</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-zinc-900">
                {batch.location?.name || typeLabel}
              </span>
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                {typeLabel}
              </span>
              <span className="text-xs font-bold tabular-nums text-emerald-700">
                {kg(batch.qtyRemaining)}
              </span>
            </div>
          </div>

          <ArrowRight className="hidden sm:block size-3.5 text-zinc-300 shrink-0" />

          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Going to</p>
            {(batch.outputs || []).length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {(batch.outputs || []).slice(0, 3).map((link) =>
                  link.toBatch ? (
                    <Link
                      key={link.id}
                      to={`/batches/${encodeURIComponent(link.toBatch.batchNumber)}`}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-strong)] hover:bg-zinc-100"
                    >
                      {link.toBatch.batchNumber}
                      <span className="font-sans font-normal text-zinc-500">
                        · {TYPE_LABEL[link.toBatch.batchType] || link.toBatch.batchType}
                      </span>
                    </Link>
                  ) : null,
                )}
                {(batch.outputs || []).length > 3 && (
                  <span className="text-[11px] text-zinc-500">
                    +{(batch.outputs || []).length - 3} more
                  </span>
                )}
              </div>
            ) : Number(batch.qtyRemaining || 0) > 0.001 ? (
              <p className="mt-0.5 text-xs font-medium text-zinc-700">
                {batch.batchType === 'CRUSH'
                  ? 'Ready for Washing'
                  : batch.batchType === 'WASH'
                    ? 'Ready for Re-crushing / Recycle store'
                    : batch.batchType === 'DRY'
                      ? 'Ready for Material store / Recycling'
                      : 'Available at current location'}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-zinc-500">Completed / 0 kg left</p>
            )}
          </div>
        </div>
      </div>

      {isNotCompleted && (
        <Card className="!p-3.5 border-l-4 !border-l-amber-500">
          <div className="flex items-center gap-3">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[var(--ink)]">Production in progress · Not completed</p>
              <p className="text-xs text-[var(--ink-muted)]">
                Material has been issued ({materialConsumed} kg). Track shifts, record operator output, and log downtime in Work & Logs.
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="!p-4">
        <h2 className="text-base font-semibold">Batch overview</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {isProd ? (
            <>
              <Fact
                label="Good produced"
                value={isNotCompleted && prodGoodUnits === 0 ? 'Pending completion' : `${prodGoodUnits} ${batch.uom || 'pcs'}`}
                strong
              />
              <Fact
                label="Cost / pc"
                value={prodCostPerPiece > 0 ? `${money(prodCostPerPiece)}/pc` : (isNotCompleted ? 'Pending…' : '—')}
                strong
              />
              <Fact
                label="Cost / dozen"
                value={prodCostPerDozen > 0 ? `${money(prodCostPerDozen)}/dz` : (isNotCompleted ? 'Pending…' : '—')}
              />
              <Fact label="Total cost" value={money(summary.totalCost)} strong />
            </>
          ) : (
            <>
              <Fact label="Qty in" value={kg(batch.qtyIn)} strong />
              <Fact label="Available" value={`${batch.qtyRemaining} ${batch.uom}`} strong />
              <Fact label="Total cost" value={money(summary.totalCost)} />
              <Fact label="Cost / kg" value={costPerKg != null ? `${money(costPerKg)}/kg` : '—'} />
            </>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {batch.sortColor && (
            <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
              {colorLabel(batch.sortColor)}
            </span>
          )}
          {batch.location?.name && (
            <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-500">
              {batch.location.name}
            </span>
          )}
          {batch.product?.name && (
            <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-500">
              {batch.product.name}
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-500">
            {typeLabel}
          </span>
          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
            isNotCompleted
              ? 'bg-amber-100 text-amber-700'
              : batch.status === 'CLOSED'
              ? 'bg-zinc-200 text-zinc-600'
              : 'bg-emerald-100 text-emerald-700'
          }`}>
            {isNotCompleted ? 'In progress' : batch.status}
          </span>
        </div>
      </Card>

      {/* Colors & Process Lifecycle Breakdown Card for Crushed, Washed, or Dried Batches */}
      {((batch.colorItems && batch.colorItems.length > 0) || crushedColors.length > 0) &&
        (batch.batchType === 'CRUSH' || batch.batchType === 'WASH' || batch.batchType === 'DRY') && (
        <Card className="!p-4 border-blue-200 bg-blue-50/30">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Colors &amp; Recycling Progression</h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {batch.batchType === 'CRUSH'
                  ? 'Same batch from crushing · Wash crushed kg, then recycle washed kg'
                  : batch.batchType === 'WASH'
                  ? 'Washed colours · Ready for re-crushing'
                  : 'Re-crushed colours · Ready for recycle or material store'}
              </p>
            </div>
            {Number(batch.qtyRemaining || 0) > 0 && (
              <Button
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold self-start sm:self-auto cursor-pointer"
                asChild
              >
                {batch.batchType === 'CRUSH' ? (
                    (batch.colorItems || []).some(
                      (item) =>
                        Number(item.qtyCrushed || 0) -
                          Number(item.qtyWashed || 0) -
                          Number(item.qtyWashWaste || 0) >
                        0.001,
                    ) ? (
                      <Link to={`/process/washing/new?batch=${encodeURIComponent(batch.batchNumber)}`}>
                        Process Washing →
                      </Link>
                    ) : (
                      <Link to="/recycle-store">Recycle washed kg →</Link>
                    )
                ) : batch.batchType === 'WASH' ? (
                  <Link to={`/process/recrushing/new?batch=${encodeURIComponent(batch.batchNumber)}`}>
                    Process re-crushing →
                  </Link>
                ) : (
                  <Link to="/production/store">
                    Move to Material Store →
                  </Link>
                )}
              </Button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Fact label="Input weight" value={kg(batch.qtyIn)} strong />
            <Fact label="Available output" value={kg(batch.qtyRemaining)} strong />
            <Fact
              label="Accumulated waste"
              value={kg(batch.qtyReject || (crushingRun ? crushingRun.qtyReject : 0))}
              strong
            />
            <Fact
              label="Yield"
              value={
                crushingRun?.yieldPercent != null
                  ? `${crushingRun.yieldPercent}%`
                  : Number(batch.qtyIn || 0) > 0
                  ? `${+(((Number(batch.qtyRemaining) || 0) / Number(batch.qtyIn)) * 100).toFixed(1)}%`
                  : '—'
              }
              strong
            />
          </div>

          {batch.colorItems && batch.colorItems.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                Colour Lifecycle Tracking ({batch.colorItems.length})
              </h3>
              <table className="w-full text-xs text-left border border-zinc-200 rounded-xl overflow-hidden bg-white shadow-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500 font-semibold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-3 py-2">Colour</th>
                    <th className="px-3 py-2 text-right">Crushed (kg)</th>
                    <th className="px-3 py-2 text-right">Washed (kg)</th>
                    <th className="px-3 py-2 text-right">Wash Waste</th>
                    <th className="px-3 py-2 text-right">Dried (kg)</th>
                    <th className="px-3 py-2 text-right">Dry Waste</th>
                    <th className="px-3 py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {batch.colorItems.map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="px-3 py-1.5 font-semibold text-zinc-900">
                        {colorLabel(item.color)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono font-medium">
                        {Number(item.qtyCrushed).toLocaleString()}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono font-medium text-emerald-700">
                        {item.qtyWashed != null ? Number(item.qtyWashed).toLocaleString() : '—'}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-zinc-500">
                        {item.qtyWashWaste != null ? `${Number(item.qtyWashWaste).toLocaleString()} kg` : '—'}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono font-medium text-blue-700">
                        {item.qtyDried != null ? Number(item.qtyDried).toLocaleString() : '—'}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono text-zinc-500">
                        {item.qtyDryWaste != null ? `${Number(item.qtyDryWaste).toLocaleString()} kg` : '—'}
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-zinc-100 text-zinc-700 border border-zinc-200">
                          {item.status || 'CRUSHED'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : crushedColors.length > 0 ? (
            <div className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                Colors Crushed ({crushedColors.length})
              </h3>
              <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white overflow-hidden">
                {crushedColors.map((c, i) => (
                  <div key={`${c.color}-${i}`} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-3 w-3 rounded-full border border-zinc-300 bg-zinc-200" />
                      <span className="font-semibold text-zinc-800">{colorLabel(c.color)}</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-900 tabular-nums">
                      {Number(c.qtyKg).toLocaleString()} kg
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      )}

      {summary.qcBlocked && (
        <Card className="!border-red-200 !bg-red-50 !p-4 text-red-800">
          <h2 className="text-base font-semibold">QC hold</h2>
          <p className="mt-1 text-sm">
            Status {batch.status}. Do not use, produce or sell until QC clears it.
          </p>
        </Card>
      )}

      {/* Material In for Production */}
      {isProd && (
        <Card className="!p-4">
          <h2 className="text-base font-semibold">Material in</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div>
              <Fact label="Input batch" value={inputBatchNumber || '—'} />
              {inputBatchNumber && (
                <Link
                  to={`/batches/${inputBatchNumber}`}
                  className="mt-1 inline-block text-xs font-medium text-[var(--accent-strong)] hover:underline"
                >
                  View input batch →
                </Link>
              )}
            </div>
            <Fact label="Material" value={inputMaterialName} />
            <Fact label="From location" value={`${inputLocationName}${inputLocationCode ? ` (${inputLocationCode})` : ''}`} />
            <Fact label="Material used" value={kg(materialConsumed)} strong />
            <Fact label="Price / kg at location" value={inputMaterialUnitPrice > 0 ? `${money(inputMaterialUnitPrice)}/kg` : '—'} strong />
            <Fact label="Total material cost" value={money(materialCost)} strong />
          </div>
        </Card>
      )}

      {/* Production Run Details */}
      {productionRun && (
        <Card className="!p-4">
          <h2 className="text-base font-semibold">Production run</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Fact label="Machine" value={productionRun.machine?.name || '—'} />
            <Fact label="Product" value={productionRun.product?.name || batch.product?.name || '—'} />
            <Fact label="Operator" value={productionRun.operatorName || '—'} />
            <Fact label="Shift" value={productionRun.shift?.name || batch.shift?.name || '—'} />
            <Fact label="Produced (gross)" value={`${prodTotalUnits} ${batch.uom || 'pcs'}`} />
            <Fact label="Good units" value={`${prodGoodUnits} ${batch.uom || 'pcs'}`} strong />
            <Fact label="Yield" value={`${qualityPercent}%`} />
            <Fact label="Rejects" value={`${prodRejectUnits} ${batch.uom || 'pcs'}`} />
            <Fact label="Reject %" value={`${rejectPercent}%`} />
            <Fact label="Runtime" value={formatMinutes(runtimeMinutes)} />
            <Fact label="Downtime" value={downtimeMinutes > 0 ? `${formatMinutes(downtimeMinutes)}${downtimeReason ? ` (${downtimeReason})` : ''}` : '0 min'} />
            <Fact label="Output / hr" value={`${outputPerHour} ${batch.uom || 'pcs'}/hr`} />
            <Fact label="OEE" value={`${oeePercent}%`} strong />
          </div>
        </Card>
      )}

      {/* Production Cost Breakdown */}
      {isProd && (
        <Card className="!p-4">
          <h2 className="text-base font-semibold">Production cost breakdown</h2>
          <ul className="mt-3 divide-y divide-[var(--line)]">
            <li className="flex justify-between gap-3 py-2 text-sm">
              <div>
                <span className="font-medium">Material in</span>
                <p className="text-xs text-[var(--ink-muted)]">
                  {materialConsumed} kg @ {inputMaterialUnitPrice > 0 ? `${money(inputMaterialUnitPrice)}/kg` : '—'} from {inputLocationName}
                </p>
              </div>
              <div className="text-right">
                <span className="font-semibold tabular-nums">{money(materialCost)}</span>
                <p className="text-xs text-[var(--ink-muted)]">
                  {prodGoodUnits > 0 ? `${money(materialCost / prodGoodUnits)}/pc` : '—'}
                </p>
              </div>
            </li>

            <li className="flex justify-between gap-3 py-2 text-sm">
              <div>
                <span className="font-medium">Direct labour</span>
                <p className="text-xs text-[var(--ink-muted)]">
                  Formula: Rate × 10 × {materialConsumed} kg
                </p>
              </div>
              <div className="text-right">
                <span className="font-semibold tabular-nums">{money(labourCost)}</span>
                <p className="text-xs text-[var(--ink-muted)]">
                  {prodGoodUnits > 0 ? `${money(labourCost / prodGoodUnits)}/pc` : '—'}
                </p>
              </div>
            </li>

            {energyCost > 0 && (
              <li className="flex justify-between gap-3 py-2 text-sm">
                <div>
                  <span className="font-medium">Energy & utilities</span>
                  <p className="text-xs text-[var(--ink-muted)]">Machine operation</p>
                </div>
                <div className="text-right">
                  <span className="font-semibold tabular-nums">{money(energyCost)}</span>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {prodGoodUnits > 0 ? `${money(energyCost / prodGoodUnits)}/pc` : '—'}
                  </p>
                </div>
              </li>
            )}

            {overheadCost > 0 && (
              <li className="flex justify-between gap-3 py-2 text-sm">
                <div>
                  <span className="font-medium">Factory overhead</span>
                  <p className="text-xs text-[var(--ink-muted)]">Allocated overhead</p>
                </div>
                <div className="text-right">
                  <span className="font-semibold tabular-nums">{money(overheadCost)}</span>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {prodGoodUnits > 0 ? `${money(overheadCost / prodGoodUnits)}/pc` : '—'}
                  </p>
                </div>
              </li>
            )}

            {otherCost > 0 && (
              <li className="flex justify-between gap-3 py-2 text-sm">
                <div>
                  <span className="font-medium">Other direct costs</span>
                </div>
                <div className="text-right">
                  <span className="font-semibold tabular-nums">{money(otherCost)}</span>
                </div>
              </li>
            )}

            <li className="flex justify-between gap-3 py-2.5 text-sm font-bold border-t border-[var(--line)]">
              <div>
                <span>Total production cost</span>
                <p className="text-xs font-normal text-[var(--ink-muted)]">
                  {prodGoodUnits} good {batch.uom || 'pcs'} produced
                </p>
              </div>
              <div className="text-right">
                <span className="tabular-nums text-base">{money(prodTotalCost)}</span>
                <p className="text-xs font-semibold text-[var(--ink-muted)]">
                  {money(prodCostPerPiece)}/pc · {money(prodCostPerDozen)}/dz
                </p>
              </div>
            </li>
          </ul>
        </Card>
      )}

      <ForwardTracePanel
        batchNumber={batchNumber}
        inputs={batch.inputs}
        siblingBatches={batch.batchType === 'CRUSH' ? [] : siblingBatches}
      />

      {batch.qcChecks && batch.qcChecks.length > 0 && (
        <Card className="!overflow-hidden !p-0">
          <div className="border-b border-[var(--line)] px-4 py-3">
            <h2 className="text-base font-semibold">Quality checks</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] bg-zinc-50 text-xs text-[var(--ink-faint)]">
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Decision</th>
                  <th className="px-3 py-3 font-semibold">Type</th>
                  <th className="px-3 py-3 font-semibold text-right">Pass</th>
                  <th className="px-3 py-3 font-semibold text-right">Waste</th>
                  <th className="px-3 py-3 font-semibold text-right">Rework</th>
                  <th className="px-4 py-3 font-semibold">Inspector</th>
                </tr>
              </thead>
              <tbody>
                {batch.qcChecks.map((check) => (
                  <tr key={check.id} className="border-b border-[var(--line)]">
                    <td className="px-4 py-3 tabular-nums text-[var(--ink-muted)]">
                      {formatBusinessDate(check.businessDate)}
                    </td>
                    <td className="px-3 py-3 font-semibold">{check.decision}</td>
                    <td className="px-3 py-3 text-[var(--ink-muted)]">
                      {check.checkType === 'PRODUCTION' ? 'Product' : 'Material'}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{check.qtyAccepted}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{check.qtyRejected}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {check.qtyRework}
                      {check.reworkBatch?.batchNumber ? (
                        <Link
                          to={`/batches/${check.reworkBatch.batchNumber}`}
                          className="ml-1 text-xs text-[var(--accent-strong)] hover:underline"
                        >
                          {check.reworkBatch.batchNumber}
                        </Link>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-[var(--ink-muted)]">
                      {check.inspectorName || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Combined Stock & Audit — collapsible */}
      {((batch.inventoryTransactions || []).length > 0 || detail.data.auditLogs.length > 0) && (
        <Card className="!overflow-hidden !p-0">
          <button
            type="button"
            className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-50 transition-colors"
            onClick={() => setStockAuditOpen((o) => !o)}
          >
            <div>
              <h2 className="text-base font-semibold">Stock &amp; Audit</h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {(batch.inventoryTransactions || []).length} stock move{(batch.inventoryTransactions || []).length !== 1 ? 's' : ''}
                {' · '}
                {detail.data.auditLogs.length} audit event{detail.data.auditLogs.length !== 1 ? 's' : ''}
              </p>
            </div>
            {stockAuditOpen
              ? <ChevronUp className="h-4 w-4 text-zinc-400 shrink-0" />
              : <ChevronDown className="h-4 w-4 text-zinc-400 shrink-0" />}
          </button>

          {stockAuditOpen && (
            <div className="border-t border-[var(--line)]">

              {/* Stock moves */}
              {(batch.inventoryTransactions || []).length > 0 && (
                <div>
                  <p className="px-4 pt-3 pb-1 text-xs font-bold uppercase tracking-widest text-zinc-400">Stock moves</p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--line)] bg-zinc-50 text-xs text-[var(--ink-faint)]">
                          <th className="px-4 py-2.5 font-semibold">Date</th>
                          <th className="px-3 py-2.5 font-semibold">Direction</th>
                          <th className="px-3 py-2.5 font-semibold">Location</th>
                          <th className="px-3 py-2.5 font-semibold">Details</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Qty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(batch.inventoryTransactions || []).map((tx) => (
                          <tr key={tx.id} className="border-b border-[var(--line)]">
                            <td className="px-4 py-2.5 tabular-nums text-[var(--ink-muted)] whitespace-nowrap text-xs">
                              {tx.businessDate ? formatBusinessDate(tx.businessDate) : formatDateTime(tx.createdAt)}
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                tx.direction === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                              }`}>
                                {tx.direction}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-zinc-700 whitespace-nowrap text-xs">{tx.location?.name || '—'}</td>
                            <td className="px-3 py-2.5 text-xs">
                              <p className="font-semibold text-zinc-900">{txReasonLabel(tx.reason, tx.notes)}</p>
                              {tx.notes && (
                                <p className="text-[11px] text-[var(--ink-muted)] leading-snug mt-0.5">{txSimpleNote(tx.notes)}</p>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-semibold whitespace-nowrap text-xs">{tx.qty} {tx.uom}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {null}

            </div>
          )}
        </Card>
      )}
      </div>
    </PageLayout>
  )
}

type ForwardTrace = {
  batches: Array<{
    batchNumber: string
    batchType: string
    status: string
    itemName: string | null
    qtyIn?: number
    qtyOut?: number
    qtyRemaining?: number
    qtyConsumed?: number | null
    uom?: string
    depth: number
  }>
  sales: Array<{
    saleNumber: string
    customerName: string | null
    batchNumber: string
    qty: number
    qtyReturned: number
    uom: string
    businessDate: string | null
    vehicleNumber: string | null
    driverName: string | null
    destination: string | null
  }>
  customers: string[]
  reachedCustomers: number
  descendantCount: number
}

type BatchLinkInput = {
  id: number
  qtyConsumed: number
  fromBatch?: {
    batchNumber: string
    batchType: string
    material?: { name: string }
    location?: { name: string; code?: string }
  }
}

type SiblingBatchItem = {
  id: number
  batchNumber: string
  batchType: string
  status: string
  sortColor?: string | null
  qtyIn: number
  qtyRemaining: number
  uom: string
  locationName?: string | null
  materialName?: string | null
}

function ForwardTracePanel({
  batchNumber,
  inputs,
  siblingBatches,
}: {
  batchNumber: string
  inputs?: BatchLinkInput[]
  siblingBatches?: SiblingBatchItem[]
}) {
  const trace = useQuery({
    queryKey: ['forward-trace', batchNumber],
    queryFn: async () => {
      const { data } = await api.get(`/batches/${batchNumber}/forward-trace`)
      return data.data as ForwardTrace
    },
  })

  if (!trace.data) return null
  const t = trace.data
  const hasInputs = Boolean(inputs && inputs.length > 0)
  const hasSiblings = Boolean(siblingBatches && siblingBatches.length > 0)
  const hasDescendants = t.descendantCount > 0 || (t.sales && t.sales.length > 0)

  if (!hasDescendants && !hasInputs && !hasSiblings) return null

  return (
    <Card className="!p-4">
      <h2 className="text-base font-semibold">Linked & related batches</h2>
      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
        {t.descendantCount > 0
          ? `${t.descendantCount} next stage${t.descendantCount === 1 ? '' : 's'}`
          : 'Origin & downstream tracking'}
        {t.reachedCustomers > 0 ? ` · sold to ${t.customers.join(', ')}` : ''}
      </p>

      {hasInputs && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-faint)]">
            Came from (Source)
          </p>
          <div className="space-y-1 pl-1">
            {inputs!.map((link) => (
              <div key={link.id} className="flex flex-wrap items-center gap-1.5 text-sm">
                <Link
                  to={`/batches/${link.fromBatch?.batchNumber}`}
                  className="font-medium text-[var(--accent-strong)] hover:underline"
                >
                  {link.fromBatch?.batchNumber}
                </Link>
                <span className="text-xs text-[var(--ink-muted)]">
                  {TYPE_LABEL[link.fromBatch?.batchType || ''] || link.fromBatch?.batchType}
                  {link.fromBatch?.material?.name ? ` · ${link.fromBatch.material.name}` : ''}
                  {link.qtyConsumed ? ` · ${Number(link.qtyConsumed).toLocaleString()} kg consumed` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {hasSiblings && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-faint)]">
            Sister Lots (Same Scrap Ticket)
          </p>
          <div className="space-y-1 pl-2 max-h-48 overflow-y-auto border-l-2 border-[var(--line)]">
            {siblingBatches!.map((sib) => (
              <div key={sib.id} className="flex flex-wrap items-center gap-1.5 text-sm">
                <Link
                  to={`/batches/${sib.batchNumber}`}
                  className="font-medium text-[var(--accent-strong)] hover:underline"
                >
                  {sib.batchNumber}
                </Link>
                <span className="text-xs text-[var(--ink-muted)]">
                  {TYPE_LABEL[sib.batchType] || sib.batchType}
                  {sib.sortColor ? ` · ${colorLabel(sib.sortColor)}` : ''}
                  {sib.qtyIn ? ` · ${Number(sib.qtyIn).toLocaleString()} kg` : ''}
                  {` · ${sib.status}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 space-y-1">
        {(hasInputs || hasSiblings) && (
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-faint)]">
            Downstream Journey
          </p>
        )}
        <div className="space-y-1">
          {t.batches.map((node) => {
            const isCurrent = node.batchNumber === batchNumber
            const weight =
              node.qtyConsumed != null && node.qtyConsumed > 0
                ? node.qtyConsumed
                : (node.qtyIn != null && node.qtyIn > 0
                    ? node.qtyIn
                    : (node.qtyRemaining != null && node.qtyRemaining > 0
                        ? node.qtyRemaining
                        : (node.qtyOut != null && node.qtyOut > 0 ? node.qtyOut : null)))
            return (
              <div
                key={node.batchNumber}
                className="flex flex-wrap items-center gap-1.5 text-sm py-0.5"
                style={{ paddingLeft: `${node.depth * 14}px` }}
              >
                {node.depth > 0 && <span className="text-[var(--ink-faint)] font-mono">└</span>}
                <Link
                  to={`/batches/${node.batchNumber}`}
                  className={`font-medium hover:underline ${isCurrent ? 'font-semibold text-zinc-900' : 'text-[var(--accent-strong)]'}`}
                >
                  {node.batchNumber}
                  {isCurrent && <span className="ml-1 text-[11px] font-normal text-[var(--ink-muted)]">(this batch)</span>}
                </Link>
                <span className="text-xs text-[var(--ink-muted)]">
                  {TYPE_LABEL[node.batchType] || node.batchType}
                  {node.itemName ? ` · ${node.itemName}` : ''}
                  {weight != null ? ` · ${Number(weight).toLocaleString()} ${node.uom || 'kg'}` : ''}
                </span>
              </div>
            )
          })}
          {t.descendantCount === 0 && (!t.sales || t.sales.length === 0) && (
            <p className="text-xs text-[var(--ink-muted)] pl-1">In inventory / Not yet consumed into further stages</p>
          )}
        </div>
      </div>

      {t.sales.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-zinc-50 text-xs text-[var(--ink-faint)]">
                <th className="px-3 py-2 font-semibold">Date</th>
                <th className="px-3 py-2 font-semibold">Sale</th>
                <th className="px-3 py-2 font-semibold">Customer</th>
                <th className="px-3 py-2 font-semibold text-right">Qty</th>
              </tr>
            </thead>
            <tbody>
              {t.sales.map((sale) => (
                <tr
                  key={`${sale.saleNumber}-${sale.batchNumber}`}
                  className="border-b border-[var(--line)]"
                >
                  <td className="px-3 py-2 tabular-nums text-[var(--ink-muted)]">
                    {formatBusinessDate(sale.businessDate)}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      to={`/sales/${sale.saleNumber}`}
                      className="font-medium text-[var(--accent-strong)] hover:underline"
                    >
                      {sale.saleNumber}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{sale.customerName}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {sale.qty} {sale.uom}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function Fact({
  label,
  value,
  strong,
  compact,
}: {
  label: string
  value: string
  strong?: boolean
  compact?: boolean
}) {
  return (
    <div className={compact ? 'min-w-0' : 'min-w-0 rounded-lg bg-zinc-50 px-2.5 py-2'}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-faint)]">
        {label}
      </p>
      <p
        className={`mt-0.5 break-words text-sm ${strong ? 'font-semibold' : 'font-medium'} tabular-nums`}
      >
        {value}
      </p>
    </div>
  )
}
