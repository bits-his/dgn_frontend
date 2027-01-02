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
import { CreditBar } from '@/pages/DistributorsPage'
import { money, type SaleCustomer as Customer } from './shared'

export function CrushedSaleForm({
  onSuccess,
}: {
  onSuccess: (info: { saleNumber: string; amountPaid: number }) => void
}) {
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const mergeByColor = Boolean(user?.organization?.mergeRecycleStoreByColor)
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
  const initialBatch = searchParams.get('batch') || ''

  const lotsQuery = useQuery({
    queryKey: ['crushed-stock', orgId],
    queryFn: async () => {
      const { data } = await api.get('/crushed-stock')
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
      colorCode: string | null
      colorLabel: string
      availableKg: number
      costPerKg: number | null
      isMerged?: boolean
      batchCount?: number
      batchNumbers?: string[]
      constituents?: Array<{ batchNumber: string; colorCode: string | null; availableKg: number }>
    }> = []
    for (const b of lotsQuery.data || []) {
      const batchAvail = Number(b.availableKg ?? b.qtyRemaining ?? 0)
      if (!(batchAvail > 0.001)) continue
      const costPerKg =
        b.costPerKg != null && Number.isFinite(Number(b.costPerKg)) ? Number(b.costPerKg) : null
      const items = (b.colorItems || []).filter((c) => {
        const q = Number(c.qtyAvailable ?? c.qtyCrushed ?? 0)
        return c.color && q > 0.001
      })
      if (items.length > 0) {
        for (const c of items) {
          const q = Number(c.qtyAvailable ?? c.qtyCrushed ?? 0)
          raw.push({
            key: `${b.id}-${c.color}`,
            batchId: b.id,
            batchNumber: b.batchNumber,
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
        (typeof raw)[number] & { _weightedCostSum: number; _costKg: number }
      >()
      const ordered = [...raw].sort((a, b) => a.batchId - b.batchId)
      for (const r of ordered) {
        const colorKey = String(r.colorCode || r.colorLabel || r.key).trim().toUpperCase()
        const existing = byColor.get(colorKey)
        const slice = { batchNumber: r.batchNumber, colorCode: r.colorCode, availableKg: r.availableKg }
        if (!existing) {
          byColor.set(colorKey, {
            ...r,
            key: `merged-${colorKey}`,
            isMerged: true,
            batchCount: 1,
            batchNumbers: [r.batchNumber],
            constituents: [slice],
            _weightedCostSum: r.costPerKg != null ? r.costPerKg * r.availableKg : 0,
            _costKg: r.costPerKg != null ? r.availableKg : 0,
          })
        } else {
          existing.availableKg = +(existing.availableKg + r.availableKg).toFixed(3)
          existing.constituents = [...(existing.constituents || []), slice]
          if (!existing.batchNumbers?.includes(r.batchNumber)) {
            existing.batchNumbers = [...(existing.batchNumbers || []), r.batchNumber]
          }
          existing.batchCount = existing.batchNumbers.length
          if (r.costPerKg != null) {
            existing._weightedCostSum += r.costPerKg * r.availableKg
            existing._costKg += r.availableKg
          }
        }
      }
      out = Array.from(byColor.values()).map(({ _weightedCostSum, _costKg, ...row }) => ({
        ...row,
        costPerKg: _costKg > 0 ? +(_weightedCostSum / _costKg).toFixed(2) : null,
      }))
    }

    const q = search.trim().toLowerCase()
    const filtered = !q
      ? out
      : out.filter(
          (r) =>
            r.colorLabel.toLowerCase().includes(q) ||
            r.batchNumber.toLowerCase().includes(q) ||
            (r.batchNumbers || []).some((bn) => bn.toLowerCase().includes(q)),
        )
    if (!initialBatch) return filtered
    return filtered.sort((a, b) => {
      const aMatch = a.batchNumber === initialBatch || (a.batchNumbers || []).includes(initialBatch) ? 0 : 1
      const bMatch = b.batchNumber === initialBatch || (b.batchNumbers || []).includes(initialBatch) ? 0 : 1
      return aMatch - bMatch
    })
  }, [lotsQuery.data, search, initialBatch, mergeByColor])

  const materialCustomers = (customersQuery.data || []).filter((c) => c.isMaterialCustomer)
  const selected = materialCustomers.find((c) => String(c.id) === selectedCustomer)
  const credit = selected?.materialCredit

  const activeItems = useMemo(() => {
    const list: Array<{ row: (typeof lotRows)[number]; qty: number; price: number }> = []
    for (const row of lotRows) {
      const inp = inputs[row.key]
      const q = Number(inp?.qty || 0)
      if (q > 0) list.push({ row, qty: q, price: Number(inp?.price || 0) })
    }
    return list
  }, [lotRows, inputs])

  const totalKg = +activeItems.reduce((s, i) => s + i.qty, 0).toFixed(3)
  const grossValue = +activeItems.reduce((s, i) => s + i.qty * i.price, 0).toFixed(2)
  const paidAmount = Math.max(0, Number(paidNow || 0))
  const balanceDue = Math.max(0, +(grossValue - paidAmount).toFixed(2))
  const minOrderKg = Number(selected?.minOrderQty || 0)
  const belowMinKg = Boolean(selected) && minOrderKg > 0 && totalKg + 0.0001 < minOrderKg
  const isFactoryCust = String(selected?.distributorKind || '').toUpperCase() === 'FACTORY'
  const effectiveMaterialLimit = Number(credit?.creditLimit || selected?.materialCreditLimit || 0)
  const creditBlocked =
    Boolean(selected) &&
    !(isFactoryCust && effectiveMaterialLimit <= 0.001) &&
    balanceDue > 0.01 &&
    effectiveMaterialLimit + 0.001 <
      Number(credit?.outstanding || 0) + balanceDue

  const hasCustomer = Boolean(selectedCustomer)
  const resolvedBuyerName = selected?.name || ''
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
    if (!hasCustomer) return setErr('Select a customer first.')
    if (!activeItems.length) return setErr('Enter kg on at least one lot.')
    if (belowMinKg) {
      return setErr(`This customer’s minimum is ${minOrderKg.toLocaleString()} kg. You currently have ${totalKg.toLocaleString()} kg.`)
    }
    if (creditBlocked) return setErr('This sale would exceed the material credit limit.')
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
      const creditNote = balanceDue > 0.01 ? ` [CREDIT · Balance ₦${balanceDue.toLocaleString()}]` : ''
      const expandedItems: Array<{ batchNumber: string; colorCode?: string; qty: number; unitPrice: number }> = []
      for (const item of activeItems) {
        if (item.row.isMerged && item.row.constituents?.length) {
          let rem = item.qty
          for (const c of item.row.constituents) {
            if (!(rem > 0.0005)) break
            const take = +Math.min(c.availableKg, rem).toFixed(3)
            if (!(take > 0.0005)) continue
            expandedItems.push({
              batchNumber: c.batchNumber,
              colorCode: c.colorCode || item.row.colorCode || undefined,
              qty: take,
              unitPrice: item.price,
            })
            rem = +Math.max(0, rem - take).toFixed(3)
          }
        } else {
          expandedItems.push({
            batchNumber: item.row.batchNumber,
            colorCode: item.row.colorCode || undefined,
            qty: item.qty,
            unitPrice: item.price,
          })
        }
      }
      const { data } = await api.post('/crushed-stock/sell-batch', {
        customerId: Number(selectedCustomer),
        buyerName: resolvedBuyerName,
        amountPaid: paidAmount,
        paymentStatus: balanceDue > 0.01 ? 'CREDIT' : 'PAID',
        notes: `${notes.trim()}${creditNote}`.trim() || undefined,
        items: expandedItems,
      })
      const lastSaleNumber = data?.saleNumber || ''
      const orderNumber = data?.interCompanyOrder?.orderNumber || ''
      setOk(
        orderNumber
          ? `Sold ${totalKg.toLocaleString()} kg to ${resolvedBuyerName} — delivered to Material Store (${orderNumber}).`
          : `Sold ${totalKg.toLocaleString()} kg to ${resolvedBuyerName}.`,
      )
      setInputs({})
      setPaidNow('')
      setNotes('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['crushed-stock'] }),
        queryClient.invalidateQueries({ queryKey: ['production-store'] }),
        queryClient.invalidateQueries({ queryKey: ['ic-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['group-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['sales-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['distributors'] }),
        queryClient.invalidateQueries({ queryKey: ['receivables'] }),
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
      <div className="order-2 lg:order-1 lg:col-span-7 xl:col-span-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-3.5 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">Available crushed stock</h2>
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
            Loading crushed stock…
          </div>
        ) : lotRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
            No crushed stock available to sell.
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
                      <span className="font-mono text-[10px] text-zinc-400">
                        {l.isMerged && (l.batchCount || 0) > 1
                          ? `${l.batchCount} lots · FIFO`
                          : l.batchNumber}
                      </span>
                    </div>
                  </div>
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
            <label className="text-xs font-medium text-zinc-700">Customer <span className="text-red-500">*</span></label>
            <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select a customer…" />
              </SelectTrigger>
              <SelectContent>
                {materialCustomers.map((d) => (
                  <SelectItem key={d.id} value={String(d.id)}>
                    {d.name}
                    {String(d.distributorKind || '').toUpperCase() === 'FACTORY' ? ' (Factory)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selected ? (
            <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-500">Material credit left</span>
                <span className="font-semibold tabular-nums text-zinc-900">{money(Number(credit?.available ?? selected.materialCreditLimit ?? 0))}</span>
              </div>
              <CreditBar
                percent={Number(credit?.utilizationPercent || 0)}
                atLimit={Boolean(credit?.atLimit) || creditBlocked}
              />
              {creditBlocked ? (
                <p className="text-[11px] font-semibold text-red-700">This unpaid amount would exceed the material credit limit.</p>
              ) : isFactoryCust && effectiveMaterialLimit <= 0.001 ? (
                <p className="text-[11px] text-zinc-500">Sister factory account · credit sales allowed (no cap).</p>
              ) : effectiveMaterialLimit <= 0 ? (
                <p className="text-[11px] text-zinc-500">Cash only. Collect the full amount.</p>
              ) : null}
              {minOrderKg > 0 ? (
                <p className={`text-[11px] ${belowMinKg ? 'font-semibold text-red-700' : 'text-zinc-500'}`}>
                  Minimum {minOrderKg.toLocaleString()} kg
                  {belowMinKg ? ` · this sale is ${totalKg.toLocaleString()} kg` : ''}
                </p>
              ) : null}
            </div>
          ) : null}

          {isFactoryCust && selected ? (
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
          </div>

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
              <span>Net Payable</span>
              <span className="tabular-nums text-sm">₦{grossValue.toLocaleString()}</span>
            </div>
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
                disabled={saving || !activeItems.length || !hasCustomer || creditBlocked || belowMinKg || qtyExceeded || missingPrice}
              >
                {saving ? 'Saving…' : 'Record sale'}
              </Button>
            </div>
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

