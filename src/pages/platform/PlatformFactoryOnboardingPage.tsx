import { useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  downloadOpeningWorkbookTemplate,
  mapCustomerGridRows,
  mapFinishedGridRows,
  mapRawGridRows,
  parseOpeningUploadFile,
  type OpeningMasterData,
} from '@/lib/openingExcel'
import { cn } from '@/lib/utils'

type OpeningMasterResponse = OpeningMasterData & {
  isGroup: boolean
  children?: Array<{ id: number; name: string; slug: string; factoryType: string; isActive: boolean }>
}

type RawRow = {
  key: string
  materialId: string
  stage: string
  sortColor: string
  qty: string
  costPerKg: string
  businessDate: string
  notes: string
}

type FinishedRow = {
  key: string
  productId: string
  dozen: string
  pcs: string
  costPerUnit: string
  businessDate: string
  notes: string
}

type CustomerRow = {
  key: string
  customerId: string
  receivableAmount: string
  advanceAmount: string
  businessDate: string
  notes: string
}

function todayIso() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

let uid = 0
function nextKey() {
  uid += 1
  return `row-${uid}-${Date.now()}`
}

function emptyRawRow(defaultDate: string, defaultStage = 'RECYCLE'): RawRow {
  return {
    key: nextKey(),
    materialId: '',
    stage: defaultStage,
    sortColor: '',
    qty: '',
    costPerKg: '',
    businessDate: defaultDate,
    notes: '',
  }
}

function emptyFinishedRow(defaultDate: string): FinishedRow {
  return {
    key: nextKey(),
    productId: '',
    dozen: '',
    pcs: '',
    costPerUnit: '',
    businessDate: defaultDate,
    notes: '',
  }
}

function emptyCustomerRow(defaultDate: string): CustomerRow {
  return {
    key: nextKey(),
    customerId: '',
    receivableAmount: '',
    advanceAmount: '',
    businessDate: defaultDate,
    notes: '',
  }
}

function parseDelimitedLines(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')).map((c) => c.trim()))
}

export function PlatformFactoryOnboardingPage() {
  const { id } = useParams()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [tab, setTab] = useState<'raw' | 'finished' | 'customers'>('raw')
  const [defaultDate, setDefaultDate] = useState(todayIso)
  const [rawRows, setRawRows] = useState<RawRow[]>(() => [emptyRawRow(todayIso())])
  const [finishedRows, setFinishedRows] = useState<FinishedRow[]>([])
  const [customerRows, setCustomerRows] = useState<CustomerRow[]>([])
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [downloadingTemplate, setDownloadingTemplate] = useState(false)
  const [parsingFile, setParsingFile] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const mastersQuery = useQuery({
    queryKey: ['platform-opening-masters', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/organizations/${id}/opening-masters`)
      return data.data as OpeningMasterResponse
    },
  })

  const masters = mastersQuery.data
  const stages = masters?.stages || []
  const stageNeedsColor = (code: string) => stages.find((s) => s.code === code)?.needsColor ?? true

  const preparedRaw = useMemo(
    () =>
      rawRows.filter(
        (r) => Number(r.qty) > 0 && (!stageNeedsColor(r.stage) || Boolean(r.sortColor)),
      ),
    [rawRows, stages],
  )
  const preparedFinished = useMemo(
    () =>
      finishedRows.filter(
        (r) => r.productId && ((Number(r.dozen) || 0) > 0 || (Number(r.pcs) || 0) > 0),
      ),
    [finishedRows],
  )
  const preparedCustomers = useMemo(
    () =>
      customerRows.filter(
        (r) =>
          r.customerId &&
          ((Number(r.receivableAmount) || 0) > 0 || (Number(r.advanceAmount) || 0) > 0),
      ),
    [customerRows],
  )

  const summaryTotals = useMemo(() => {
    const rawKg = preparedRaw.reduce((s, r) => s + (Number(r.qty) || 0), 0)
    const rawVal = preparedRaw.reduce((s, r) => s + (Number(r.qty) || 0) * (Number(r.costPerKg) || 0), 0)
    const fgPcs = preparedFinished.reduce((s, r) => {
      const prod = masters?.products.find((p) => String(p.id) === r.productId)
      const per = Math.max(1, Number(prod?.unitsPerDozen || 12))
      return s + (Number(r.dozen) || 0) * per + Math.round(Number(r.pcs) || 0)
    }, 0)
    const custDebt = preparedCustomers.reduce((s, r) => s + (Number(r.receivableAmount) || 0), 0)
    return { rawKg, rawVal, fgPcs, custDebt }
  }, [preparedRaw, preparedFinished, preparedCustomers, masters?.products])

  const submit = useMutation({
    mutationFn: async () => {
      const payload = {
        rawMaterials: preparedRaw.map((r) => {
          const qty = Number(r.qty) || 0
          const costKg = Number(r.costPerKg) || 0
          return {
            materialId: r.materialId ? Number(r.materialId) : undefined,
            stage: r.stage,
            sortColor: stageNeedsColor(r.stage) ? r.sortColor : undefined,
            qty,
            costPerKg: costKg > 0 ? costKg : undefined,
            totalCost: costKg > 0 ? +(qty * costKg).toFixed(2) : undefined,
            businessDate: r.businessDate || defaultDate,
            notes: r.notes.trim() || undefined,
          }
        }),
        finishedGoods: preparedFinished.map((r) => {
          const prod = (masters?.products || []).find((p) => String(p.id) === r.productId)
          const per = Math.max(1, Number(prod?.unitsPerDozen || 12))
          const totalPcs = (Number(r.dozen) || 0) * per + Math.round(Number(r.pcs) || 0)
          const perUnit = Number(r.costPerUnit) || 0
          return {
            productId: Number(r.productId),
            dozen: Number(r.dozen) || 0,
            pcs: Number(r.pcs) || 0,
            qty: totalPcs,
            costPerUnit: perUnit > 0 ? perUnit : undefined,
            totalCost: perUnit > 0 ? +(totalPcs * perUnit).toFixed(2) : undefined,
            businessDate: r.businessDate || defaultDate,
            notes: r.notes.trim() || undefined,
          }
        }),
        customerBalances: preparedCustomers.map((r) => ({
          customerId: Number(r.customerId),
          receivableAmount: Number(r.receivableAmount) || 0,
          advanceAmount: Number(r.advanceAmount) || 0,
          businessDate: r.businessDate || defaultDate,
          notes: r.notes.trim() || undefined,
        })),
      }
      const { data } = await api.post(`/platform/organizations/${id}/opening-bulk`, payload)
      return data
    },
    onSuccess: (res) => {
      setError('')
      setSuccess(res?.message || 'Opening data imported.')
      setRawRows([emptyRawRow(defaultDate)])
      setFinishedRows([])
      setCustomerRows([])
    },
    onError: (err: unknown) => {
      setSuccess('')
      setError(
        (err as { response?: { data?: { err?: string } } })?.response?.data?.err ||
          'Could not import opening data.',
      )
    },
  })

  async function handleFile(file: File | undefined | null) {
    if (!file || !masters) return
    setParsingFile(true)
    setError('')
    setSuccess('')
    try {
      const parsed = await parseOpeningUploadFile(file, masters, defaultDate, tab)
      const addedRaw = parsed.raw.map((r) => ({ ...r, key: nextKey() }))
      const addedFg = parsed.finished.map((r) => ({ ...r, key: nextKey() }))
      const addedCust = parsed.customers.map((r) => ({ ...r, key: nextKey() }))

      if (!addedRaw.length && !addedFg.length && !addedCust.length) {
        setError('No rows found in the uploaded file. Check sheet names or columns against the template.')
        return
      }

      if (addedRaw.length) {
        setRawRows((prev) => [...prev.filter((r) => r.materialId || Number(r.qty) > 0), ...addedRaw])
      }
      if (addedFg.length) {
        setFinishedRows((prev) => [...prev.filter((r) => r.productId), ...addedFg])
      }
      if (addedCust.length) {
        setCustomerRows((prev) => [...prev.filter((r) => r.customerId), ...addedCust])
      }

      if (addedRaw.length) setTab('raw')
      else if (addedFg.length) setTab('finished')
      else if (addedCust.length) setTab('customers')

      setSuccess(
        `Loaded ${addedRaw.length} raw, ${addedFg.length} finished, ${addedCust.length} customer row(s) from ${file.name}.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read Excel/CSV file.')
    } finally {
      setParsingFile(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function importPasted() {
    if (!masters) return
    const lines = parseDelimitedLines(pasteText)
    if (!lines.length) return
    setError('')

    if (tab === 'raw') {
      const mapped = mapRawGridRows(lines, masters, defaultDate).map((r) => ({ ...r, key: nextKey() }))
      if (mapped.length) setRawRows((prev) => [...prev.filter((r) => r.materialId || Number(r.qty) > 0), ...mapped])
    } else if (tab === 'finished') {
      const mapped = mapFinishedGridRows(lines, masters, defaultDate).map((r) => ({ ...r, key: nextKey() }))
      if (mapped.length) setFinishedRows((prev) => [...prev.filter((r) => r.productId), ...mapped])
    } else {
      const mapped = mapCustomerGridRows(lines, masters, defaultDate).map((r) => ({ ...r, key: nextKey() }))
      if (mapped.length) setCustomerRows((prev) => [...prev.filter((r) => r.customerId), ...mapped])
    }
    setPasteText('')
    setPasteOpen(false)
  }

  const readyTotal = preparedRaw.length + preparedFinished.length + preparedCustomers.length

  return (
    <PageLayout
      back
      backTo={`/platform/factories/${id}`}
      backLabel={masters?.name || 'Factory'}
      title={`Bulk opening data${masters?.name ? ` · ${masters.name}` : ''}`}
      description="Import existing stock (kg), finished goods, and customer balances via Excel or inline grid."
      actions={
        !masters?.isGroup && masters ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 h-8 text-xs text-slate-600">
              <span>Date</span>
              <input
                type="date"
                className="bg-transparent text-xs font-medium text-slate-900 focus:outline-none"
                value={defaultDate}
                onChange={(e) => setDefaultDate(e.target.value)}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={downloadingTemplate}
              onClick={async () => {
                setDownloadingTemplate(true)
                try {
                  await downloadOpeningWorkbookTemplate(masters, defaultDate)
                } finally {
                  setDownloadingTemplate(false)
                }
              }}
            >
              <Download className="size-3.5" />
              {downloadingTemplate ? 'Building…' : 'Template (.xlsx)'}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.tsv"
              className="sr-only"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 text-xs font-semibold"
              disabled={parsingFile}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-3.5" />
              {parsingFile ? 'Reading…' : 'Upload Excel'}
            </Button>
          </div>
        ) : null
      }
    >
      {mastersQuery.isLoading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          Loading factory masters…
        </div>
      ) : mastersQuery.isError || !masters ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          Could not load factory details.
        </div>
      ) : masters.isGroup ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
          <p className="text-xs text-slate-600">
            Select a sub-factory to import opening stock or customer balances into:
          </p>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {(masters.children || []).map((child) => (
              <div key={child.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{child.name}</span>
                  <span className="ml-2 text-[11px] text-slate-500">{child.factoryType}</span>
                </div>
                <Button size="sm" className="h-7 text-xs" asChild>
                  <Link to={`/platform/factories/${child.id}/opening-data`}>Open import</Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          className="space-y-2.5"
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            handleFile(e.dataTransfer.files?.[0])
          }}
        >
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {error}
            </div>
          ) : null}
          {success ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
                {success}
              </span>
              <Link to={`/platform/factories/${id}`} className="font-semibold underline">
                Back to factory
              </Link>
            </div>
          ) : null}

          {/* Compact tabs + drop hint + row tools on one bar */}
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 bg-white',
              dragOver ? 'border-slate-900 bg-slate-50' : 'border-slate-200',
            )}
          >
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  [
                    'raw',
                    `Raw / pellets (${preparedRaw.length}${summaryTotals.rawKg > 0 ? ` · ${summaryTotals.rawKg.toLocaleString()} kg` : ''})`,
                  ],
                  [
                    'finished',
                    `Finished (${preparedFinished.length}${summaryTotals.fgPcs > 0 ? ` · ${summaryTotals.fgPcs.toLocaleString()} pcs` : ''})`,
                  ],
                  [
                    'customers',
                    `Customers (${preparedCustomers.length}${summaryTotals.custDebt > 0 ? ` · ₦${summaryTotals.custDebt.toLocaleString()}` : ''})`,
                  ],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    tab === key
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-slate-400 mr-1">
                <FileSpreadsheet className="size-3.5 text-emerald-600" />
                Drop .xlsx/.csv anywhere
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={() => setPasteOpen((v) => !v)}
              >
                <ClipboardPaste className="size-3" />
                Paste
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs font-medium"
                onClick={() => {
                  if (tab === 'raw') setRawRows((prev) => [...prev, emptyRawRow(defaultDate)])
                  else if (tab === 'finished') setFinishedRows((prev) => [...prev, emptyFinishedRow(defaultDate)])
                  else setCustomerRows((prev) => [...prev, emptyCustomerRow(defaultDate)])
                }}
              >
                <Plus className="size-3" />
                Add row
              </Button>
            </div>
          </div>

          {pasteOpen ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
              <p className="text-[11px] font-medium text-slate-700">
                Paste comma- or tab-separated rows ({tab === 'raw' ? 'Material, Stage, Colour, Qty kg, Cost/kg, Date, Notes' : tab === 'finished' ? 'Product, Dozen, Pieces, Cost/pc, Date, Notes' : 'Customer, Debt, Advance, Date, Notes'})
              </p>
              <textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  tab === 'raw'
                    ? 'PP\tRECYCLE\tWhite\t1000\t950\t2026-12-31\tStore pellets'
                    : tab === 'finished'
                      ? 'Biki\t20\t0\t450\t2026-12-31\tOpening FG'
                      : 'Northern Plastics\t250000\t0\t2026-12-31\tBrought forward'
                }
                className="w-full rounded-md border border-slate-300 bg-white p-2 font-mono text-xs"
              />
              <div className="flex justify-end gap-1.5">
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setPasteOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" size="sm" className="h-7 text-xs" onClick={importPasted} disabled={!pasteText.trim()}>
                  Load rows
                </Button>
              </div>
            </div>
          ) : null}

          {/* Dense Grid */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            {tab === 'raw' ? (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-2 py-1.5">Material</th>
                    <th className="px-2 py-1.5">Store / Stage</th>
                    <th className="px-2 py-1.5">Colour</th>
                    <th className="px-2 py-1.5 w-24">Qty (kg)</th>
                    <th className="px-2 py-1.5 w-24">Cost/kg</th>
                    <th className="px-2 py-1.5 w-24 text-right">Value</th>
                    <th className="px-2 py-1.5 w-28">Date</th>
                    <th className="px-2 py-1.5">Notes</th>
                    <th className="px-1.5 py-1.5 w-7" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rawRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-5 text-center text-xs text-slate-400">
                        Upload an Excel sheet or click “Add row”.
                      </td>
                    </tr>
                  ) : (
                    rawRows.map((row) => {
                      const needsColor = stageNeedsColor(row.stage)
                      const qtyNum = Number(row.qty) || 0
                      const costKg = Number(row.costPerKg) || 0
                      const val = qtyNum > 0 && costKg > 0 ? +(qtyNum * costKg).toFixed(2) : 0
                      const missingColor = needsColor && Boolean(row.materialId || qtyNum > 0) && !row.sortColor
                      return (
                        <tr key={row.key}>
                          <td className="p-1 min-w-[130px]">
                            <Select
                              value={row.materialId || 'auto'}
                              onValueChange={(v) =>
                                setRawRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, materialId: v === 'auto' ? '' : v } : r)))
                              }
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue placeholder="Auto" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="auto">Auto (default)</SelectItem>
                                {masters.materials.map((m) => (
                                  <SelectItem key={m.id} value={String(m.id)}>{m.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-1 min-w-[140px]">
                            <Select
                              value={row.stage}
                              onValueChange={(v) =>
                                setRawRows((prev) =>
                                  prev.map((r) =>
                                    r.key === row.key ? { ...r, stage: v, sortColor: stageNeedsColor(v) ? r.sortColor : '' } : r,
                                  ),
                                )
                              }
                            >
                              <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {stages.map((s) => (
                                  <SelectItem key={s.code} value={s.code}>{s.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-1 min-w-[115px]">
                            {needsColor ? (
                              <Select
                                value={row.sortColor || undefined}
                                onValueChange={(v) =>
                                  setRawRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, sortColor: v } : r)))
                                }
                              >
                                <SelectTrigger className={cn('h-7 text-xs', missingColor && 'border-amber-400 bg-amber-50/60')}>
                                  <SelectValue placeholder="Colour…" />
                                </SelectTrigger>
                                <SelectContent>
                                  {masters.sortColors.map((c) => (
                                    <SelectItem key={c.code} value={c.code}>
                                      <span className="inline-flex items-center gap-1.5">
                                        <span
                                          className="size-2 rounded-full border border-black/15"
                                          style={{ backgroundColor: c.hex || '#94a3b8' }}
                                        />
                                        {c.name}
                                      </span>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="px-2 text-[11px] text-slate-400">Unsorted</span>
                            )}
                          </td>
                          <td className="p-1">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              className="h-7 text-xs font-semibold tabular-nums"
                              placeholder="0"
                              value={row.qty}
                              onChange={(e) =>
                                setRawRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, qty: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="p-1">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              className="h-7 text-xs tabular-nums"
                              placeholder="0"
                              value={row.costPerKg}
                              onChange={(e) =>
                                setRawRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, costPerKg: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="px-2 py-1 text-right font-medium tabular-nums text-slate-700">
                            {val > 0 ? `₦${val.toLocaleString()}` : '—'}
                          </td>
                          <td className="p-1">
                            <Input
                              type="date"
                              className="h-7 text-xs"
                              value={row.businessDate}
                              onChange={(e) =>
                                setRawRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, businessDate: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="p-1 min-w-[120px]">
                            <Input
                              className="h-7 text-xs"
                              placeholder="Optional"
                              value={row.notes}
                              onChange={(e) =>
                                setRawRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, notes: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              onClick={() => setRawRows((prev) => prev.filter((r) => r.key !== row.key))}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            ) : tab === 'finished' ? (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-2 py-1.5">Product</th>
                    <th className="px-2 py-1.5 w-20">Dozen</th>
                    <th className="px-2 py-1.5 w-20">Pieces</th>
                    <th className="px-2 py-1.5 w-20">Total pcs</th>
                    <th className="px-2 py-1.5 w-24">Cost/pc</th>
                    <th className="px-2 py-1.5 w-24 text-right">Value</th>
                    <th className="px-2 py-1.5 w-28">Date</th>
                    <th className="px-2 py-1.5">Notes</th>
                    <th className="px-1.5 py-1.5 w-7" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {finishedRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-5 text-center text-xs text-slate-400">
                        Upload an Excel sheet or click “Add row”.
                      </td>
                    </tr>
                  ) : (
                    finishedRows.map((row) => {
                      const prod = masters.products.find((p) => String(p.id) === row.productId)
                      const per = Math.max(1, Number(prod?.unitsPerDozen || 12))
                      const totalPcs = (Number(row.dozen) || 0) * per + Math.round(Number(row.pcs) || 0)
                      const val = totalPcs > 0 && Number(row.costPerUnit) > 0 ? +(totalPcs * Number(row.costPerUnit)).toFixed(2) : 0
                      return (
                        <tr key={row.key}>
                          <td className="p-1 min-w-[150px]">
                            <Select
                              value={row.productId || undefined}
                              onValueChange={(v) =>
                                setFinishedRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, productId: v } : r)))
                              }
                            >
                              <SelectTrigger className={cn('h-7 text-xs', !row.productId && totalPcs > 0 && 'border-amber-400 bg-amber-50/60')}>
                                <SelectValue placeholder="Product…" />
                              </SelectTrigger>
                              <SelectContent>
                                {masters.products.map((p) => (
                                  <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-1">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              className="h-7 text-xs tabular-nums"
                              placeholder="0"
                              value={row.dozen}
                              onChange={(e) =>
                                setFinishedRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, dozen: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="p-1">
                            <Input
                              type="number"
                              min={0}
                              step={1}
                              className="h-7 text-xs tabular-nums"
                              placeholder="0"
                              value={row.pcs}
                              onChange={(e) =>
                                setFinishedRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, pcs: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="px-2 py-1 font-semibold tabular-nums text-emerald-700">
                            {totalPcs.toLocaleString()}
                          </td>
                          <td className="p-1">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              className="h-7 text-xs tabular-nums"
                              placeholder="0"
                              value={row.costPerUnit}
                              onChange={(e) =>
                                setFinishedRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, costPerUnit: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="px-2 py-1 text-right font-medium tabular-nums text-slate-700">
                            {val > 0 ? `₦${val.toLocaleString()}` : '—'}
                          </td>
                          <td className="p-1">
                            <Input
                              type="date"
                              className="h-7 text-xs"
                              value={row.businessDate}
                              onChange={(e) =>
                                setFinishedRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, businessDate: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="p-1 min-w-[120px]">
                            <Input
                              className="h-7 text-xs"
                              placeholder="Optional"
                              value={row.notes}
                              onChange={(e) =>
                                setFinishedRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, notes: e.target.value } : r)))
                              }
                            />
                          </td>
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              onClick={() => setFinishedRows((prev) => prev.filter((r) => r.key !== row.key))}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-2 py-1.5">Customer</th>
                    <th className="px-2 py-1.5 w-36">Opening Debt (₦)</th>
                    <th className="px-2 py-1.5 w-36">Opening Advance (₦)</th>
                    <th className="px-2 py-1.5 w-28">Date</th>
                    <th className="px-2 py-1.5">Notes</th>
                    <th className="px-1.5 py-1.5 w-7" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customerRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-5 text-center text-xs text-slate-400">
                        Upload an Excel sheet or click “Add row”.
                      </td>
                    </tr>
                  ) : (
                    customerRows.map((row) => (
                      <tr key={row.key}>
                        <td className="p-1 min-w-[170px]">
                          <Select
                            value={row.customerId || undefined}
                            onValueChange={(v) =>
                              setCustomerRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, customerId: v } : r)))
                            }
                          >
                            <SelectTrigger className={cn('h-7 text-xs', !row.customerId && 'border-amber-400 bg-amber-50/60')}>
                              <SelectValue placeholder="Customer…" />
                            </SelectTrigger>
                            <SelectContent>
                              {masters.customers.map((c) => (
                                <SelectItem key={c.id} value={String(c.id)}>
                                  {c.name}{c.code ? ` · ${c.code}` : ''}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="p-1">
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            className="h-7 text-xs tabular-nums"
                            placeholder="0"
                            value={row.receivableAmount}
                            onChange={(e) =>
                              setCustomerRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, receivableAmount: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1">
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            className="h-7 text-xs tabular-nums"
                            placeholder="0"
                            value={row.advanceAmount}
                            onChange={(e) =>
                              setCustomerRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, advanceAmount: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1">
                          <Input
                            type="date"
                            className="h-7 text-xs"
                            value={row.businessDate}
                            onChange={(e) =>
                              setCustomerRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, businessDate: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1 min-w-[140px]">
                          <Input
                            className="h-7 text-xs"
                            placeholder="Optional"
                            value={row.notes}
                            onChange={(e) =>
                              setCustomerRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, notes: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1 text-center">
                          <button
                            type="button"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            onClick={() => setCustomerRows((prev) => prev.filter((r) => r.key !== row.key))}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* Compact footer bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
            <span className="text-[11px] text-slate-500">
              Commits atomically · Masterbatch/Virgin additives go via <strong>Buy additives</strong>.
            </span>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 text-xs font-semibold"
              disabled={submit.isPending || readyTotal === 0}
              onClick={() => submit.mutate()}
            >
              <UploadCloud className="size-3.5" />
              {submit.isPending ? 'Importing…' : `Import ${readyTotal} row${readyTotal === 1 ? '' : 's'}`}
            </Button>
          </div>
        </div>
      )}
    </PageLayout>
  )
}
