import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Check, X } from 'lucide-react'
import { api } from '@/lib/api'
import { getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { SaleCustomer as Customer } from './shared'

export function RecycledSaleForm({
  onSuccess,
}: {
  onSuccess: (info: { saleNumber: string; amountPaid: number }) => void
}) {
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const allowPelletSaleToProduction = Boolean(user?.organization?.allowPelletSaleToProduction)
  const mergeByColor = Boolean(user?.organization?.mergeRecycleStoreByColor)
  const factoryName = user?.organization?.name || 'Factory'
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [inputs, setInputs] = useState<Record<string, { qty: string; price: string }>>({})
  const [selectedCustomer, setSelectedCustomer] = useState(searchParams.get('customer') || '')
  const [paidNow, setPaidNow] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  const lotsQuery = useQuery({
    queryKey: ['recycle-store', orgId],
    queryFn: async () => {
      const { data } = await api.get('/recycle-store')
      return (Array.isArray(data?.data) ? data.data : []) as Array<{
        id: number
        batchNumber: string
        batchType: string
        sortColor?: string | null
        availableKg?: number | string | null
        qtyRemaining?: number | string | null
        costPerKg?: number | string | null
        colorItems?: Array<{
          id?: number
          color: string
          qtyAvailable?: number | string | null
          qtyDried?: number | string | null
          qtyWashed?: number | string | null
          qtyCrushed?: number | string | null
        }>
      }>
    },
  })

  const customersQuery = useQuery({
    queryKey: ['distributors', orgId],
    queryFn: async () => {
      const { data } = await api.get('/distributors')
      return (Array.isArray(data?.data) ? data.data : []) as Customer[]
    },
  })

  const lotRows = useMemo(() => {
    const raw: Array<{
      key: string
      batchId: number
      batchNumber: string
      batchType: string
      colorCode: string | null
      colorLabel: string
      availableKg: number
      costPerKg: number | null
      isMerged?: boolean
      batchCount?: number
      batchNumbers?: string[]
    }> = []
    for (const b of lotsQuery.data || []) {
      const batchAvail = Number(b.availableKg ?? b.qtyRemaining ?? 0)
      if (!(batchAvail > 0.001)) continue
      const costPerKg =
        b.costPerKg != null && Number.isFinite(Number(b.costPerKg)) ? Number(b.costPerKg) : null
      const items = (b.colorItems || []).filter((c) => {
        const q = Number(c.qtyAvailable ?? c.qtyDried ?? c.qtyWashed ?? c.qtyCrushed ?? 0)
        return c.color && q > 0.001
      })
      if (items.length > 0) {
        for (const c of items) {
          const q = Number(c.qtyAvailable ?? c.qtyDried ?? c.qtyWashed ?? c.qtyCrushed ?? 0)
          raw.push({
            key: `${b.id}-${c.color}`,
            batchId: b.id,
            batchNumber: b.batchNumber,
            batchType: b.batchType,
            colorCode: c.color,
            colorLabel: c.color,
            availableKg: +q.toFixed(3),
            costPerKg,
          })
        }
      } else {
        raw.push({
          key: `${b.id}-all`,
          batchId: b.id,
          batchNumber: b.batchNumber,
          batchType: b.batchType,
          colorCode: b.sortColor || null,
          colorLabel: b.sortColor || 'Mixed',
          availableKg: +batchAvail.toFixed(3),
          costPerKg,
        })
      }
    }

    let out = raw
    if (mergeByColor) {
      const byColor = new Map<
        string,
        (typeof raw)[number] & { _weightedCostSum: number; _costKg: number; _batches: string[] }
      >()
      const orderedRaw = [...raw].sort((a, b) => a.batchId - b.batchId)
      for (const r of orderedRaw) {
        const colorKey = String(r.colorCode || r.colorLabel || r.key).trim().toUpperCase()
        const existing = byColor.get(colorKey)
        if (!existing) {
          byColor.set(colorKey, {
            ...r,
            key: `merged-${colorKey}`,
            isMerged: true,
            batchCount: 1,
            batchNumbers: [r.batchNumber],
            _weightedCostSum: r.costPerKg != null ? r.costPerKg * r.availableKg : 0,
            _costKg: r.costPerKg != null ? r.availableKg : 0,
            _batches: [r.batchNumber],
          })
        } else {
          existing.availableKg = +(existing.availableKg + r.availableKg).toFixed(3)
          if (!existing._batches.includes(r.batchNumber)) existing._batches.push(r.batchNumber)
          existing.batchCount = existing._batches.length
          existing.batchNumbers = [...existing._batches]
          if (r.costPerKg != null) {
            existing._weightedCostSum += r.costPerKg * r.availableKg
            existing._costKg += r.availableKg
          }
          existing.costPerKg =
            existing._costKg > 0 ? +(existing._weightedCostSum / existing._costKg).toFixed(2) : null
        }
      }
      out = Array.from(byColor.values()).map(({ _weightedCostSum, _costKg, _batches, ...row }) => ({
        ...row,
        batchNumber: `${row.batchCount || 1} ${(row.batchCount || 1) === 1 ? 'batch' : 'batches'}`,
      }))
    }

    const q = search.trim().toLowerCase()
    if (!q) return out
    return out.filter(
      (r) =>
        r.colorLabel.toLowerCase().includes(q) ||
        r.batchNumber.toLowerCase().includes(q) ||
        (r.batchNumbers || []).some((bn) => bn.toLowerCase().includes(q)),
    )
  }, [lotsQuery.data, mergeByColor, search])

  const customers = customersQuery.data || []
  const isProductionTarget = allowPelletSaleToProduction && selectedCustomer === '__PRODUCTION__'
  const selected = isProductionTarget ? null : customers.find((c) => String(c.id) === selectedCustomer)
  const isFactoryCustomer = Boolean(
    selected && String(selected.distributorKind || '').toUpperCase() === 'FACTORY',
  )

  const activeItems = useMemo(() => {
    const list: Array<{
      row: (typeof lotRows)[number]
      qty: number
      price: number
    }> = []
    for (const row of lotRows) {
      const inp = inputs[row.key]
      const q = Number(inp?.qty || 0)
      if (q > 0) {
        list.push({ row, qty: q, price: Number(inp?.price || 0) })
      }
    }
    return list
  }, [lotRows, inputs])

  const totalKg = +activeItems.reduce((s, i) => s + i.qty, 0).toFixed(3)
  const grossValue = +activeItems.reduce((s, i) => s + i.qty * i.price, 0).toFixed(2)
  const totalCost = +activeItems.reduce((s, i) => s + i.qty * (i.row.costPerKg || 0), 0).toFixed(2)
  const estMargin = +(grossValue - totalCost).toFixed(2)
  const marginPct = grossValue > 0 ? +((estMargin / grossValue) * 100).toFixed(1) : 0
  const paidAmount = isProductionTarget ? 0 : Math.max(0, Number(paidNow || 0))
  const balanceDue = isProductionTarget ? 0 : Math.max(0, +(grossValue - paidAmount).toFixed(2))

  const hasCustomer = Boolean(selectedCustomer)
  const resolvedBuyerName = isProductionTarget ? `${factoryName} Material Store` : (selected?.name || '')
  const qtyExceeded = activeItems.some((item) => item.qty > item.row.availableKg + 0.001)
  const missingPrice = activeItems.some((item) => !(item.price > 0))

  const setLineField = (key: string, field: 'qty' | 'price', val: string) => {
    setErr('')
    setOk('')
    setInputs((prev) => ({
      ...prev,
      [key]: { qty: prev[key]?.qty || '', price: prev[key]?.price || '', [field]: val },
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    setOk('')
    if (!hasCustomer) {
      return setErr(allowPelletSaleToProduction ? 'Select a destination or customer first.' : 'Select a customer first.')
    }
    if (!activeItems.length) return setErr('Enter kg on at least one lot.')
    for (const item of activeItems) {
      if (item.qty > item.row.availableKg + 0.001) {
        return setErr(`Only ${item.row.availableKg} kg available for ${item.row.colorLabel}.`)
      }
      if (!(item.price > 0)) {
        return setErr(`Enter a price per kg for ${item.row.colorLabel} (${item.row.batchNumber}).`)
      }
    }
    setSaving(true)
    try {
      const creditNote = !isProductionTarget && balanceDue > 0.01 ? ` [CREDIT · Balance ₦${balanceDue.toLocaleString()}]` : ''
      let lastSaleNumber = ''
      let orderNumber = ''
      if (isProductionTarget) {
        for (const item of activeItems) {
          const payload = {
            destination: 'PRODUCTION',
            qty: item.qty,
            unitPrice: item.price,
            colorCode: item.row.colorCode || undefined,
            notes: notes.trim() || undefined,
          }
          const { data } = item.row.isMerged
            ? await api.post('/recycle-store/sell-merged', payload)
            : await api.post(`/recycle-store/${encodeURIComponent(item.row.batchNumber)}/sell`, payload)
          if (data?.saleNumber) lastSaleNumber = data.saleNumber
        }
      } else {
        const { data } = await api.post('/recycle-store/sell-batch', {
          customerId: Number(selectedCustomer),
          buyerName: resolvedBuyerName,
          amountPaid: paidAmount,
          paymentStatus: balanceDue > 0.01 ? 'CREDIT' : 'PAID',
          notes: `${notes.trim()}${creditNote}`.trim() || undefined,
          items: activeItems.map((item) => ({
            batchNumber: item.row.batchNumber,
            isMerged: Boolean(item.row.isMerged),
            colorCode: item.row.colorCode || undefined,
            qty: item.qty,
            unitPrice: item.price,
          })),
        })
        if (data?.saleNumber) lastSaleNumber = data.saleNumber
        if (data?.interCompanyOrder?.orderNumber) orderNumber = data.interCompanyOrder.orderNumber
      }
      setOk(
        isProductionTarget
          ? `Sent ${totalKg.toLocaleString()} kg to ${factoryName} Material Store.`
          : orderNumber
            ? `Sold ${totalKg.toLocaleString()} kg to ${resolvedBuyerName} — delivered to Material Store (${orderNumber}).`
            : `Sold ${totalKg.toLocaleString()} kg to ${resolvedBuyerName}.`,
      )
      setInputs({})
      setPaidNow('')
      setNotes('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['recycle-store'] }),
        queryClient.invalidateQueries({ queryKey: ['production-store'] }),
        queryClient.invalidateQueries({ queryKey: ['production-inputs'] }),
        queryClient.invalidateQueries({ queryKey: ['ic-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['group-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['inter-company-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['sales-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['receivables'] }),
        queryClient.invalidateQueries({ queryKey: ['distributors'] }),
      ])
      if (lastSaleNumber) {
        onSuccess({ saleNumber: lastSaleNumber, amountPaid: paidAmount })
      }
    } catch (error: unknown) {
      setErr(
        (error as { response?: { data?: { err?: string } } })?.response?.data?.err ||
          'Could not record sale.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 grid-cols-1 lg:grid-cols-12">
      {/* Left: Available pellets */}
      <div className="order-2 lg:order-1 lg:col-span-7 xl:col-span-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-3.5 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">Available Pellets</h2>
              {activeItems.length > 0 && (
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200/60 tabular-nums">
                  {activeItems.length} lot{activeItems.length === 1 ? '' : 's'} ({totalKg.toLocaleString()} kg)
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">Enter kg and price per kg on any colour to sell.</p>
          </div>
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search colour or lot…"
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        {lotsQuery.isLoading ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
            Loading store stock…
          </div>
        ) : lotRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
            No stock available in Recycle Store.
          </div>
        ) : (
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            {lotRows.map((l) => {
              const inp = inputs[l.key] || { qty: '', price: '' }
              const qtyNum = Number(inp.qty || 0)
              const priceNum = Number(inp.price || 0)
              const hasQty = qtyNum > 0
              const isExceeded = qtyNum > l.availableKg + 0.001
              const lineTotal = +(qtyNum * priceNum).toFixed(2)
              const lineMargin = l.costPerKg != null && priceNum > 0 ? +(lineTotal - qtyNum * l.costPerKg).toFixed(2) : null
              return (
                <div
                  key={l.key}
                  className={`rounded-xl border p-3.5 transition-all duration-150 ${
                    isExceeded
                      ? 'border-red-400 bg-red-50/20 ring-1 ring-red-400/20'
                      : hasQty
                        ? 'border-emerald-500 bg-emerald-50/20 shadow-xs ring-1 ring-emerald-500/20'
                        : 'border-zinc-200/80 bg-white hover:border-zinc-300 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 border border-amber-200/70">
                      {l.colorLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {hasQty && !isExceeded && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-100/70 border border-emerald-300 px-1.5 py-0.5 rounded-full">
                          <Check className="size-2.5" /> Added
                        </span>
                      )}
                      <span
                        className="font-mono text-[10px] text-zinc-400"
                        title={l.batchNumbers ? `FIFO batches: ${l.batchNumbers.join(', ')}` : undefined}
                      >
                        {l.batchNumber}
                      </span>
                    </div>
                  </div>
                  {l.isMerged && (l.batchNumbers || []).length > 1 ? (
                    <p className="mt-1 truncate font-mono text-[10px] text-zinc-400">
                      FIFO: {(l.batchNumbers || []).join(', ')}
                    </p>
                  ) : null}
                  <div className="mt-2 flex items-baseline justify-between gap-2 text-[11px] text-zinc-500">
                    <span>
                      Available: <strong className="font-mono text-zinc-900">{l.availableKg.toLocaleString()} kg</strong>
                    </span>
                    <span className="tabular-nums">
                      {l.costPerKg != null
                        ? <>Cost: <strong className="text-zinc-700">₦{l.costPerKg.toLocaleString()}/kg</strong></>
                        : 'Cost: —'}
                    </span>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-zinc-100">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Kg & price
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLineField(l.key, 'qty', String(l.availableKg))}
                          className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        >
                          Max
                        </button>
                        {hasQty && (
                          <button
                            type="button"
                            onClick={() => setLineField(l.key, 'qty', '')}
                            className="text-zinc-400 hover:text-red-600 cursor-pointer"
                            aria-label="Clear quantity"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-500 mb-1">Qty (kg)</label>
                        <Input
                          type="number"
                          min="0"
                          max={l.availableKg}
                          step="any"
                          placeholder="0"
                          value={inp.qty}
                          onChange={(e) => setLineField(l.key, 'qty', e.target.value)}
                          className={`h-8 text-xs font-semibold tabular-nums ${
                            isExceeded
                              ? 'border-red-400 bg-red-50/50 focus-visible:ring-red-400'
                              : hasQty
                                ? 'border-emerald-400 bg-white focus-visible:ring-emerald-400'
                                : ''
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-500 mb-1">Price / kg (₦)</label>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0"
                          value={inp.price}
                          onChange={(e) => setLineField(l.key, 'price', e.target.value)}
                          className={`h-8 text-xs font-semibold tabular-nums bg-white ${
                            hasQty && !(priceNum > 0)
                              ? 'border-red-400 bg-red-50/50 focus-visible:ring-red-400'
                              : ''
                          }`}
                        />
                      </div>
                    </div>
                    {isExceeded ? (
                      <p className="mt-1 text-[10px] font-semibold text-red-600">
                        Exceeds available ({l.availableKg.toLocaleString()} kg)
                      </p>
                    ) : hasQty && !(priceNum > 0) ? (
                      <p className="mt-1 text-[10px] font-semibold text-red-600">
                        Enter a price per kg to sell this lot
                      </p>
                    ) : null}
                    {hasQty && (
                      <div className="mt-2.5 pt-2 border-t border-emerald-200/50 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-emerald-800 tabular-nums">
                          ₦{lineTotal.toLocaleString()}
                        </span>
                        {lineMargin != null && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                              lineMargin >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {lineMargin >= 0 ? '+' : ''}₦{lineMargin.toLocaleString()}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Right: Customer & Checkout — sticky on desktop */}
      <div className="order-1 lg:order-2 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 shadow-sm space-y-4 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
            <h2 className="text-sm font-semibold text-zinc-900">Customer & Checkout</h2>
            {activeItems.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                {totalKg.toLocaleString()} kg
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              {allowPelletSaleToProduction ? 'Destination / Customer' : 'Customer'} <span className="text-red-500">*</span>
            </label>
            <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue
                  placeholder={allowPelletSaleToProduction ? 'Select factory or customer…' : 'Select a customer…'}
                />
              </SelectTrigger>
              <SelectContent>
                {allowPelletSaleToProduction ? (
                  <SelectItem value="__PRODUCTION__" className="font-medium text-emerald-700">
                    {factoryName} · Material Store (Production)
                  </SelectItem>
                ) : null}
                {customers.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                    {String(c.distributorKind || '').toUpperCase() === 'FACTORY' ? ' (Factory)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isProductionTarget ? (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-900">
              Internal sale to <span className="font-semibold">{factoryName} Material Store</span> — enter kg and price per kg. Material Store &amp; Production will use this new price.
            </div>
          ) : (
            <div className="space-y-2">
              {isFactoryCustomer && selected ? (
                <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-[11px] leading-relaxed text-sky-900">
                  Moves straight into <span className="font-semibold">{selected.name} Material Store</span> and logs a confirmed Factory Order.
                </div>
              ) : null}
              <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">Paid Now (₦)</label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={paidNow}
                  onChange={(e) => setPaidNow(e.target.value)}
                  className="h-8.5 text-xs font-semibold tabular-nums"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={grossValue <= 0}
                  onClick={() => setPaidNow(String(grossValue))}
                  className="h-8.5 shrink-0 px-3 text-xs font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  Full
                </Button>
              </div>
              <p className="text-[10px] text-zinc-400">Cash / transfer collected today. Leave 0 for credit.</p>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">Remarks / Notes</label>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery address, driver contact, truck plate…"
              className="text-xs"
            />
          </div>

          <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3.5 space-y-2 text-xs">
            <div className="flex justify-between text-zinc-600">
              <span>Gross value ({activeItems.length} item{activeItems.length === 1 ? '' : 's'} · {totalKg.toLocaleString()} kg)</span>
              <span className="tabular-nums font-medium text-zinc-900">₦{grossValue.toLocaleString()}</span>
            </div>
            <div className="flex justify-between font-bold text-zinc-900 border-t border-zinc-200/80 pt-2">
              <span>{isProductionTarget ? 'Transfer Value' : 'Net Payable'}</span>
              <span className="tabular-nums text-sm">₦{grossValue.toLocaleString()}</span>
            </div>
            {grossValue > 0 && totalCost > 0 && (
              <div className="flex justify-between text-[11px] text-zinc-600">
                <span>Estimated Margin</span>
                <span className={`tabular-nums font-semibold ${estMargin >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  ₦{estMargin.toLocaleString()} ({marginPct}%)
                </span>
              </div>
            )}
            {!isProductionTarget && (
              <>
                <div className="flex justify-between font-semibold border-t border-zinc-200/80 pt-2">
                  <span className="text-zinc-700">Cash paid now</span>
                  <span className="tabular-nums text-teal-700">₦{paidAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span className="text-zinc-900">Balance Due</span>
                  <span className={`tabular-nums ${balanceDue > 0 ? 'text-rose-700' : 'text-zinc-800'}`}>
                    ₦{balanceDue.toLocaleString()}
                  </span>
                </div>
              </>
            )}
          </div>

          {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 font-medium">{err}</p>}
          {ok && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">{ok}</p>}

          <div className="space-y-2 pt-1">
            <div className="flex flex-row items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="h-9 px-4 text-xs font-semibold" onClick={() => navigate('/pellet-sales')}>
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1 h-9 text-xs font-semibold"
                disabled={saving || !activeItems.length || !hasCustomer || qtyExceeded || missingPrice}
              >
                {saving ? 'Saving…' : isProductionTarget ? 'Send to production' : 'Record sale'}
              </Button>
            </div>
            {!hasCustomer && (
              <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                {allowPelletSaleToProduction ? 'Select a destination or customer first.' : 'Select a customer first.'}
              </p>
            )}
            {missingPrice ? (
              <p className="rounded-lg bg-red-50 px-2.5 py-2 text-[11px] text-red-700">
                Enter a price per kg for every lot you are selling.
              </p>
            ) : null}
            {qtyExceeded ? (
              <p className="rounded-lg bg-red-50 px-2.5 py-2 text-[11px] text-red-700">
                Quantity is more than the available kg.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </form>
  )
}

