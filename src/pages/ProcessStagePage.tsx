import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Loader2 } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { api } from '@/lib/api'
import { Card, Field, ErrorBanner, NairaAmountInput } from '@/components/ui'
import { PageLayout } from '@/components/PageLayout'

import { SORT_COLORS } from '@/lib/sortColors'
import { materialKindLabel } from '@/lib/materialLabels'
import { formatApiErrors, type ErrorItem } from '@/lib/errors'
import { ColorCombobox } from '@/components/ui/color-combobox'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Button } from '@/components/ui/button'
import { ProcessingWalletPayBox } from '@/components/ProcessingWalletPayBox'
import { MaintenancePhotoPicker } from '@/components/MaintenanceLogExtras'
import type { PhotoMeta } from '@/lib/photoLocation'
import {
  StoreBatchLabelModal,
  type StoreLabelData,
} from '@/components/StoreBatchLabelModal'
import { useOperators } from '@/lib/useOperators'
import { cn } from '@/lib/utils'
import { CrushSessionStartPage } from '@/pages/CrushSessionPage'

export const STAGE_META: Record<
  string,
  {
    title: string
    eyebrow: string
    queueTitle: string
    emptyHint: string
    showWashFields?: boolean
    showDryFields?: boolean
    showMachine?: boolean
    showTeam?: boolean
    showOperator?: boolean
    operatorLabel?: string
    machineLabel?: string
    showDowntime?: boolean
    showLabourCost?: boolean
    labourHourly?: boolean
    labourPerKg?: boolean
    showEnergyCost?: boolean
    showLoadingCost?: boolean
    showTransportCost?: boolean
    showOtherCost?: boolean
  }
> = {
  sorting: {
    title: 'Sorting',
    eyebrow: 'Recycling stage',
    queueTitle: 'Scrap tickets waiting to sort',
    emptyHint: 'No scrap tickets waiting. Buy raw scrap first.',
    showTeam: true,
    showOperator: false,
    operatorLabel: 'Sorting Lead',
    showDowntime: false,
    showLabourCost: true,
    showEnergyCost: true,
  },
  crushing: {
    title: 'Crushing',
    eyebrow: 'Recycling stage',
    queueTitle: 'Sorted lots waiting to crush',
    emptyHint: 'No sorted lots waiting. Finish sorting first.',
    showMachine: true,
    machineLabel: 'Crusher Machine',
    showTeam: false,
    showOperator: true,
    operatorLabel: 'Crusher Operator',
    showDowntime: false,
    showLabourCost: true,
    labourPerKg: true,
    showEnergyCost: false,
    showLoadingCost: true,
    showTransportCost: true,
    showOtherCost: true,
  },
  washing: {
    title: 'Washing',
    eyebrow: 'Recycling stage',
    queueTitle: 'Crushed lots waiting to wash',
    emptyHint:
      'No crushed lots waiting. Crush kg on a batch first, or wash leftover crushed kg on the same batch.',
    showWashFields: true,
    showMachine: true,
    showTeam: false,
    showOperator: true,
    operatorLabel: 'Washer Operator',
    machineLabel: 'Washing Machine',
    showDowntime: true,
    showLabourCost: true,
    labourPerKg: true,
    showEnergyCost: false,
  },
  // Drying removed from floor workflow — kept commented for reference.
  // drying: {
  //   title: 'Drying',
  //   eyebrow: 'Recycling stage',
  //   queueTitle: 'Washed lots waiting to dry',
  //   emptyHint: 'No washed lots waiting. Finish washing first.',
  //   showDryFields: true,
  //   showMachine: false,
  //   showTeam: false,
  //   showOperator: true,
  //   operatorLabel: 'Drying Attendant',
  //   showDowntime: false,
  //   showLabourCost: true,
  //   labourPerKg: true,
  //   showEnergyCost: false,
  // },
  drying: {
    title: 'Drying (retired)',
    eyebrow: 'Retired stage',
    queueTitle: 'Drying is no longer used',
    emptyHint: 'Drying has been removed. Wash into Recycle store, then transfer to Material store.',
    showDryFields: false,
    showMachine: false,
    showTeam: false,
    showOperator: false,
    showDowntime: false,
    showLabourCost: false,
    showEnergyCost: false,
  },
  recrushing: {
    title: 'Re-crushing',
    eyebrow: 'Recycling stage',
    queueTitle: 'Washed lots waiting to re-crush',
    emptyHint: 'No washed lots waiting. Finish washing first.',
    showMachine: false,
    showTeam: false,
    showOperator: true,
    operatorLabel: 'Re-crush Operator',
    showDowntime: false,
    showLabourCost: true,
    labourHourly: false,
    labourPerKg: true,
    showEnergyCost: false,
  },
  recycling: {
    title: 'Recycling',
    eyebrow: 'Pelletizing & Granulation',
    queueTitle: 'Washed lots waiting for recycling',
    emptyHint: 'No washed kg waiting. Wash crushed kg on the same batch first.',
    showMachine: true,
    machineLabel: 'Pelletizer / Recycling Machine',
    showTeam: false,
    showOperator: true,
    operatorLabel: 'Recycling Lead',
    showDowntime: true,
    showLabourCost: true,
    showEnergyCost: true,
  },
}

export type FormValues = {
  inputBatchNumber: string
  qtyInput: string
  qtyUsable: string
  qtyReject: string
  qtyWaste: string
  machineName: string
  operatorName: string
  teamName: string
  labourCost: string
  labourRatePerKg?: string
  labourHours?: string
  labourRatePerHour?: string
  energyCost: string
  loadingCost: string
  transportCost: string
  otherCost: string
  waterQty: string
  chemicalCost: string
  detergentCost: string
  moistureReading: string
  downtimeMinutes: string
  downtimeReason: string
  notes: string
  secondGradeKg?: string
  secondGradePricePerKg?: string
}

export type InputBatch = {
  id: number
  batchNumber: string
  batchType: string
  qtyRemaining: number | string
  /** Server-computed kg the save path will accept. */
  availableKg?: number | string | null
  qtyIn?: number | string
  uom: string
  sortColor?: string | null
  businessDate?: string | null
  createdAt?: string
  material?: { name: string }
  location?: { name: string }
  inboundForm?: string | null
  materialKind?: string | null
  scrapReceipt?: { inboundForm?: string | null } | null
  effectiveCostPerKg?: number | null
  pricePerKg?: number | null
  colorItems?: Array<{
    id: number
    batchId?: number
    color: string
    qtyCrushed: number
    /** Server-computed kg still available for this colour. */
    qtyAvailable?: number | string | null
    qtyWashed?: number | null
    qtyWashWaste?: number | null
    qtyDried?: number | null
    qtyDryWaste?: number | null
    status?: string
  }>
}

export type ColorLine = { color: string; qtyKg: number }
export type LotLine = {
  id?: number
  batchNumber?: string
  color: string | null
  qtyIn: number
  qtyUsable: string
  /** Washing only: waste kg booked against this colour. */
  qtyWaste: string
  /** Washing only (when sieving is enabled): per-colour method. */
  method?: 'WASHING' | 'SIEVING'
}

export function colorName(code?: string | null) {
  if (!code) return '—'
  return SORT_COLORS.find((c) => c.code === code)?.name || code
}

export function formatBusinessDate(raw?: string | null) {
  if (!raw) return null
  const s = String(raw).trim()
  let date: Date | null = null
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    date = new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
  } else if (/^\d{6}$/.test(s)) {
    const yy = Number(s.slice(0, 2))
    const mm = Number(s.slice(2, 4))
    const dd = Number(s.slice(4, 6))
    if (yy && mm && dd) date = new Date(2000 + yy, mm - 1, dd)
  }
  if (!date || Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatCreatedAt(raw?: string) {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function qtyLabel(value: string | number | undefined, uom: string) {
  if (value == null || value === '') return '—'
  return `${Number(value).toLocaleString()} ${uom || 'kg'}`
}

const emptyForm = (batchNumber = ''): FormValues => ({
  inputBatchNumber: batchNumber,
  qtyInput: '',
  qtyUsable: '',
  qtyReject: '0',
  qtyWaste: '0',
  machineName: '',
  operatorName: '',
  teamName: '',
  labourCost: '0',
  labourRatePerKg: '',
  labourHours: '',
  labourRatePerHour: '',
  energyCost: '0',
  loadingCost: '0',
  transportCost: '0',
  otherCost: '0',
  waterQty: '0',
  chemicalCost: '0',
  detergentCost: '0',
  moistureReading: '',
  downtimeMinutes: '0',
  downtimeReason: '',
  notes: '',
  secondGradeKg: '',
  secondGradePricePerKg: '',
})

export function ProcessStageForm({
  stage = 'sorting',
  presetBatchNumber = '',
}: {
  stage?: string
  presetBatchNumber?: string
  compact?: boolean
}) {
  const isSorting = stage === 'sorting'
  const isWashing = stage === 'washing'
  const authUser = useAuthStore((s) => s.user)
  const sievingEnabled = Boolean(authUser?.organization?.enableSieving)
  const skipRecycleTransfer = Boolean(authUser?.organization?.skipRecycleTransfer)
  const enableTeams = Boolean(authUser?.organization?.enableTeams)
  const [assignMode, setAssignMode] = useState<'operators' | 'team'>('operators')
  const [selectedOperators, setSelectedOperators] = useState<string[]>([])
  const teamsQuery = useQuery({
    queryKey: ['operator-teams-picker'],
    enabled: enableTeams,
    queryFn: async () => {
      const { data } = await api.get('/labour/employees', { params: { activeOnly: 'true' } })
      return (Array.isArray(data?.teams) ? data.teams : []) as Array<{ id: number; name: string; color?: string | null }>
    },
  })
  const teamOptions = (teamsQuery.data || []).map((t) => ({ value: t.name, label: t.name }))
  const secondGradeEnabled = authUser?.organization?.enableSecondGrade !== false
  const bulkEnabled = false
  const [washMethod, setWashMethod] = useState<'WASHING' | 'SIEVING'>('WASHING')
  const [sievingLabourRatePerKg, setSievingLabourRatePerKg] = useState('')
  const [bulkMode, setBulkMode] = useState(false)
  const [bulkSelected, setBulkSelected] = useState<Record<number, string>>({})
  const [bulkOutputKg, setBulkOutputKg] = useState('')
  const [bulkLabourCost, setBulkLabourCost] = useState('')
  const [bulkOtherCost, setBulkOtherCost] = useState('')
  const [bulkNotes, setBulkNotes] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkError, setBulkError] = useState('')
  const isCrushing = stage === 'crushing'
  const isDrying = stage === 'drying'
  const isRecrushing = stage === 'recrushing'
  const isRecycling = stage === 'recycling'
  /** Crushing / washing / drying single-lot: weigh after stage. */
  const showsMeasuredOut = isCrushing || isWashing || isDrying
  const showsWaste = isSorting || isRecycling
  /** Washing, drying, re-crushing, recycling: enter usable kg per colour on the selected lot */
  const isMultiLotStage = isWashing || isDrying || isRecrushing || isRecycling
  const meta = STAGE_META[stage] || STAGE_META.sorting
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const [activeBatch, setActiveBatch] = useState<string | null>(
    () => presetBatchNumber || searchParams.get('batch') || null,
  )
  const [serverErrors, setServerErrors] = useState<ErrorItem[]>([])
  const [warning, setWarning] = useState<{
    yieldPercent: number
    destination?: 'recycling' | 'recrushing' | 'production' | 'recycle' | 'material'
  } | null>(null)
  const [submitAction, setSubmitAction] = useState<string | null>(null)
  const [colorLines, setColorLines] = useState<ColorLine[]>([])
  const [lotLines, setLotLines] = useState<LotLine[]>([])
  const [pickColor, setPickColor] = useState('')
  const [pickKg, setPickKg] = useState('')
  const [colorError, setColorError] = useState('')
  const walletEnabled = authUser?.organization?.enableWallet !== false
  const [payFromProcessingWallet, setPayFromProcessingWallet] = useState(walletEnabled)
  const [editingColor, setEditingColor] = useState<string | null>(null)
  const [editingKg, setEditingKg] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [photoMeta, setPhotoMeta] = useState<PhotoMeta[]>([])
  const [storeLabel, setStoreLabel] = useState<StoreLabelData | null>(null)

  const staff = useOperators(STAGE_META[stage]?.showOperator !== false)

  const machines = useQuery({
    queryKey: ['machines'],
    queryFn: async () => {
      const { data } = await api.get('/machines')
      return data.data as Array<{ id: number; name: string; code?: string; machineType?: string }>
    },
    enabled: Boolean(STAGE_META[stage]?.showMachine),
  })

  const transferredBatch = isRecycling ? searchParams.get('batch') : null
  const inputs = useQuery({
    queryKey: ['process-inputs', stage, transferredBatch || 'all'],
    queryFn: async () => {
      const { data } = await api.get(`/process/${stage}/inputs`)
      const list = (data.data || []) as InputBatch[]
      return transferredBatch ? list.filter((b) => b.batchNumber === transferredBatch) : list
    },
  })

  // Fetch batch cost data when a batch is selected (for price/kg stat)
  const batchDetail = useQuery({
    queryKey: ['batch-detail-cost', activeBatch],
    queryFn: async () => {
      if (!activeBatch) return null
      const { data } = await api.get(`/batches/${activeBatch}`)
      const receipt = data?.data?.scrapReceipt
      return {
        pricePerKg: receipt?.pricePerKg ?? null,
        effectiveCostPerKg: receipt
          ? Number(
              (
                ((receipt.purchaseCost ?? 0) +
                  (receipt.transportCost ?? 0) +
                  (receipt.loadingCost ?? 0) +
                  (receipt.unloadingCost ?? 0) +
                  (receipt.scaleCost ?? 0) +
                  (receipt.netBagCost ?? 0) +
                  (receipt.sortingCost ?? 0) +
                  (receipt.supervisorCost ?? 0) +
                  (receipt.otherCost ?? 0)) /
                (receipt.netWeight || 1)
              ).toFixed(2),
            )
          : null,
        accumulatedTotal: Number(data?.costSummary?.accumulatedTotal || 0),
        costPerKg: data?.costSummary?.costPerKg ?? data?.summary?.costPerKg ?? null,
      }
    },
    enabled: Boolean(activeBatch && (isCrushing || isSorting || isWashing)),
    staleTime: 60_000,
  })

  const staffOptions = useMemo(() => {
    const list = Array.isArray(staff.data)
      ? staff.data
      : Array.isArray((staff.data as any)?.rows)
        ? (staff.data as any).rows
        : Array.isArray((staff.data as any)?.data)
          ? (staff.data as any).data
          : []
    return list.map((e: any) => {
      const name =
        `${e.firstname || ''} ${e.lastname || ''}`.trim() ||
        e.employeeCode ||
        `Staff ${e.id}`
      return {
        value: name,
        label: name,
        sublabel: e.employeeCode ? `Code: ${e.employeeCode}` : undefined,
      }
    })
  }, [staff.data])

  const machineOptions = useMemo(() => {
    const list = machines.data || []
    const filtered = list.filter((m) => {
      const type = (m.machineType || '').toUpperCase().trim()
      const name = (m.name || '').toUpperCase().trim()
      const code = (m.code || '').toUpperCase().trim()
      const combined = `${type} ${name} ${code}`

      if (isWashing) {
        return type === 'WASHER' || combined.includes('WASH')
      }
      if (isCrushing) {
        // Crushing: primary crushers
        return (
          type === 'CRUSHER' ||
          combined.includes('CRUSHER') ||
          (combined.includes('CRUSH') && !combined.includes('RECRUSH'))
        )
      }
      if (isRecrushing) {
        // Re-crushing: re-crushers or crushers
        return (
          type === 'RECRUSHER' ||
          type === 'CRUSHER' ||
          combined.includes('RECRUSH') ||
          combined.includes('CRUSH')
        )
      }
      if (isDrying) {
        return type === 'DRYER' || combined.includes('DRY')
      }
      if (isRecycling) {
        return (
          type === 'RECYCLING' ||
          type === 'EXTRUDER' ||
          combined.includes('RECYCL') ||
          combined.includes('PELLET') ||
          combined.includes('EXTRUD')
        )
      }
      return true
    })

    // If machines matching this specific activity exist, show them;
    // Otherwise fallback to showing all active machines (excluding pure PRODUCTION machines if non-production machines exist, else all).
    const finalMachines =
      filtered.length > 0
        ? filtered
        : list.filter((m) => (m.machineType || '').toUpperCase() !== 'PRODUCTION').length > 0
          ? list.filter((m) => (m.machineType || '').toUpperCase() !== 'PRODUCTION')
          : list

    return finalMachines.map((m) => ({
      value: m.name,
      label: m.name,
      sublabel: [m.code ? `Code: ${m.code}` : '', m.machineType ? `Type: ${m.machineType}` : '']
        .filter(Boolean)
        .join(' · ') || undefined,
    }))
  }, [machines.data, isWashing, isCrushing, isRecrushing, isDrying, isRecycling])

  const batchOptions = useMemo(() => {
    return (inputs.data || []).map((b) => {
      const dateStr = formatBusinessDate(b.businessDate) || formatCreatedAt(b.createdAt)
      const kind =
        b.materialKind ||
        materialKindLabel({
          inboundForm: b.inboundForm || b.scrapReceipt?.inboundForm,
          batchType: b.batchType,
          materialName: b.material?.name,
        })
      const available = b.availableKg != null ? b.availableKg : b.qtyRemaining
      return {
        value: b.batchNumber,
        label: `${dateStr ? `${dateStr} · ` : ''}${b.batchNumber} - ${colorName(b.sortColor)} (${qtyLabel(available, b.uom)})`,
        sublabel: kind,
      }
    })
  }, [inputs.data])

  const { register, handleSubmit, watch, setValue, formState, reset } = useForm<FormValues>({
    defaultValues: emptyForm(activeBatch || ''),
  })

  // Reset when stage changes; keep ?batch= if present.
  useEffect(() => {
    const fromUrl = searchParams.get('batch') || presetBatchNumber || null
    setActiveBatch(fromUrl)
    setServerErrors([])
    setWarning(null)
    setColorLines([])
    setLotLines([])
    setPickColor('')
    setPickKg('')
    setColorError('')
    setEditingColor(null)
    setEditingKg('')
    setPhotos([])
    setPhotoMeta([])
    setStoreLabel(null)
    reset(emptyForm(fromUrl || ''))
  }, [stage, presetBatchNumber, reset]) // eslint-disable-line react-hooks/exhaustive-deps

  const selected = inputs.data?.find((b) => b.batchNumber === activeBatch)

  // Washing & Drying: load colors for the selected batch into lotLines
  useEffect(() => {
    if (!isMultiLotStage) return
    if (!selected) {
      setLotLines([])
      return
    }
    if (selected.colorItems && selected.colorItems.length > 0) {
      const lines = selected.colorItems
        .map((item) => {
          // The inputs endpoint is the only balance source. The page shows
          // qtyAvailable as-is so save validation cannot disagree.
          const qtyIn = Number(
            item.qtyAvailable ??
              (isRecycling ? (item.qtyDried ?? item.qtyWashed ?? item.qtyCrushed ?? 0) : 0),
          )
          return {
            id: item.id,
            batchNumber: selected.batchNumber,
            color: item.color,
            qtyIn,
            qtyUsable: '',
            qtyWaste: '',
          }
        })
        .filter((line) => !(isWashing || isRecrushing || isRecycling) || line.qtyIn > 0.001)
      setLotLines(lines)
    } else {
      setLotLines([
        {
          id: undefined,
          batchNumber: selected.batchNumber,
          color: selected.sortColor || null,
          qtyIn: Number(selected.availableKg ?? selected.qtyRemaining ?? 0),
          qtyUsable: '',
          qtyWaste: '',
        },
      ])
    }
  }, [isMultiLotStage, isWashing, isDrying, isRecrushing, isRecycling, selected])

  const openBatch = (batchNumber: string) => {
    setActiveBatch(batchNumber)
    setServerErrors([])
    setWarning(null)
    setColorLines([])
    setPickColor('')
    setPickKg('')
    setColorError('')
    setPhotos([])
    setPhotoMeta([])
    reset(emptyForm(batchNumber))
    setSearchParams({ batch: batchNumber }, { replace: true })
  }

  const backToQueue = () => {
    navigate(`/process/${stage}`)
  }

  useEffect(() => {
    if (selected && activeBatch) {
      setValue('inputBatchNumber', selected.batchNumber)
      const shownKg = selected.availableKg != null ? selected.availableKg : selected.qtyRemaining
      setValue('qtyInput', String(shownKg))
      // Crushing (non-split) may start from remaining; multi-lot stages leave measured empty.
      if (isCrushing && !isMultiLotStage) {
        setValue('qtyUsable', String(shownKg))
      } else if (showsMeasuredOut && !isMultiLotStage) {
        setValue('qtyUsable', '')
      }
    }
  }, [selected, activeBatch, setValue, showsMeasuredOut, isCrushing, isMultiLotStage])

  const isSplittingCrush =
    isCrushing &&
    (selected?.batchType === 'SCRAP' || colorLines.length > 0 || !selected?.sortColor)
  const isColorAllocation = isSorting || isSplittingCrush

  const lotTotalIn = useMemo(
    () => +lotLines.reduce((sum, line) => sum + line.qtyIn, 0).toFixed(3),
    [lotLines],
  )
  const lotTotalUsable = useMemo(
    () => +lotLines.reduce((sum, line) => sum + Number(line.qtyUsable || 0), 0).toFixed(3),
    [lotLines],
  )
  const secondGradeKg = isWashing && secondGradeEnabled ? Number(watch('secondGradeKg') || 0) : 0
  const secondGradePricePerKg = isWashing && secondGradeEnabled ? Number(watch('secondGradePricePerKg') || 0) : 0
  const secondGradeValue = +(secondGradeKg * secondGradePricePerKg).toFixed(2)
  // If second-grade kg is entered, a price per kg is required.
  const secondGradeMissingPrice =
    isWashing && secondGradeKg > 0.001 && !(secondGradePricePerKg > 0)
  // Washing / re-crushing: optional waste; unentered colours stay for later.
  const isPartialLotStage = isWashing || isRecrushing || isRecycling
  // Run-level waste field (not tied to a colour).
  const stageGlobalWaste = isPartialLotStage
    ? Math.max(0, +Number(watch('qtyWaste') || 0).toFixed(3))
    : 0
  // Waste booked per colour on the washing page.
  const colourWasteTotal = isWashing
    ? +lotLines
        .reduce((sum, line) => sum + Number(line.qtyWaste || 0), 0)
        .toFixed(3)
    : 0
  const stageOptionalWaste = isPartialLotStage
    ? +(stageGlobalWaste + colourWasteTotal).toFixed(3)
    : 0

  /** One click: usable stays as entered, everything left becomes waste. */
  const wasteAllRemaining = () => {
    setLotLines((prev) =>
      prev.map((line) => {
        const rest = Math.max(
          0,
          +(line.qtyIn - Number(line.qtyUsable || 0)).toFixed(3),
        )
        return { ...line, qtyWaste: rest > 0 ? String(rest) : '' }
      }),
    )
    setValue('qtyWaste', '0')
    // Everything left is waste, so nothing is left for second grade either.
    setValue('secondGradeKg', '')
  }

  const clearColourWaste = () => {
    setLotLines((prev) => prev.map((line) => ({ ...line, qtyWaste: '' })))
  }
  const stageConsumed = isPartialLotStage
    ? +(lotTotalUsable + stageOptionalWaste + secondGradeKg).toFixed(3)
    : 0
  const stageRemainingLater = isPartialLotStage
    ? Math.max(0, +(lotTotalIn - stageConsumed).toFixed(3))
    : 0
  const lotTotalWaste = useMemo(() => {
    if (isPartialLotStage) return stageOptionalWaste
    const leftover = +lotLines
      .reduce((sum, line) => {
        const usable = Number(line.qtyUsable || 0)
        if (!(usable > 0)) return sum
        return sum + Math.max(0, line.qtyIn - usable)
      }, 0)
      .toFixed(3)
    return leftover
  }, [lotLines, isPartialLotStage, stageOptionalWaste])
  const lotOverIn =
    lotLines.some(
      (line) =>
        Number(line.qtyUsable || 0) + (isWashing ? Number(line.qtyWaste || 0) : 0) - line.qtyIn >
        0.001,
    ) ||
    (isPartialLotStage && stageConsumed - lotTotalIn > 0.001)
  // Partial stages: colours with usable this run, OR (washing) waste booked.
  const lotMissingUsable = isPartialLotStage
    ? !lotLines.some((line) => Number(line.qtyUsable || 0) > 0) &&
      !(isWashing && stageOptionalWaste > 0.001) &&
      !(isWashing && secondGradeKg > 0.001)
    : lotLines.some((line) => !(Number(line.qtyUsable || 0) > 0))

  const qtyInput = isMultiLotStage ? lotTotalIn : Number(watch('qtyInput') || 0)
  const qtyWaste = Number(watch('qtyWaste') || 0)
  const colorUsable = useMemo(
    () => +colorLines.reduce((sum, line) => sum + line.qtyKg, 0).toFixed(3),
    [colorLines],
  )
  const qtyUsable = isMultiLotStage
    ? lotTotalUsable
    : isColorAllocation
      ? colorUsable
      : Number(watch('qtyUsable') || 0)

  // Crushing: waste is optional and entered; unallocated kg stays on the scrap lot.
  // Sorting: unallocated remainder is still treated as reject/waste.
  const crushOptionalWaste =
    isCrushing && isColorAllocation ? Math.max(0, +qtyWaste.toFixed(3)) : 0
  const crushConsumed =
    isCrushing && isColorAllocation
      ? +(colorUsable + crushOptionalWaste).toFixed(3)
      : 0

  const qtyReject =
    isCrushing && isColorAllocation
      ? crushOptionalWaste
      : isColorAllocation
        ? Math.max(0, +(qtyInput - colorUsable).toFixed(3))
        : showsWaste
          ? Math.max(0, +(qtyInput - qtyUsable - qtyWaste).toFixed(3))
          : 0
  const measuredShrink = showsMeasuredOut
    ? Math.max(0, +(qtyInput - qtyUsable).toFixed(3))
    : 0
  const measuredOverIn =
    (showsMeasuredOut && !isColorAllocation && !isMultiLotStage && qtyUsable > 0 && qtyUsable - qtyInput > 0.001) ||
    (isMultiLotStage && lotOverIn)

  useEffect(() => {
    setValue('qtyReject', String(qtyReject))
  }, [qtyReject, setValue])

  const colorRoomLeft = useMemo(() => {
    if (isCrushing && isColorAllocation) {
      return Math.max(0, +(qtyInput - colorUsable - crushOptionalWaste).toFixed(3))
    }
    return Math.max(0, +(qtyInput - colorUsable).toFixed(3))
  }, [qtyInput, colorUsable, isCrushing, isColorAllocation, crushOptionalWaste])
  const colorsOverLot =
    isCrushing && isColorAllocation
      ? crushConsumed - qtyInput > 0.001
      : colorUsable - qtyInput > 0.001
  const yieldPercent = useMemo(() => {
    if (isCrushing && isColorAllocation) {
      return crushConsumed > 0 ? +((colorUsable / crushConsumed) * 100).toFixed(2) : 0
    }
    if (isPartialLotStage) {
      const accounted = +(lotTotalUsable + secondGradeKg).toFixed(3)
      return stageConsumed > 0 ? +((accounted / stageConsumed) * 100).toFixed(2) : 0
    }
    return qtyInput > 0 ? +((qtyUsable / qtyInput) * 100).toFixed(2) : 0
  }, [
    isCrushing,
    isColorAllocation,
    isPartialLotStage,
    crushConsumed,
    colorUsable,
    stageConsumed,
    lotTotalUsable,
    secondGradeKg,
    qtyInput,
    qtyUsable,
  ])

  const validateColorAdd = (color: string, kgStr: string): string | null => {
    if (!color) {
      return 'Please select a colour first.'
    }
    const kg = Number(kgStr)
    if (!kgStr.trim() || isNaN(kg) || kg <= 0) {
      return 'Please enter a valid weight in kg (greater than 0).'
    }
    if (kg > colorRoomLeft + 0.0001) {
      return `Cannot allocate ${kg.toFixed(3)} kg. Only ${colorRoomLeft.toFixed(3)} kg remaining in this lot.`
    }
    return null
  }

  const addColorLine = () => {
    const err = validateColorAdd(pickColor, pickKg)
    if (err) {
      setColorError(err)
      return
    }
    setColorError('')
    const kg = Number(pickKg)
    if (colorLines.some((l) => l.color === pickColor)) {
      setColorLines((prev) =>
        prev.map((l) => (l.color === pickColor ? { ...l, qtyKg: +(l.qtyKg + kg).toFixed(3) } : l)),
      )
    } else {
      setColorLines((prev) => [...prev, { color: pickColor, qtyKg: +kg.toFixed(3) }])
    }
    setPickColor('')
    setPickKg('')
  }

  const saveEditColorLine = (color: string) => {
    const kg = Number(editingKg)
    if (!editingKg.trim() || isNaN(kg) || kg <= 0) {
      setColorError('Please enter a valid weight in kg.')
      return
    }
    const otherLinesSum = colorLines
      .filter((l) => l.color !== color)
      .reduce((sum, l) => sum + l.qtyKg, 0)
    const reservedWaste = isCrushing && isColorAllocation ? crushOptionalWaste : 0
    const maxAllowed = +(qtyInput - otherLinesSum - reservedWaste).toFixed(3)
    if (kg > maxAllowed + 0.0001) {
      setColorError(`Cannot set ${kg.toFixed(3)} kg. Maximum available for this colour is ${maxAllowed.toFixed(3)} kg.`)
      return
    }
    setColorError('')
    setColorLines((prev) =>
      prev.map((l) => (l.color === color ? { ...l, qtyKg: +kg.toFixed(3) } : l)),
    )
    setEditingColor(null)
    setEditingKg('')
  }

  const removeColorLine = (color: string) => {
    setColorError('')
    setColorLines((prev) => prev.filter((line) => line.color !== color))
  }

  const submitPayload = async (
    values: FormValues,
    confirmUnusualYield = false,
    destination?: 'recycling' | 'recrushing' | 'production' | 'recycle' | 'material',
  ) => {
    setServerErrors([])
    setWarning(null)
    setSubmitAction(destination || 'save')

    if (isColorAllocation) {
      if (!colorLines.length) {
        setServerErrors([
          {
            label: 'Colours',
            message: 'Add at least one colour with kg. Each colour becomes its own BAT- lot for washing.',
          },
        ])
        setSubmitAction(null)
        return
      }
      if (colorsOverLot) {
        const overBy =
          isCrushing && isColorAllocation
            ? +(crushConsumed - qtyInput).toFixed(3)
            : +(colorUsable - qtyInput).toFixed(3)
        setServerErrors([
          {
            label: isCrushing && isColorAllocation ? 'Colours / waste' : 'Colours',
            message:
              isCrushing && isColorAllocation
                ? `Colours (${colorUsable} kg) + waste (${crushOptionalWaste} kg) = ${crushConsumed} kg, but the lot is only ${qtyInput} kg (over by ${overBy} kg).`
                : `Colour total is ${colorUsable} kg but the input batch is only ${qtyInput} kg (over by ${overBy} kg).`,
          },
        ])
        setSubmitAction(null)
        return
      }
      if (!values.inputBatchNumber) {
        setServerErrors([
          { label: 'Input batch', message: 'Select the batch you are processing.' },
        ])
        setSubmitAction(null)
        return
      }
    }

    if (secondGradeMissingPrice) {
      setServerErrors([
        {
          label: 'Second grade',
          message: 'Second grade kg is entered — enter its price per kg before saving.',
        },
      ])
      setSubmitAction(null)
      return
    }

    if (isMultiLotStage) {
      if (!lotLines.length) {
        setServerErrors([
          {
            label: 'Colours',
            message: meta.emptyHint || `No colour lots waiting for ${meta.title.toLowerCase()}.`,
          },
        ])
        setSubmitAction(null)
        return
      }
      if (lotMissingUsable) {
        setServerErrors([
          {
            label: isWashing ? 'Usable / waste' : 'Usable',
            message: isWashing
              ? 'Enter usable kg for at least one colour, or enter waste kg for a waste-only wash. Leave other colours blank for later.'
              : isPartialLotStage
                ? `Enter usable kg for at least one colour this ${meta.title.toLowerCase()} run. Leave the rest blank for later.`
                : `Enter usable kg after ${meta.title.toLowerCase()} for every colour.`,
          },
        ])
        setSubmitAction(null)
        return
      }
      if (
        lotLines.some(
          (line) =>
            Number(line.qtyUsable || 0) +
              (isWashing ? Number(line.qtyWaste || 0) : 0) -
              line.qtyIn >
            0.001,
        )
      ) {
        setServerErrors([
          {
            label: 'Usable',
            message:
              'Usable + waste cannot be more than the available kg for any colour. Use the available shown for that colour.',
          },
        ])
        setSubmitAction(null)
        return
      }
      if (isPartialLotStage && stageConsumed - lotTotalIn > 0.001) {
        setServerErrors([
          {
            label: 'Colours / waste',
            message: isWashing
              ? `Usable (${lotTotalUsable} kg) + waste (${stageOptionalWaste} kg) + second grade (${secondGradeKg} kg) = ${stageConsumed} kg, but only ${lotTotalIn} kg is available.`
              : `Usable (${lotTotalUsable} kg) + waste (${stageOptionalWaste} kg) = ${stageConsumed} kg, but only ${lotTotalIn} kg is available.`,
          },
        ])
        setSubmitAction(null)
        return
      }
    } else if (showsMeasuredOut && !isColorAllocation) {
      const measured = Number(values.qtyUsable)
      const inbound = Number(values.qtyInput)
      const measuredLabel = isCrushing
        ? 'Measured after crushing'
        : isRecrushing
          ? 'Measured after re-crushing'
          : 'Measured after drying'
      if (!(measured > 0)) {
        setServerErrors([
          {
            label: measuredLabel,
            message: `Enter the measured kg after ${meta.title.toLowerCase()}.`,
          },
        ])
        setSubmitAction(null)
        return
      }
      if (measured - inbound > 0.001) {
        setServerErrors([
          {
            label: measuredLabel,
            message: `Measured (${measured} kg) cannot be more than qty in (${inbound} kg).`,
          },
        ])
        setSubmitAction(null)
        return
      }
    }

    try {
      const isSplitting = isColorAllocation && colorLines.length > 0
      const labourRateKgVal = Number(values.labourRatePerKg || 0)
      const sievingRateKgVal = isWashing && sievingEnabled ? Number(sievingLabourRatePerKg || 0) : 0
      const washedUsableKg = isWashing && sievingEnabled
        ? +lotLines
            .filter((l) => (l.method || 'WASHING') === 'WASHING')
            .reduce((s, l) => s + Number(l.qtyUsable || 0), 0)
            .toFixed(3) + secondGradeKg
        : 0
      const sievedUsableKg = isWashing && sievingEnabled
        ? +lotLines
            .filter((l) => l.method === 'SIEVING')
            .reduce((s, l) => s + Number(l.qtyUsable || 0), 0)
            .toFixed(3)
        : 0
      const relevantKg = isMultiLotStage
        ? lotTotalUsable + (isWashing ? secondGradeKg : 0)
        : isSplitting
          ? colorUsable
          : Number(values.qtyUsable) || Number(values.qtyInput) || 0
      const labourHoursVal = Number(values.labourHours || 0)
      const labourRateVal = Number(values.labourRatePerHour || 0)
      const washingLabourTotal =
        isWashing && sievingEnabled ? +(labourRateKgVal * washedUsableKg).toFixed(2) : 0
      const sievingLabourTotal =
        isWashing && sievingEnabled ? +(sievingRateKgVal * sievedUsableKg).toFixed(2) : 0
      const calculatedLabour =
        isWashing && sievingEnabled
          ? +(washingLabourTotal + sievingLabourTotal).toFixed(2)
          : meta.labourPerKg && labourRateKgVal > 0
          ? +(labourRateKgVal * relevantKg).toFixed(2)
          : meta.labourHourly && labourHoursVal > 0 && labourRateVal > 0
          ? +(labourHoursVal * labourRateVal).toFixed(2)
          : Number(values.labourCost || 0)
      const activeRunMethod =
        isWashing && sievingEnabled
          ? sievedUsableKg > 0 && washedUsableKg === 0
            ? 'SIEVING'
            : 'WASHING'
          : undefined

      const { data } = await api.post(`/process/${stage}`, {
        ...values,
        ...(activeRunMethod ? { method: activeRunMethod } : {}),
        ...(isWashing && sievingEnabled
          ? {
              washingLabourRatePerKg: labourRateKgVal > 0 ? labourRateKgVal : undefined,
              sievingLabourRatePerKg: sievingRateKgVal > 0 ? sievingRateKgVal : undefined,
              washingLabourCost: washingLabourTotal,
              sievingLabourCost: sievingLabourTotal,
            }
          : {}),
        inputBatchNumber:
          activeBatch || selected?.batchNumber || lotLines[0]?.batchNumber || values.inputBatchNumber,
        qtyInput: isMultiLotStage ? lotTotalIn : Number(values.qtyInput),
        qtyUsable: isMultiLotStage
          ? lotTotalUsable
          : isSplitting
            ? colorUsable
            : Number(values.qtyUsable),
        qtyReject: isMultiLotStage
          ? lotTotalWaste
          : isCrushing && isSplitting
            ? crushOptionalWaste
            : showsWaste
              ? qtyReject
              : 0,
        qtyWaste:
          isCrushing && isSplitting
            ? crushOptionalWaste
            : isPartialLotStage
              ? // Run-level waste only; per-colour waste travels on each line.
                stageGlobalWaste
              : 0,
        qtySecondGrade: isWashing ? secondGradeKg : 0,
        secondGradePricePerKg: isWashing ? secondGradePricePerKg : 0,
        colorLines: isSplitting ? colorLines : undefined,
        colorUpdates: isMultiLotStage
          ? (isPartialLotStage
              ? lotLines.filter(
                  (line) =>
                    Number(line.qtyUsable || 0) > 0 ||
                    (isWashing && Number(line.qtyWaste || 0) > 0),
                )
              : lotLines
            ).map((line) => ({
              id: line.id,
              color: line.color,
              qtyInput: line.qtyIn,
              qtyUsable: Number(line.qtyUsable || 0),
              ...(isWashing || isRecycling ? { qtyWaste: Number(line.qtyWaste || 0) } : {}),
              ...(isWashing && sievingEnabled ? { method: line.method || 'WASHING' } : {}),
            }))
          : undefined,
        lots: isMultiLotStage
          ? (isPartialLotStage
              ? lotLines.filter(
                  (line) =>
                    Number(line.qtyUsable || 0) > 0 ||
                    (isWashing && Number(line.qtyWaste || 0) > 0),
                )
              : lotLines
            ).map((line) => ({
              id: line.id,
              inputBatchNumber:
                activeBatch || selected?.batchNumber || line.batchNumber,
              color: line.color,
              qtyInput: line.qtyIn,
              qtyUsable: Number(line.qtyUsable || 0),
              ...(isWashing || isRecycling ? { qtyWaste: Number(line.qtyWaste || 0) } : {}),
              ...(isWashing && sievingEnabled ? { method: line.method || 'WASHING' } : {}),
            }))
          : undefined,
        labourCost: meta.showLabourCost !== false ? calculatedLabour : 0,
        labourRatePerKg: labourRateKgVal > 0 ? labourRateKgVal : undefined,
        labourHours: labourHoursVal > 0 ? labourHoursVal : undefined,
        labourRatePerHour: labourRateVal > 0 ? labourRateVal : undefined,
        energyCost: meta.showEnergyCost !== false ? Number(values.energyCost || 0) : 0,
        loadingCost: meta.showLoadingCost ? Number(values.loadingCost || 0) : 0,
        transportCost: meta.showTransportCost ? Number(values.transportCost || 0) : 0,
        otherCost: meta.showOtherCost ? Number(values.otherCost || 0) : 0,
        waterQty: Number(values.waterQty || 0),
        chemicalCost: Number(values.chemicalCost || 0),
        detergentCost: Number(values.detergentCost || 0),
        moistureReading: values.moistureReading === '' ? null : Number(values.moistureReading),
        downtimeMinutes: meta.showDowntime ? Number(values.downtimeMinutes || 0) : 0,
        downtimeReason: meta.showDowntime ? values.downtimeReason || null : null,
        operatorName: meta.showOperator ? values.operatorName || null : null,
        machineName: meta.showMachine ? values.machineName || null : null,
        teamName: meta.showTeam || enableTeams ? values.teamName || undefined : undefined,
        confirmUnusualYield,
        payFromProcessingWallet: walletEnabled && payFromProcessingWallet,
        photoUrls: isCrushing || isWashing ? photos : undefined,
        photoMeta: isCrushing || isWashing ? photoMeta : undefined,
        ...(isRecrushing
          ? {
              storeDestination: destination === 'recycle' ? 'recycle' : 'material',
              outputLocationCode:
                destination === 'recycle' ? 'RECYCLE-STORE' : 'PROD-STORE',
            }
          : {}),
      })

      const resultingBatch =
        data.batchNumber || activeBatch || values.inputBatchNumber || lotLines[0]?.batchNumber
      const toRecycleStore =
        isRecrushing &&
        (destination === 'recycle' || data.nextStage === 'recycle-store')

      // Re-crush into Material Store: show QR / label modal (before remount).
      // Recycle Store path navigates there like washing — no material label.
      if (isRecrushing && !toRecycleStore) {
        const colourLines = lotLines
          .filter((line) => Number(line.qtyUsable || 0) > 0)
          .map((line) => ({
            color: line.color,
            qtyKg: Number(line.qtyUsable || 0),
          }))
        setStoreLabel({
          batchNumber: resultingBatch,
          sourceBatchNumber:
            activeBatch || selected?.batchNumber || values.inputBatchNumber || null,
          businessDate: data.businessDate || selected?.businessDate || null,
          colors: colourLines,
          usableKg: lotTotalUsable,
          wasteKg: stageOptionalWaste,
          operatorName: values.operatorName || null,
          stageLabel: 'Re-crushing',
        })
      }

      // if ((isWashing || isDrying) && destination === 'production') { ... store transfer ... }

      // If recycling completed, auto-transfer output pellets to Production Store
      if (isRecycling) {
        try {
          await api.post('/production/store/transfer', {
            batchNumber: resultingBatch,
            qty: lotTotalUsable > 0 ? lotTotalUsable : undefined,
          })
          await queryClient.invalidateQueries({ queryKey: ['production-store'] })
          await queryClient.invalidateQueries({ queryKey: ['production-store-pending'] })
          await queryClient.invalidateQueries({ queryKey: ['production-inputs'] })
        } catch (transferErr: any) {
          console.error('Failed to auto-transfer pellets to production store:', transferErr)
        }
      }

      await queryClient.invalidateQueries({ queryKey: ['process-inputs'] })
      await queryClient.invalidateQueries({ queryKey: ['batches'] })
      await queryClient.invalidateQueries({ queryKey: ['batch'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      await queryClient.invalidateQueries({ queryKey: ['stock-ledger'] })
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
      await queryClient.invalidateQueries({ queryKey: ['production-store'] })
      await queryClient.invalidateQueries({ queryKey: ['production-inputs'] })

      if (isWashing) {
        await queryClient.invalidateQueries({ queryKey: ['recycle-store'] })
        navigate(skipRecycleTransfer ? '/process/recycling' : '/recycle-store')
      } else if (toRecycleStore) {
        await queryClient.invalidateQueries({ queryKey: ['recycle-store'] })
        navigate('/recycle-store')
      } else if (isRecrushing) {
        // Stay on page — StoreBatchLabelModal is open.
      } else if (isRecycling) {
        await queryClient.invalidateQueries({ queryKey: ['recycle-store'] })
        navigate('/recycle-store')
      } else {
        navigate(`/process/${stage}`)
      }
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: {
          status?: number
          data?: {
            warning?: boolean
            message?: string
            yieldPercent?: number
            errors?: Record<string, string>
            err?: string
          }
        }
      }
      const res = axiosErr.response
      if (res?.status === 422 && res.data?.warning) {
        setWarning({
          yieldPercent: res.data.yieldPercent || yieldPercent,
          destination,
        })
        return
      }
      const items = formatApiErrors(
        res?.data?.errors,
        res?.data?.err || res?.data?.message || 'Failed to save process run',
      )
      setServerErrors(items)
    } finally {
      setSubmitAction(null)
    }
  }

  // ——— Form view ———
  return (
    <PageLayout
      title={
        selected
          ? `${meta.title} · ${selected.batchNumber}`
          : `Record ${meta.title}`
      }
      description={
        selected
          ? `${
              selected.materialKind ||
              materialKindLabel({
                inboundForm: selected.inboundForm || selected.scrapReceipt?.inboundForm,
                batchType: selected.batchType,
                materialName: selected.material?.name,
              })
            } · ${qtyLabel(selected.availableKg ?? selected.qtyRemaining, selected.uom)} in queue`
          : `Select an input batch waiting for ${meta.title.toLowerCase()} to fill the run details.`
      }
      back={true}
      backLabel={`Back to ${meta.title} queue`}
      onBack={backToQueue}
      actions={
        selected ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-3 text-xs font-semibold"
            onClick={() => {
              setActiveBatch(null)
              setSearchParams({}, { replace: true })
              reset(emptyForm())
            }}
          >
            Change batch
          </Button>
        ) : null
      }
    >
      <div className="w-full space-y-4">
        {bulkEnabled && (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-3 sm:px-4">
            <div>
              <p className="text-xs font-semibold text-zinc-900">Processing mode</p>
              <p className="text-[11px] text-zinc-500">Process one batch, or merge multiple lots into one bulk run.</p>
            </div>
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              <button
                type="button"
                onClick={() => setBulkMode(false)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${!bulkMode ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'}`}
              >
                Single lot
              </button>
              <button
                type="button"
                onClick={() => setBulkMode(true)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${bulkMode ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'}`}
              >
                Bulk (merge lots)
              </button>
            </div>
          </Card>
        )}

        {bulkEnabled && bulkMode ? (
          <Card className="space-y-4 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">
                  Bulk {isWashing && sievingEnabled && washMethod === 'SIEVING' ? 'sieving' : meta.title.toLowerCase()}
                </h2>
                <p className="text-xs text-zinc-500">
                  Check the lots to merge, enter output weight, and save in one step.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  onClick={() => {
                    const next: Record<number, string> = {}
                    for (const b of inputs.data || []) {
                      const avail = Number(b.availableKg ?? 0)
                      if (avail > 0) next[b.id] = String(avail)
                    }
                    setBulkSelected(next)
                  }}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
                  onClick={() => setBulkSelected({})}
                >
                  Clear
                </button>
              </div>
            </div>
            {isWashing && sievingEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
                <span className="text-xs font-medium text-zinc-700">Method</span>
                <div className="inline-flex rounded-md border border-zinc-200 bg-white p-0.5">
                  {(['WASHING', 'SIEVING'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setWashMethod(m)}
                      className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                        washMethod === m ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {m === 'WASHING' ? 'Washing' : 'Sieving'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {bulkError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{bulkError}</p>
            )}
            <div className="max-h-64 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200">
              {(inputs.data || []).length === 0 ? (
                <p className="p-4 text-xs text-zinc-500">{meta.emptyHint}</p>
              ) : (
                (inputs.data || []).map((b) => {
                  const checked = bulkSelected[b.id] !== undefined
                  const avail = Number(b.availableKg ?? 0)
                  return (
                    <div key={b.id} className="flex items-center gap-3 px-3 py-2 text-xs">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setBulkSelected((prev) => {
                            const next = { ...prev }
                            if (e.target.checked) next[b.id] = String(avail)
                            else delete next[b.id]
                            return next
                          })
                        }}
                        className="size-4 accent-zinc-900"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-mono font-semibold text-zinc-900">{b.batchNumber}</p>
                        <p className="text-[11px] text-zinc-500">Available: {avail.toLocaleString()} kg</p>
                      </div>
                      {checked && (
                        <input
                          type="number"
                          step="any"
                          className="dgn-input w-24 text-xs"
                          value={bulkSelected[b.id]}
                          onChange={(e) =>
                            setBulkSelected((prev) => ({ ...prev, [b.id]: e.target.value }))
                          }
                        />
                      )}
                    </div>
                  )
                })
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs">
              <span className="text-zinc-600">
                Selected: <strong className="text-zinc-900">{Object.keys(bulkSelected).length}</strong> lot(s)
              </span>
              <span className="font-mono font-semibold text-zinc-900">
                Total input:{' '}
                {Object.values(bulkSelected)
                  .reduce((s, v) => s + (Number(v) || 0), 0)
                  .toLocaleString()}{' '}
                kg
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Total output (kg)">
                <input type="number" step="any" className="dgn-input w-full" value={bulkOutputKg} onChange={(e) => setBulkOutputKg(e.target.value)} />
              </Field>
              <Field label="Labour cost (₦)">
                <input type="number" step="any" className="dgn-input w-full" value={bulkLabourCost} onChange={(e) => setBulkLabourCost(e.target.value)} />
              </Field>
              <Field label="Other cost (₦)">
                <input type="number" step="any" className="dgn-input w-full" value={bulkOtherCost} onChange={(e) => setBulkOtherCost(e.target.value)} />
              </Field>
            </div>
            <Field label="Notes (optional)">
              <input className="dgn-input w-full" value={bulkNotes} onChange={(e) => setBulkNotes(e.target.value)} />
            </Field>
            <button
              type="button"
              disabled={bulkBusy}
              className="dgn-btn dgn-btn-primary"
              onClick={async () => {
                setBulkError('')
                const items = Object.entries(bulkSelected)
                  .map(([batchId, qty]) => ({ batchId: Number(batchId), qtyKg: Number(qty) }))
                  .filter((i) => i.qtyKg > 0)
                if (!items.length) return setBulkError('Select at least one batch with weight > 0.')
                if (!(Number(bulkOutputKg) > 0)) return setBulkError('Enter total output weight in kg.')
                setBulkBusy(true)
                try {
                  const { data } = await api.post(`/process/${stage}/bulk`, {
                    inputs: items,
                    outputKg: Number(bulkOutputKg),
                    labourCost: Number(bulkLabourCost || 0),
                    otherCost: Number(bulkOtherCost || 0),
                    notes: bulkNotes || undefined,
                    ...(isWashing && sievingEnabled ? { method: washMethod } : {}),
                  })
                  await queryClient.invalidateQueries()
                  const createdNo = data?.data?.batch?.batchNumber
                  navigate(createdNo ? `/batches/${createdNo}` : `/process/${stage}`)
                } catch (err) {
                  setBulkError(
                    (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
                      'Could not record bulk run.',
                  )
                } finally {
                  setBulkBusy(false)
                }
              }}
            >
              {bulkBusy ? 'Saving…' : `Merge & ${isWashing && sievingEnabled && washMethod === 'SIEVING' ? 'sieve' : isWashing ? 'wash' : 'crush'}`}
            </button>
          </Card>
        ) : !selected ? (
          <Card className="!p-5">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Select Input Batch
                </label>
                <p className="text-xs text-[var(--ink-muted)] mb-3">
                  Choose an available batch waiting in the {meta.title.toLowerCase()} queue to proceed.
                </p>
              </div>
              <SearchableSelect
                value={activeBatch || ''}
                onChange={(val) => {
                  if (val) openBatch(val)
                }}
                options={batchOptions}
                placeholder={`Select a batch waiting for ${meta.title.toLowerCase()}…`}
                searchPlaceholder="Search batch number, colour, material…"
              />
              {!inputs.isLoading && (inputs.data || []).length === 0 && (
                <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                  {meta.emptyHint}
                </p>
              )}
            </div>
          </Card>
        ) : null}

        {!(bulkEnabled && bulkMode) && selected && (
          <form
            className="space-y-4"
            onSubmit={handleSubmit((values) => submitPayload(values, false))}
          >
            <input type="hidden" {...register('inputBatchNumber', { required: true })} />

            {isMultiLotStage && (
              <Card className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-900">
                      {isRecrushing ? 'Colours' : isRecycling ? 'Colours · Recycling (pellets)' : `Colours · ${meta.title}`}
                    </h2>
                    {!isRecrushing && (
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                        {isWashing
                          ? 'Enter usable kg for each colour you processed. Leave a colour blank to keep it for later, or click “Mark remaining as waste” to write off all leftover weight as waste.'
                          : isRecycling
                            ? 'Enter pellet output kg for each colour you recycled. Leave a colour blank to finish later.'
                            : 'Enter usable kg per colour. Leave blank to finish later.'}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-semibold text-zinc-700 bg-zinc-100 px-2.5 py-1 rounded-full border border-zinc-200 shrink-0">
                    {lotLines.length} colour{lotLines.length === 1 ? '' : 's'}
                  </span>
                </div>

                {inputs.isLoading ? (
                  <p className="mt-4 text-sm text-[var(--ink-muted)]">Loading colour lots…</p>
                ) : lotLines.length === 0 ? (
                  <p className="mt-4 text-xs text-amber-700 bg-amber-50 p-3 rounded-lg border border-amber-200">
                    {meta.emptyHint}
                  </p>
                ) : (
                  <>
                    {/* Batch Total Summary Strip */}
                    <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50/90 px-2 py-2 sm:px-2.5">
                      <div
                        className={`grid gap-1 text-center divide-x divide-zinc-200/70 ${
                          isWashing
                            ? 'grid-cols-5'
                            : isRecrushing
                              ? 'grid-cols-4'
                              : 'grid-cols-4'
                        }`}
                      >
                        <div className="px-1.5 py-0.5">
                          <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                            Available
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-zinc-900 font-mono tabular-nums">
                            {lotTotalIn.toLocaleString()}
                            <span className="ml-0.5 text-[10px] font-normal text-zinc-400">kg</span>
                          </p>
                        </div>
                        <div className="px-1.5 py-0.5">
                          <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                            Usable
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-emerald-600 font-mono tabular-nums">
                            {lotTotalUsable.toLocaleString()}
                            <span className="ml-0.5 text-[10px] font-normal text-zinc-400">kg</span>
                          </p>
                        </div>
                        <div className="px-1.5 py-0.5">
                          <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                            Waste
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-zinc-800 font-mono tabular-nums">
                            {lotTotalWaste.toLocaleString()}
                            <span className="ml-0.5 text-[10px] font-normal text-zinc-400">kg</span>
                          </p>
                        </div>
                        {isPartialLotStage && (
                          <div className="px-1.5 py-0.5">
                            <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                              Left
                            </p>
                            <p
                              className={`mt-0.5 text-sm font-bold font-mono tabular-nums ${
                                stageRemainingLater > 0.001 ? 'text-amber-600' : 'text-zinc-400'
                              }`}
                            >
                              {stageRemainingLater.toLocaleString()}
                              <span className="ml-0.5 text-[10px] font-normal text-zinc-400">kg</span>
                            </p>
                          </div>
                        )}
                        {isWashing && (
                          <div className="px-1.5 py-0.5">
                            <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                              2nd
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-amber-700 font-mono tabular-nums">
                              {secondGradeKg.toLocaleString()}
                              <span className="ml-0.5 text-[10px] font-normal text-zinc-400">kg</span>
                            </p>
                          </div>
                        )}
                        {!isPartialLotStage && (
                          <div className="px-1.5 py-0.5">
                            <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                              Yield
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-blue-600 font-mono tabular-nums">
                              {yieldPercent}%
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {isPartialLotStage && (
                      <div className="mt-3">
                        <Field label="Waste (kg)" hint="Optional">
                          <div className="flex items-center gap-2">
                            <input
                              inputMode="decimal"
                              className={`dgn-input h-[42px] min-w-0 flex-1 sm:max-w-44 ${
                                lotOverIn ? 'border-red-400 focus:border-red-500' : ''
                              }`}
                              placeholder="0"
                              {...register('qtyWaste')}
                            />
                            {isWashing && (
                              <button
                                type="button"
                                onClick={wasteAllRemaining}
                                className="inline-flex h-[42px] shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                                title="Record all leftover weight across every colour as waste and finish this lot"
                              >
                                Mark remaining as waste
                              </button>
                            )}
                          </div>
                          {isWashing && colourWasteTotal > 0 && (
                            <button
                              type="button"
                              onClick={clearColourWaste}
                              className="mt-1.5 inline-flex items-center text-xs font-semibold text-zinc-500 hover:text-zinc-800 hover:underline cursor-pointer"
                            >
                              Clear colour waste ({colourWasteTotal.toLocaleString()} kg)
                            </button>
                          )}
                        </Field>
                      </div>
                    )}

                    {isWashing && secondGradeEnabled && (
                      <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/40 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-zinc-900">Second grade</h3>
                            <p className="mt-0.5 text-xs text-zinc-600">
                              Optional — leave blank if none from this wash.
                            </p>
                          </div>
                          {secondGradeKg > 0 && secondGradeValue > 0 && (
                            <div className="shrink-0 rounded-lg bg-white border border-amber-200 px-2.5 py-1.5 text-right">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                                Total
                              </p>
                              <p className="text-sm font-bold tabular-nums text-amber-900">
                                ₦{secondGradeValue.toLocaleString()}
                              </p>
                            </div>
                          )}
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                              How many kg?
                            </label>
                            <div className="relative">
                              <input
                                inputMode="decimal"
                                className="dgn-input pr-10 h-11 text-sm font-semibold tabular-nums"
                                placeholder="e.g. 50"
                                {...register('secondGradeKg')}
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">
                                kg
                              </span>
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                              Price per kg
                              {secondGradeKg > 0 ? (
                                <span className="text-red-600"> *</span>
                              ) : null}
                            </label>
                            <NairaAmountInput
                              value={watch('secondGradePricePerKg') || ''}
                              onChange={(v) => setValue('secondGradePricePerKg', v)}
                              placeholder="e.g. 200"
                              className={`mt-0 ${
                                secondGradeMissingPrice
                                  ? 'border-red-400 ring-1 ring-red-300'
                                  : ''
                              }`}
                              inputClassName="h-11 text-sm font-semibold"
                            />
                            {secondGradeMissingPrice ? (
                              <p className="mt-1 text-[11px] font-medium text-red-600">
                                Price per kg is required when second grade kg is entered.
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Desktop & Tablet Table (sm and up) */}
                    <div className="mt-4 hidden sm:block overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-xs">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead className="bg-zinc-50/90 border-b border-zinc-200 text-zinc-600 font-semibold uppercase tracking-wider text-xs">
                          <tr>
                            <th className="py-3 px-3.5 w-10 text-center text-zinc-400 font-normal">#</th>
                            <th className="py-3 px-4">Colour</th>
                            {isWashing && sievingEnabled && (
                              <th className="py-3 px-3 text-center">Method</th>
                            )}
                            <th className="py-3 px-4 text-right">Available</th>
                            <th className="py-3 px-4 text-right">Usable Qty (kg)</th>
                            <th className="py-3 px-4 text-right">
                              {isPartialLotStage ? 'Left for later' : 'Waste (kg)'}
                            </th>
                            {!isPartialLotStage && <th className="py-3 px-4 text-right">Yield</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {lotLines.map((line, idx) => {
                            const usableNum = Number(line.qtyUsable || 0)
                            const lineWasteNum = isWashing ? Number(line.qtyWaste || 0) : 0
                            const over = usableNum + lineWasteNum - line.qtyIn > 0.001
                            const leftoverKg =
                              usableNum > 0 || lineWasteNum > 0
                                ? Math.max(
                                    0,
                                    +(line.qtyIn - usableNum - lineWasteNum).toFixed(3),
                                  )
                                : isPartialLotStage
                                  ? line.qtyIn
                                  : null
                            const rowYield =
                              !isPartialLotStage && line.qtyIn > 0 && usableNum > 0
                                ? ((usableNum / line.qtyIn) * 100).toFixed(1)
                                : null

                            return (
                              <tr
                                key={line.id || line.color || idx}
                                className="hover:bg-zinc-50/80 transition-colors"
                              >
                                <td className="py-3 px-3.5 text-center text-zinc-400 font-mono text-xs">
                                  {idx + 1}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="flex items-center gap-2.5">
                                    <span className="inline-block h-3.5 w-3.5 rounded-full border border-zinc-300 bg-zinc-400 shadow-2xs shrink-0" />
                                    <span className="font-semibold text-zinc-900 text-sm">
                                      {colorName(line.color)}
                                    </span>
                                  </div>
                                </td>
                                {isWashing && sievingEnabled && (
                                  <td className="py-3 px-3 text-center whitespace-nowrap">
                                    <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                                      {(['WASHING', 'SIEVING'] as const).map((m) => {
                                        const activeM = (line.method || 'WASHING') === m
                                        return (
                                          <button
                                            key={m}
                                            type="button"
                                            onClick={() =>
                                              setLotLines((prev) =>
                                                prev.map((row, rIdx) =>
                                                  (row.id ? row.id === line.id : rIdx === idx)
                                                    ? { ...row, method: m }
                                                    : row,
                                                ),
                                              )
                                            }
                                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                                              activeM
                                                ? m === 'SIEVING'
                                                  ? 'bg-amber-600 text-white shadow-xs'
                                                  : 'bg-sky-700 text-white shadow-xs'
                                                : 'text-zinc-600 hover:text-zinc-900'
                                            }`}
                                          >
                                            {m === 'WASHING' ? 'Wash' : 'Sieve'}
                                          </button>
                                        )
                                      })}
                                    </div>
                                  </td>
                                )}
                                <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-800 whitespace-nowrap text-sm">
                                  {line.qtyIn.toLocaleString()} <span className="text-xs text-zinc-400 font-normal">kg</span>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex flex-col items-end">
                                    <input
                                      inputMode="decimal"
                                      className={`h-10 w-32 text-right font-mono font-bold text-sm px-3 rounded-lg border transition-all ${
                                        over
                                          ? 'border-red-400 bg-red-50 text-red-900 ring-2 ring-red-200'
                                          : 'border-zinc-300 bg-white text-zinc-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
                                      }`}
                                      value={line.qtyUsable}
                                      placeholder={isPartialLotStage ? 'Later' : '0.00'}
                                      onChange={(e) => {
                                        const val = e.target.value
                                        setLotLines((prev) =>
                                          prev.map((row, rIdx) =>
                                            (row.id ? row.id === line.id : rIdx === idx)
                                              ? { ...row, qtyUsable: val }
                                              : row,
                                          ),
                                        )
                                      }}
                                    />
                                    {over && (
                                      <span className="text-xs text-red-600 font-medium mt-0.5">
                                        Max {line.qtyIn} kg
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap text-sm">
                                  {leftoverKg == null ? (
                                    <span className="text-zinc-300 font-normal">—</span>
                                  ) : (
                                    <span
                                      className={
                                        leftoverKg > 0.001
                                          ? 'text-amber-800 font-semibold'
                                          : 'text-zinc-400'
                                      }
                                    >
                                      {leftoverKg.toLocaleString()}{' '}
                                      <span className="text-xs text-zinc-500 font-normal">kg</span>
                                    </span>
                                  )}
                                </td>
                                {!isPartialLotStage && (
                                  <td className="py-3 px-4 text-right font-mono text-sm whitespace-nowrap">
                                    {rowYield == null ? (
                                      <span className="text-zinc-300 font-normal">—</span>
                                    ) : (
                                      <span
                                        className={
                                          Number(rowYield) >= 90
                                            ? 'text-emerald-700 font-bold'
                                            : 'text-zinc-700 font-semibold'
                                        }
                                      >
                                        {rowYield}%
                                      </span>
                                    )}
                                  </td>
                                )}
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile View (< sm): Touch-friendly cards for comfortable recording */}
                    <div className="mt-3.5 sm:hidden space-y-3">
                      {lotLines.map((line, idx) => {
                        const usableNum = Number(line.qtyUsable || 0)
                        const lineWasteNum = isWashing ? Number(line.qtyWaste || 0) : 0
                        const over = usableNum + lineWasteNum - line.qtyIn > 0.001
                        const leftoverKg =
                          usableNum > 0 || lineWasteNum > 0
                            ? Math.max(
                                0,
                                +(line.qtyIn - usableNum - lineWasteNum).toFixed(3),
                              )
                            : isPartialLotStage
                              ? line.qtyIn
                              : null
                        const rowYield =
                          !isPartialLotStage && line.qtyIn > 0 && usableNum > 0
                            ? ((usableNum / line.qtyIn) * 100).toFixed(1)
                            : null

                        return (
                          <div
                            key={line.id || line.color || idx}
                            className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-2xs space-y-3"
                          >
                            <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="inline-block h-3.5 w-3.5 rounded-full border border-zinc-300 bg-zinc-400 shrink-0" />
                                <span className="font-bold text-zinc-900 text-sm">
                                  {colorName(line.color)}
                                </span>
                              </div>
                              <span className="text-xs font-semibold text-zinc-700 font-mono bg-zinc-100 px-2.5 py-1 rounded-md border border-zinc-200/80">
                                Available:{' '}
                                <strong className="text-zinc-900">
                                  {line.qtyIn.toLocaleString()} kg
                                </strong>
                              </span>
                            </div>

                            {isWashing && sievingEnabled && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-zinc-500">Method</span>
                                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                                  {(['WASHING', 'SIEVING'] as const).map((m) => {
                                    const activeM = (line.method || 'WASHING') === m
                                    return (
                                      <button
                                        key={m}
                                        type="button"
                                        onClick={() =>
                                          setLotLines((prev) =>
                                            prev.map((row, rIdx) =>
                                              (row.id ? row.id === line.id : rIdx === idx)
                                                ? { ...row, method: m }
                                                : row,
                                            ),
                                          )
                                        }
                                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                                          activeM
                                            ? m === 'SIEVING'
                                              ? 'bg-amber-600 text-white'
                                              : 'bg-sky-700 text-white'
                                            : 'text-zinc-600'
                                        }`}
                                      >
                                        {m === 'WASHING' ? 'Wash' : 'Sieve'}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-2 gap-3 items-end">
                              <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-500 mb-1">
                                  Usable (kg)
                                </label>
                                <input
                                  inputMode="decimal"
                                  className={`h-10 w-full text-right font-mono font-bold text-base px-3 rounded-lg border transition-all ${
                                    over
                                      ? 'border-red-400 bg-red-50 text-red-900 ring-2 ring-red-200'
                                      : 'border-zinc-300 bg-white text-zinc-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
                                  }`}
                                  value={line.qtyUsable}
                                  placeholder={isPartialLotStage ? 'Later' : '0.00'}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setLotLines((prev) =>
                                      prev.map((row, rIdx) =>
                                        (row.id ? row.id === line.id : rIdx === idx)
                                          ? { ...row, qtyUsable: val }
                                          : row,
                                      ),
                                    )
                                  }}
                                />
                                {over && (
                                  <span className="text-xs text-red-600 font-medium block mt-1">
                                    Max {line.qtyIn} kg
                                  </span>
                                )}
                              </div>

                              <div className="rounded-lg bg-zinc-50 border border-zinc-200/80 p-2.5 text-right space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-zinc-500 font-medium">
                                    {isPartialLotStage ? 'Later:' : 'Waste:'}
                                  </span>
                                  <span className="font-mono font-bold text-zinc-800">
                                    {leftoverKg == null ? '—' : `${leftoverKg.toLocaleString()} kg`}
                                  </span>
                                </div>
                                {!isPartialLotStage && (
                                  <div className="flex items-center justify-between text-xs pt-1 border-t border-zinc-200/60">
                                    <span className="text-zinc-500 font-medium">Yield:</span>
                                    <span className="font-mono font-bold text-emerald-600">
                                      {rowYield == null ? '—' : `${rowYield}%`}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {isWashing && (
                      <div className="mt-4">
                        <MaintenancePhotoPicker
                          label="Photos (optional)"
                          photos={photos}
                          onChange={setPhotos}
                          meta={photoMeta}
                          onMetaChange={setPhotoMeta}
                          variant="phone"
                          kind="process"
                        />
                      </div>
                    )}
                  </>
                )}
              </Card>
            )}

            {isColorAllocation ? (
              <Card>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold tracking-tight">
                    {isSorting ? 'Sort into colours' : 'Allocate colours'}
                  </h2>
                </div>

                {/* Stats strip on one card */}
                {isCrushing && qtyInput > 0 && (
                  <div className="mt-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 sm:p-3">
                    <div
                      className={`grid gap-1 sm:gap-2 text-center divide-x divide-zinc-200/60 ${
                        batchDetail.data?.pricePerKg ? 'grid-cols-4' : 'grid-cols-3'
                      }`}
                    >
                      <div className="px-1">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Allocated
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-bold text-emerald-600 font-mono">
                          {colorUsable.toFixed(3)} <span className="text-[10px] font-normal text-zinc-400">kg</span>
                        </p>
                      </div>

                      <div className="px-1">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Remaining
                        </p>
                        <p
                          className={`mt-0.5 text-xs sm:text-sm font-bold font-mono ${
                            colorRoomLeft > 0.001 ? 'text-amber-600' : 'text-zinc-400'
                          }`}
                          title="Left on this scrap lot for a later crush"
                        >
                          {colorRoomLeft.toFixed(3)} <span className="text-[10px] font-normal text-zinc-400">kg</span>
                        </p>
                      </div>

                      <div className="px-1">
                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Waste
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm font-bold text-zinc-700 font-mono">
                          {crushOptionalWaste.toFixed(3)}{' '}
                          <span className="text-[10px] font-normal text-zinc-400">kg</span>
                        </p>
                      </div>

                      {batchDetail.data?.pricePerKg && (
                        <div className="px-1">
                          <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                            ₦ / kg
                          </p>
                          <p className="mt-0.5 text-xs sm:text-sm font-bold text-zinc-800 font-mono">
                            ₦{batchDetail.data.pricePerKg.toLocaleString()}
                          </p>
                        </div>
                      )}
                    </div>
                    {colorRoomLeft > 0.001 && colorUsable > 0 && (
                      <p className="mt-2 text-[10px] text-zinc-500 text-center sm:text-left">
                        Remaining stays for later.
                      </p>
                    )}
                  </div>
                )}

                {/* Add colour row */}
                <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end">
                  <div className="flex-1 shrink-0">
                    <label className="mb-1 block text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wide">
                      Colour
                    </label>
                    <ColorCombobox
                      value={pickColor}
                      onChange={(code) => {
                        setPickColor(code)
                        setColorError('')
                        setTimeout(() => {
                          document.getElementById('pick-kg-input')?.focus()
                        }, 80)
                      }}
                      exclude={colorLines.map((l) => l.color)}
                      placeholder="Pick a colour…"
                      disabled={!(qtyInput > 0) || colorRoomLeft <= 0.001}
                    />
                  </div>
                  <div className="flex-1">
                    <label className="mb-1 block text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wide">
                      Kg
                      {colorRoomLeft > 0.001 && (
                        <span className="ml-1 font-normal normal-case text-zinc-400">
                          (max {colorRoomLeft.toFixed(3)})
                        </span>
                      )}
                    </label>
                    <input
                      id="pick-kg-input"
                      inputMode="decimal"
                      className={`dgn-input w-full ${colorError ? 'border-red-400 focus:border-red-500' : ''}`}
                      placeholder="0.000"
                      value={pickKg}
                      onChange={(e) => {
                        const val = e.target.value
                        setPickKg(val)
                        const n = Number(val)
                        if (val && !isNaN(n) && n > colorRoomLeft + 0.0001) {
                          setColorError(`Exceeds remaining lot (max ${colorRoomLeft.toFixed(3)} kg)`)
                        } else {
                          setColorError('')
                        }
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addColorLine())}
                    />
                  </div>
                  <div className="sm:shrink-0 sm:w-28">
                    <Button
                      type="button"
                      className="w-full h-11 font-semibold"
                      disabled={!(qtyInput > 0) || colorRoomLeft <= 0.001}
                      onClick={addColorLine}
                    >
                      + Add
                    </Button>
                  </div>
                </div>

                {colorError && (
                  <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-600 dark:bg-red-950/40 dark:border-red-900/50 dark:text-red-400 animate-in fade-in-0 duration-150">
                    <AlertCircle className="size-4 shrink-0" />
                    <span>{colorError}</span>
                  </div>
                )}

                {/* Added colours table (above waste & photo upload, styled like washing table) */}
                {colorLines.length > 0 && (
                  <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-xs">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead className="bg-zinc-50/90 border-b border-zinc-200 text-zinc-600 font-semibold uppercase tracking-wider text-xs">
                        <tr>
                          <th className="py-2.5 px-3 w-10 text-center text-zinc-400 font-normal">#</th>
                          <th className="py-2.5 px-3.5">Colour</th>
                          <th className="py-2.5 px-3.5 text-right">Qty (kg)</th>
                          <th className="py-2.5 px-3.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {colorLines.map((line, idx) => (
                          <tr key={line.color} className="hover:bg-zinc-50/80 transition-colors">
                            <td className="py-2.5 px-3 text-center text-zinc-400 font-mono text-xs">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3.5 font-semibold text-zinc-900 whitespace-nowrap">
                              {colorName(line.color)}
                            </td>
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                              {editingColor === line.color ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    autoFocus
                                    inputMode="decimal"
                                    className="dgn-input h-8 w-24 text-right font-mono text-xs"
                                    value={editingKg}
                                    onChange={(e) => setEditingKg(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault()
                                        saveEditColorLine(line.color)
                                      }
                                      if (e.key === 'Escape') {
                                        setEditingColor(null)
                                        setEditingKg('')
                                      }
                                    }}
                                  />
                                  <span className="text-xs text-zinc-400">kg</span>
                                </div>
                              ) : (
                                <span className="font-mono font-semibold text-zinc-800">
                                  {line.qtyKg.toLocaleString()}{' '}
                                  <span className="text-xs font-normal text-zinc-400">kg</span>
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                              {editingColor === line.color ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    className="dgn-btn dgn-btn-primary text-xs px-2.5 py-1"
                                    onClick={() => saveEditColorLine(line.color)}
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    className="text-xs text-zinc-400 hover:text-zinc-600"
                                    onClick={() => {
                                      setEditingColor(null)
                                      setEditingKg('')
                                    }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-3">
                                  <button
                                    type="button"
                                    className="text-xs font-semibold text-[var(--accent-strong)] hover:underline"
                                    onClick={() => {
                                      setEditingColor(line.color)
                                      setEditingKg(String(line.qtyKg))
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="text-xs font-semibold text-red-500 hover:text-red-700"
                                    onClick={() => removeColorLine(line.color)}
                                  >
                                    Remove
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {isCrushing && (
                  <div className="mt-4">
                    <Field
                      label="Waste (kg)"
                      hint={
                        qtyInput > 0 && colorUsable < qtyInput - 0.001
                          ? `${Math.max(0, +(qtyInput - colorUsable - crushOptionalWaste).toFixed(3)).toLocaleString()} kg remaining unassigned`
                          : 'Optional'
                      }
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          inputMode="decimal"
                          className={`dgn-input h-[42px] min-w-0 flex-1 sm:max-w-44 ${
                            colorsOverLot ? 'border-red-400 focus:border-red-500' : ''
                          }`}
                          placeholder="0"
                          {...register('qtyWaste')}
                        />
                        <button
                          type="button"
                          disabled={!(qtyInput > 0) || qtyInput - colorUsable <= 0.001}
                          onClick={() =>
                            setValue(
                              'qtyWaste',
                              String(Math.max(0, +(qtyInput - colorUsable).toFixed(3))),
                            )
                          }
                          className="inline-flex h-[42px] shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          title="Set waste to all remaining weight not assigned to a colour"
                        >
                          Mark remaining as waste
                        </button>
                      </div>
                    </Field>
                  </div>
                )}

                {isCrushing && (
                  <div className="mt-4">
                    <MaintenancePhotoPicker
                      label="Photos (optional)"
                      photos={photos}
                      onChange={setPhotos}
                      meta={photoMeta}
                      onMetaChange={setPhotoMeta}
                      variant="phone"
                      kind="process"
                    />
                  </div>
                )}


                {colorsOverLot && (
                  <p className="mt-2 text-xs font-semibold text-red-600">
                    {isCrushing
                      ? `⚠ Colours (${colorUsable.toFixed(3)} kg) + waste (${crushOptionalWaste.toFixed(3)} kg) exceed lot (${qtyInput} kg)`
                      : `⚠ Colours total (${colorUsable.toFixed(3)} kg) exceeds lot (${qtyInput} kg)`}
                  </p>
                )}
              </Card>
            ) : !isMultiLotStage && !isRecrushing ? (
              <Card>
                <div
                  className={
                    showsWaste || showsMeasuredOut
                      ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'
                      : 'grid gap-3 sm:grid-cols-2'
                  }
                >
                  <Field label="Qty in (kg)" hint="From the lot — cannot be edited">
                    <input
                      inputMode="decimal"
                      className="dgn-input bg-[var(--bg)] text-[var(--ink-muted)]"
                      readOnly
                      tabIndex={-1}
                      {...register('qtyInput', { required: true })}
                    />
                  </Field>
                  {showsWaste ? (
                    <>
                      <Field label="Usable out (kg)">
                        <input
                          inputMode="decimal"
                          className="dgn-input"
                          {...register('qtyUsable', { required: true })}
                        />
                      </Field>
                      <Field label="Waste (kg)" hint="Qty in − usable out">
                        <input
                          className="dgn-input bg-[var(--bg)] text-[var(--ink-muted)]"
                          value={qtyInput > 0 || qtyUsable > 0 ? String(qtyReject) : ''}
                          readOnly
                          tabIndex={-1}
                        />
                      </Field>
                    </>
                  ) : showsMeasuredOut ? (
                    <>
                      <Field
                        label={
                          isCrushing
                            ? 'Measured after crushing (kg)'
                            : isWashing
                            ? 'Measured after washing (kg)'
                            : isRecrushing
                            ? 'Measured after re-crushing (kg)'
                            : 'Measured after drying (kg)'
                        }
                        hint={
                          measuredOverIn
                            ? 'Cannot be more than qty in'
                            : 'Weigh the material and enter the scale reading'
                        }
                      >
                        <input
                          inputMode="decimal"
                          className={`dgn-input ${
                            measuredOverIn ? 'border-red-400 ring-1 ring-red-300' : ''
                          }`}
                          {...register('qtyUsable', { required: true })}
                        />
                      </Field>
                      <Field
                        label="Difference (kg)"
                        hint="Qty in − measured (weight change, not waste)"
                      >
                        <input
                          className="dgn-input bg-[var(--bg)] text-[var(--ink-muted)]"
                          value={qtyUsable > 0 ? String(measuredShrink) : ''}
                          readOnly
                          tabIndex={-1}
                        />
                      </Field>
                    </>
                  ) : (
                    <Field label="Qty out (kg)" hint="Same as qty in — no waste on this stage">
                      <input
                        className="dgn-input bg-[var(--bg)] text-[var(--ink-muted)]"
                        value={qtyInput > 0 ? String(qtyInput) : ''}
                        readOnly
                        tabIndex={-1}
                      />
                    </Field>
                  )}
                </div>
                {(showsWaste || showsMeasuredOut) && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-teal-50/80 border border-teal-200/60 px-2.5 py-2 sm:px-4 sm:py-3 text-teal-900">
                      <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-teal-800/80">
                        Yield
                      </p>
                      <p className="mt-0.5 text-xs sm:text-base font-bold font-mono text-teal-700">
                        {yieldPercent}%
                      </p>
                    </div>
                    <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 px-2.5 py-2 sm:px-4 sm:py-3 text-zinc-900">
                      <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        {showsMeasuredOut ? 'Measured / in' : 'Accounted'}
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm font-bold font-mono text-zinc-800 truncate">
                        {showsMeasuredOut
                          ? `${qtyUsable || 0} / ${qtyInput || 0} kg`
                          : `${+(qtyUsable + qtyReject).toFixed(3)} / ${qtyInput || 0} kg`}
                      </p>
                    </div>
                  </div>
                )}
              </Card>
            ) : null}

            <Card className="!p-2.5 sm:!p-3.5">
              <div className="grid gap-2.5 sm:gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {meta.showMachine && (
                  <Field label={meta.machineLabel || 'Machine'}>
                    <SearchableSelect
                      value={watch('machineName') || ''}
                      onChange={(val) =>
                        setValue('machineName', val, { shouldValidate: true, shouldDirty: true })
                      }
                      options={machineOptions}
                      placeholder={`Select ${meta.machineLabel?.toLowerCase() || 'machine'}…`}
                      searchPlaceholder="Search machine name or code…"
                    />
                  </Field>
                )}
                {meta.showOperator !== false && (
                  <Field label={enableTeams ? `${meta.operatorLabel || 'Operator'} / Team` : meta.operatorLabel || 'Operator'}>
                    {enableTeams ? (
                      <div className="space-y-1.5">
                        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setAssignMode('operators')
                              setValue('teamName', '', { shouldDirty: true })
                              setValue('operatorName', selectedOperators.join(', '), { shouldDirty: true })
                            }}
                            className={cn(
                              'rounded px-2 py-0.5 font-semibold transition',
                              assignMode === 'operators' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800',
                            )}
                          >
                            Operator(s)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignMode('team')
                              setSelectedOperators([])
                              setValue('operatorName', '', { shouldDirty: true })
                            }}
                            className={cn(
                              'rounded px-2 py-0.5 font-semibold transition',
                              assignMode === 'team' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800',
                            )}
                          >
                            Team
                          </button>
                        </div>

                        {assignMode === 'team' ? (
                          <SearchableSelect
                            value={watch('teamName') || ''}
                            onChange={(val) => {
                              setValue('teamName', val, { shouldValidate: true, shouldDirty: true })
                              setValue('operatorName', val, { shouldValidate: true, shouldDirty: true })
                            }}
                            options={teamOptions}
                            placeholder="Select team…"
                            searchPlaceholder="Search teams…"
                          />
                        ) : (
                          <div className="space-y-1.5">
                            <SearchableSelect
                              value=""
                              onChange={(val) => {
                                if (!val) return
                                setSelectedOperators((prev) => {
                                  const next = prev.includes(val) ? prev : [...prev, val]
                                  setValue('operatorName', next.join(', '), { shouldValidate: true, shouldDirty: true })
                                  return next
                                })
                              }}
                              options={staffOptions.filter((o: { value: string }) => !selectedOperators.includes(o.value))}
                              placeholder={selectedOperators.length ? 'Add another operator…' : `Select ${meta.operatorLabel?.toLowerCase() || 'operator'}…`}
                              searchPlaceholder="Search operators by name or code…"
                              onOpenChange={(open) => {
                                if (open) void staff.refetch()
                              }}
                            />
                            {selectedOperators.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {selectedOperators.map((op) => (
                                  <button
                                    key={op}
                                    type="button"
                                    onClick={() => {
                                      setSelectedOperators((prev) => {
                                        const next = prev.filter((item) => item !== op)
                                        setValue('operatorName', next.join(', '), { shouldValidate: true, shouldDirty: true })
                                        return next
                                      })
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                                    title="Remove operator"
                                  >
                                    {op} ×
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <SearchableSelect
                        value={watch('operatorName') || ''}
                        onChange={(val) =>
                          setValue('operatorName', val, { shouldValidate: true, shouldDirty: true })
                        }
                        options={staffOptions}
                        placeholder={`Select ${meta.operatorLabel?.toLowerCase() || 'operator'}…`}
                        searchPlaceholder="Search operators by name or code…"
                        onOpenChange={(open) => {
                          if (open) void staff.refetch()
                        }}
                      />
                    )}
                  </Field>
                )}
                {meta.showTeam && (
                  <Field label="Team">
                    <input className="dgn-input" {...register('teamName')} placeholder="Team name" />
                  </Field>
                )}

                {/* Cost fields: 4 per row on desktop for crushing/washing/drying, 2 on mobile */}
                {(meta.showLabourCost !== false ||
                  meta.showEnergyCost !== false ||
                  meta.showWashFields ||
                  meta.showLoadingCost ||
                  meta.showTransportCost ||
                  meta.showOtherCost) && (
                  <div
                    className={
                      isCrushing || isWashing || isDrying || isRecrushing
                        ? 'col-span-full grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3'
                        : 'col-span-full grid grid-cols-2 gap-2 sm:contents'
                    }
                  >
                    {meta.showLabourCost !== false && (
                      meta.labourPerKg ? (
                        isWashing && sievingEnabled ? (
                          <>
                            <Field label="Washing labour / kg (₦)">
                              <input
                                inputMode="decimal"
                                placeholder="e.g. 15"
                                className="dgn-input"
                                {...register('labourRatePerKg')}
                              />
                            </Field>
                            <Field label="Sieving labour / kg (₦)">
                              <input
                                inputMode="decimal"
                                placeholder="e.g. 10"
                                className="dgn-input"
                                value={sievingLabourRatePerKg}
                                onChange={(e) => setSievingLabourRatePerKg(e.target.value)}
                              />
                            </Field>
                          </>
                        ) : (
                          <Field
                            label={
                              isRecrushing ? 'Labour rate / kg (₦) · optional' : 'Labour rate / kg (₦)'
                            }
                          >
                            <input
                              inputMode="decimal"
                              placeholder={isRecrushing ? '0 if none' : 'e.g. 15'}
                              className="dgn-input"
                              {...register('labourRatePerKg')}
                            />
                          </Field>
                        )
                      ) : meta.labourHourly ? (
                        <>
                          <Field label="Labour rate / hr (₦)">
                            <input
                              inputMode="decimal"
                              placeholder="e.g. 1500"
                              className="dgn-input"
                              {...register('labourRatePerHour')}
                            />
                          </Field>
                          <Field label="Hours worked (hrs)">
                            <input
                              inputMode="decimal"
                              placeholder="e.g. 2.5"
                              step="0.1"
                              className="dgn-input"
                              {...register('labourHours')}
                            />
                          </Field>
                        </>
                      ) : (
                        <Field label="Labour cost (₦)">
                          <input inputMode="decimal" className="dgn-input" {...register('labourCost')} />
                        </Field>
                      )
                    )}
                    {meta.showWashFields && (
                      <>
                        <Field label="Water cost (₦)">
                          <input inputMode="decimal" className="dgn-input" {...register('waterQty')} />
                        </Field>
                        <Field label="Detergent cost (₦)">
                          <input
                            inputMode="decimal"
                            className="dgn-input"
                            {...register('detergentCost')}
                          />
                        </Field>
                      </>
                    )}
                    {meta.showEnergyCost !== false && (
                      <Field label="Energy cost (₦)">
                        <input inputMode="decimal" className="dgn-input" {...register('energyCost')} />
                      </Field>
                    )}
                    {meta.showLoadingCost && (
                      <Field label="Loading cost (₦)">
                        <input
                          inputMode="decimal"
                          placeholder="0"
                          className="dgn-input"
                          {...register('loadingCost')}
                        />
                      </Field>
                    )}
                    {meta.showTransportCost && (
                      <Field label="Transport cost (₦)">
                        <input
                          inputMode="decimal"
                          placeholder="0"
                          className="dgn-input"
                          {...register('transportCost')}
                        />
                      </Field>
                    )}
                    {meta.showOtherCost && (
                      <Field label="Other cost (₦)">
                        <input
                          inputMode="decimal"
                          placeholder="0"
                          className="dgn-input"
                          {...register('otherCost')}
                        />
                      </Field>
                    )}
                    {meta.showLabourCost !== false && meta.labourPerKg && Number(watch('labourRatePerKg') || 0) > 0 && (
                      <div className="col-span-full rounded-md bg-emerald-50/90 border border-emerald-200/80 px-3 py-1.5 text-xs font-medium text-emerald-900 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <span>⚖️</span>
                          <span>
                            {(() => {
                              const baseKg = isMultiLotStage
                                ? (lotTotalUsable > 0 ? lotTotalUsable : lotTotalIn)
                                : isColorAllocation && colorUsable > 0
                                  ? colorUsable
                                  : qtyUsable > 0
                                    ? qtyUsable
                                    : qtyInput
                              // Wash labour includes second grade (usable + 2nd grade)
                              const labourKg =
                                (Number(baseKg) || 0) + (isWashing ? secondGradeKg : 0)
                              return (
                                <>
                                  Calculated {meta.title.toLowerCase()} labour (₦
                                  {Number(watch('labourRatePerKg')).toLocaleString()}/kg ×{' '}
                                  {labourKg.toLocaleString()} kg
                                  {isWashing && secondGradeKg > 0
                                    ? ` · usable + ${secondGradeKg.toLocaleString()} kg 2nd grade`
                                    : ''}
                                  ):
                                </>
                              )
                            })()}
                          </span>
                        </span>
                        <span className="font-bold text-xs sm:text-sm text-emerald-700">
                          ₦
                          {(() => {
                            const baseKg =
                              (isMultiLotStage
                                ? lotTotalUsable > 0
                                  ? lotTotalUsable
                                  : lotTotalIn
                                : isColorAllocation && colorUsable > 0
                                  ? colorUsable
                                  : qtyUsable > 0
                                    ? qtyUsable
                                    : qtyInput) || 0
                            const labourKg = Number(baseKg) + (isWashing ? secondGradeKg : 0)
                            return (
                              Number(watch('labourRatePerKg') || 0) * labourKg
                            ).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })
                          })()}
                        </span>
                      </div>
                    )}
                    {meta.showLabourCost !== false && meta.labourHourly && Number(watch('labourHours') || 0) > 0 && Number(watch('labourRatePerHour') || 0) > 0 && (
                      <div className="col-span-full rounded-md bg-blue-50/90 border border-blue-200/80 px-3 py-1.5 text-xs font-medium text-blue-900 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <span>⏱️</span>
                          <span>
                            Calculated {meta.title.toLowerCase()} labour ({watch('labourHours')} hrs × ₦
                            {Number(watch('labourRatePerHour')).toLocaleString()}/hr):
                          </span>
                        </span>
                        <span className="font-bold text-xs sm:text-sm text-blue-700">
                          ₦
                          {(
                            Number(watch('labourHours') || 0) * Number(watch('labourRatePerHour') || 0)
                          ).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {meta.showDryFields && (
                  <Field label="Moisture %">
                    <input
                      inputMode="decimal"
                      className="dgn-input"
                      {...register('moistureReading')}
                    />
                  </Field>
                )}
                {meta.showDowntime && (
                  <>
                    <Field label="Downtime (min)">
                      <input
                        inputMode="numeric"
                        className="dgn-input"
                        {...register('downtimeMinutes')}
                      />
                    </Field>
                    <Field label="Downtime reason">
                      <input className="dgn-input" {...register('downtimeReason')} />
                    </Field>
                  </>
                )}
                {!isCrushing && (
                  <Field label="Notes">
                    <input className="dgn-input" {...register('notes')} />
                  </Field>
                )}
              </div>
            </Card>

            <ProcessingWalletPayBox
              checked={payFromProcessingWallet}
              onChange={setPayFromProcessingWallet}
            />

            {serverErrors.length > 0 && <ErrorBanner items={serverErrors} />}

            {warning && (
              <Card className="border-amber-200 bg-amber-50 text-amber-950 !p-3">
                <p className="text-sm">Yield {warning.yieldPercent}% looks unusual. Confirm?</p>
                <Button
                  type="button"
                  className="mt-2 font-semibold"
                  onClick={handleSubmit((values) =>
                    submitPayload(values, true, warning.destination),
                  )}
                >
                  Confirm unusual yield
                </Button>
              </Card>
            )}

            {/* Washing / re-crush → choose Recycle store (and Material for re-crush). */}
            {isWashing || isDrying ? (
              <div className="pt-1 flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
                <Button
                  type="submit"
                  size="default"
                  disabled={
                    formState.isSubmitting ||
                    secondGradeMissingPrice ||
                    (isMultiLotStage
                      ? !lotLines.length || lotMissingUsable || measuredOverIn
                      : !selected || !(qtyUsable > 0) || measuredOverIn)
                  }
                  className="w-full sm:w-auto h-9 sm:h-10 px-5 text-xs sm:text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs inline-flex items-center justify-center gap-2 leading-none cursor-pointer"
                >
                  {formState.isSubmitting && !submitAction ? (
                    <>
                      <Loader2 className="size-3.5 sm:size-4 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <span>
                      {isWashing
                        ? skipRecycleTransfer
                          ? 'Move to Recycling'
                          : 'Move to Recycle store'
                        : `Complete ${meta.title}`}
                    </span>
                  )}
                </Button>
              </div>
            ) : isRecrushing ? (
              <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
                <Button
                  type="button"
                  size="default"
                  disabled={
                    formState.isSubmitting ||
                    !lotLines.length ||
                    lotMissingUsable ||
                    measuredOverIn
                  }
                  className="w-full sm:w-auto h-9 sm:h-10 px-5 text-xs sm:text-sm bg-teal-600 hover:bg-teal-700 text-white font-semibold shadow-xs inline-flex items-center justify-center gap-2 leading-none cursor-pointer"
                  onClick={handleSubmit((values) => submitPayload(values, false, 'recycle'))}
                >
                  {formState.isSubmitting && submitAction === 'recycle' ? (
                    <>
                      <Loader2 className="size-3.5 sm:size-4 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <span>Move to Recycle store</span>
                  )}
                </Button>
                <Button
                  type="button"
                  size="default"
                  disabled={
                    formState.isSubmitting ||
                    !lotLines.length ||
                    lotMissingUsable ||
                    measuredOverIn
                  }
                  className="w-full sm:w-auto h-9 sm:h-10 px-5 text-xs sm:text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs inline-flex items-center justify-center gap-2 leading-none cursor-pointer"
                  onClick={handleSubmit((values) => submitPayload(values, false, 'material'))}
                >
                  {formState.isSubmitting && submitAction === 'material' ? (
                    <>
                      <Loader2 className="size-3.5 sm:size-4 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <span>Move to Material Store</span>
                  )}
                </Button>
              </div>
            ) : (
              <Button
                type="submit"
                size="default"
                disabled={
                  formState.isSubmitting ||
                  (isMultiLotStage
                    ? !lotLines.length || lotMissingUsable || measuredOverIn
                    : !selected ||
                      (isColorAllocation && (colorsOverLot || !colorLines.length)) ||
                      (!isColorAllocation &&
                        showsMeasuredOut &&
                        (!(qtyUsable > 0) || measuredOverIn)))
                }
                className="w-full sm:w-auto h-9 sm:h-10 px-5 text-xs sm:text-sm font-semibold shadow-xs inline-flex items-center justify-center gap-2 leading-none cursor-pointer"
              >
                {formState.isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 sm:size-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <span>{`Save ${meta.title.toLowerCase()}`}</span>
                )}
              </Button>
            )}
          </form>
        )}

        <StoreBatchLabelModal
          open={Boolean(storeLabel)}
          data={storeLabel}
          onDone={() => {
            setStoreLabel(null)
            navigate('/production/store')
          }}
        />
      </div>
    </PageLayout>
  )
}

export function ProcessStagePage() {
  const { stage = 'sorting' } = useParams()
  const openCrushing = Boolean(useAuthStore((s) => s.user)?.organization?.enableOpenCrushing)
  // Drying removed from workflow — wash → recycle store → material store.
  if (stage === 'drying') {
    return <Navigate to="/recycle-store" replace />
  }
  if (stage === 'crushing' && openCrushing) {
    return <CrushSessionStartPage />
  }
  if ((stage === 'washing' || stage === 'recycling' || stage === 'recrushing') && openCrushing) {
    return <Navigate to={`/process/${stage}`} replace />
  }
  return <ProcessStageForm stage={stage} />
}
