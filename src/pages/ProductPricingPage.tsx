import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Pencil, Plus, Search, Tag } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NairaAmountInput } from '@/components/ui'
import CustomTable1 from '@/components/CustomTable1'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { hasPermission } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { useTranslation } from '@/i18n/LanguageContext'
import { fmtDozenPcs } from '@/lib/units'
import { cn } from '@/lib/utils'

type ProductRow = {
  id: number
  code: string
  name: string
  uom: string
  unitsPerDozen?: number | string | null
  sellingPrice?: number | string | null
  priceTiers?: Array<{ label: string; price: number }> | null
  averageWeight?: number | string | null
  qtyOnHand?: number
  stockValue?: number
  isActive?: boolean
}

type ProductFormState = {
  name: string
  averageWeight: string
}

const emptyForm = (): ProductFormState => ({
  name: '',
  averageWeight: '',
})

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function priceToInput(value: number | string | null | undefined) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return ''
  return String(n)
}

function perDozenOf(row: { unitsPerDozen?: number | string | null } | null | undefined) {
  const n = Number(row?.unitsPerDozen)
  return Number.isFinite(n) && n > 0 ? n : 12
}

function unitPriceFromDozen(pricePerDozen: number, perDozen: number) {
  if (!(pricePerDozen > 0) || !(perDozen > 0)) return 0
  return +(pricePerDozen / perDozen).toFixed(6)
}

function dozenPriceFromUnit(unitPrice: number, perDozen: number) {
  if (!(unitPrice > 0) || !(perDozen > 0)) return 0
  return +(unitPrice * perDozen).toFixed(2)
}

function qtyLabel(row: ProductRow) {
  const qty = Number(row.qtyOnHand) || 0
  const uom = String(row.uom || 'pcs').toLowerCase()
  if (uom === 'pcs' || uom === 'pc' || uom === 'unit' || uom === 'units') {
    return fmtDozenPcs(qty)
  }
  return `${qty.toLocaleString(undefined, { maximumFractionDigits: 3 })} ${row.uom || ''}`
}

function axiosErr(err: unknown, fallback: string) {
  const e = err as { response?: { data?: { err?: string; msg?: string } }; message?: string }
  return e.response?.data?.err || e.response?.data?.msg || e.message || fallback
}

export function ProductPricingPage() {
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const canManage =
    hasPermission(user, 'sales.create') || hasPermission(user, 'masters.manage')
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ProductRow | null>(null)
  const [priceTarget, setPriceTarget] = useState<ProductRow | null>(null)
  const [priceDraft, setPriceDraft] = useState('')
  const [tierDraft, setTierDraft] = useState<Array<{ label: string; price: string }>>([])
  const multiPricing = Boolean(user?.organization?.enableMultiPricing)
  const [form, setForm] = useState<ProductFormState>(emptyForm())
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const products = useQuery({
    queryKey: ['masters-products-pricing'],
    queryFn: async () => {
      const { data } = await api.get('/masters/products')
      return (data.data || []) as ProductRow[]
    },
  })

  const filtered = useMemo(() => {
    const rows = products.data || []
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        String(p.code || '')
          .toLowerCase()
          .includes(q),
    )
  }, [products.data, search])

  const totals = useMemo(() => {
    const rows = filtered
    const qty = rows.reduce((sum, r) => sum + (Number(r.qtyOnHand) || 0), 0)
    const value = rows.reduce((sum, r) => {
      const price = Number(r.sellingPrice) || 0
      const onHand = Number(r.qtyOnHand) || 0
      return sum + (Number(r.stockValue) || onHand * price)
    }, 0)
    return { qty, value, count: rows.length }
  }, [filtered])

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['masters-products-pricing'] })
    await qc.invalidateQueries({ queryKey: ['masters', 'products'] })
    await qc.invalidateQueries({ queryKey: ['sellable-batches'] })
    await qc.invalidateQueries({ queryKey: ['outlet-overview'] })
  }

  const saveProduct = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        isActive: true,
      }
      const avg = Number(form.averageWeight)
      if (Number.isFinite(avg) && avg > 0) payload.averageWeight = avg
      else if (editing) payload.averageWeight = 0

      if (editing) {
        const { data } = await api.patch(`/masters/products/${editing.id}`, payload)
        return data.data as ProductRow
      }
      const { data } = await api.post('/masters/products', payload)
      return data.data as ProductRow
    },
    onSuccess: async () => {
      setError('')
      setMessage(editing ? 'Product updated' : 'Product created')
      setFormOpen(false)
      setEditing(null)
      setForm(emptyForm())
      await invalidate()
    },
    onError: (err: unknown) => setError(axiosErr(err, 'Could not save product')),
  })

  const savePrice = useMutation({
    mutationFn: async ({ id, sellingPrice, priceTiers }: { id: number; sellingPrice?: number; priceTiers?: Array<{ label: string; price: number }> }) => {
      const payload: Record<string, unknown> = {}
      if (priceTiers) payload.priceTiers = priceTiers
      else if (sellingPrice !== undefined) payload.sellingPrice = sellingPrice
      const { data } = await api.patch(`/masters/products/${id}/selling-price`, payload)
      return data.data as ProductRow
    },
    onSuccess: async () => {
      setError('')
      setMessage('Price updated')
      setPriceTarget(null)
      setPriceDraft('')
      setTierDraft([])
      await invalidate()
    },
    onError: (err: unknown) => setError(axiosErr(err, 'Could not save price')),
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setError('')
    setFormOpen(true)
  }

  const openEdit = (row: ProductRow) => {
    setEditing(row)
    setForm({
      name: row.name || '',
      averageWeight:
        row.averageWeight != null && Number(row.averageWeight) > 0
          ? String(row.averageWeight)
          : '',
    })
    setError('')
    setFormOpen(true)
  }

  const openPrice = (row: ProductRow) => {
    setPriceTarget(row)
    const per = perDozenOf(row)
    const unit = Number(row.sellingPrice) || 0
    setPriceDraft(priceToInput(dozenPriceFromUnit(unit, per)))
    // Initialise tier draft from existing tiers, or start with 2 blank tiers
    if (row.priceTiers && row.priceTiers.length > 0) {
      setTierDraft(
        row.priceTiers.map((t) => ({
          label: t.label,
          price: priceToInput(dozenPriceFromUnit(Number(t.price), per)),
        })),
      )
    } else {
      setTierDraft([
        { label: 'Retail', price: unit > 0 ? priceToInput(dozenPriceFromUnit(unit, per)) : '' },
        { label: 'Wholesale', price: '' },
      ])
    }
    setError('')
  }

  const columns = useMemo<ColumnDef<ProductRow>[]>(
    () => [
      {
        id: 'product',
        header: () => t('Product'),
        cell: ({ row }) => (
          <div className="min-w-[160px] py-0.5">
            <p className="text-sm font-semibold text-zinc-900 leading-tight">{row.original.name}</p>
            <span className="mt-1 inline-flex items-center rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-zinc-500">
              {row.original.code}
            </span>
          </div>
        ),
      },
      {
        id: 'qty',
        header: () => <div className="text-right">{t('Stock')}</div>,
        cell: ({ row }) => {
          const onHand = Number(row.original.qtyOnHand) || 0
          return (
            <div className="text-right">
              <span
                className={cn(
                  'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium tabular-nums',
                  onHand > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500',
                )}
              >
                {qtyLabel(row.original)}
              </span>
            </div>
          )
        },
      },
      {
        id: 'avgWeight',
        header: () => <div className="text-right">{t('Avg weight')}</div>,
        cell: ({ row }) => {
          const w = Number(row.original.averageWeight)
          if (!Number.isFinite(w) || !(w > 0)) {
            return <div className="text-right text-xs text-zinc-400">—</div>
          }
          return (
            <div className="text-right text-xs tabular-nums font-medium text-zinc-700">
              {w.toLocaleString(undefined, { maximumFractionDigits: 3 })} g
            </div>
          )
        },
      },
      {
        id: 'price',
        header: () => <div className="text-right">{t('Price')}</div>,
        cell: ({ row }) => {
          const unit = Number(row.original.sellingPrice)
          const per = perDozenOf(row.original)
          const dozen = dozenPriceFromUnit(unit, per)
          const tiers = multiPricing ? row.original.priceTiers || [] : []
          if (tiers.length > 0) {
            return (
              <div className="space-y-0.5 text-right">
                {tiers.map((tier) => (
                  <p key={tier.label} className="text-[11px] tabular-nums text-zinc-800">
                    <span className="font-semibold text-zinc-600">{tier.label}</span>
                    {' '}
                    <span className="font-semibold text-zinc-900">
                      {money(dozenPriceFromUnit(Number(tier.price), per))}
                    </span>
                    <span className="text-zinc-400">/dz</span>
                  </p>
                ))}
              </div>
            )
          }
          if (!Number.isFinite(unit) || unit <= 0) {
            return (
              <div className="text-right">
                <span className="inline-flex rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                  Not set
                </span>
              </div>
            )
          }
          return (
            <div className="text-right leading-tight">
              <p className="text-xs tabular-nums font-semibold text-zinc-900">
                {money(dozen)}
                <span className="font-normal text-zinc-400">/dz</span>
              </p>
              <p className="text-[11px] tabular-nums text-zinc-500">{money(unit)}/pc</p>
            </div>
          )
        },
      },
      {
        id: 'value',
        header: () => <div className="text-right">{t('Stock value')}</div>,
        cell: ({ row }) => {
          const price = Number(row.original.sellingPrice) || 0
          const qty = Number(row.original.qtyOnHand) || 0
          const value = Number(row.original.stockValue) || qty * price
          return (
            <div className="text-right text-xs tabular-nums font-semibold text-zinc-900">
              {value > 0 ? money(value) : <span className="font-normal text-zinc-400">—</span>}
            </div>
          )
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-right">{t('Actions')}</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs font-medium gap-1 border-zinc-200 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors"
              disabled={!canManage}
              onClick={() => openPrice(row.original)}
            >
              <Tag className="size-3" />
              {t('Price')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs font-medium gap-1 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
              disabled={!canManage}
              onClick={() => openEdit(row.original)}
            >
              <Pencil className="size-3" />
              {t('Edit')}
            </Button>
          </div>
        ),
      },
    ],
    [canManage, multiPricing, t],
  )

  return (
    <PageLayout
      title={t('Product pricing')}
      description={t('Create products, set average weight, and price per dozen when ready.')}
      actions={
        canManage ? (
          <Button
            size="sm"
            className="h-8 px-3 text-xs font-semibold gap-1.5"
            onClick={openCreate}
          >
            <Plus className="size-3.5" />
            {t('Add product')}
          </Button>
        ) : null
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <SummaryTile label={t('Products')} value={String(totals.count)} />
          <SummaryTile label={t('Stock')} value={fmtDozenPcs(totals.qty)} />
          <SummaryTile label={t('Value')} value={money(totals.value)} />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search product or code')}
              className="pl-8 h-8 text-xs"
            />
          </div>
          {!canManage && (
            <p className="text-[11px] text-amber-700">
              {t('You can view prices but need sales access to change them.')}
            </p>
          )}
        </div>

        {(error || message) && (
          <p
            className={cn(
              'text-xs rounded-md px-3 py-2 border',
              error
                ? 'text-red-600 bg-red-50 border-red-100'
                : 'text-emerald-700 bg-emerald-50 border-emerald-100',
            )}
          >
            {error || message}
          </p>
        )}

        <div className="md:hidden space-y-1.5">
          {products.isLoading ? (
            <p className="py-6 text-center text-xs text-zinc-500">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">No products yet.</p>
          ) : (
            filtered.map((row) => {
              const perDz = perDozenOf(row)
              const dzPrice = dozenPriceFromUnit(Number(row.sellingPrice || 0), perDz)
              return (
                <div key={row.id} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-zinc-900">{row.name}</p>
                      <p className="text-[10px] text-zinc-500">
                        <span className="font-mono">{row.code}</span> · {qtyLabel(row)}
                      </p>
                    </div>
                    <p className="shrink-0 text-xs font-bold tabular-nums text-zinc-900">
                      {dzPrice > 0 ? `${money(dzPrice)}/dz` : '—'}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-[11px] gap-1"
                        onClick={() => openEdit(row)}
                      >
                        <Pencil className="size-3" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2 text-[11px] gap-1"
                        onClick={() => openPrice(row)}
                      >
                        <Tag className="size-3" />
                        Price
                      </Button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          {!products.isLoading && filtered.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">
              No products yet. Add your first product to get started.
            </p>
          ) : (
            <CustomTable1 data={filtered} columns={columns} loading={products.isLoading} />
          )}
        </div>
      </div>

      {/* Create / edit product */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) {
            setFormOpen(false)
            setEditing(null)
            setForm(emptyForm())
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit product' : 'Add product'}</DialogTitle>
            <DialogDescription>
              {editing
                ? `Update ${editing.name}. Set selling price separately with Price.`
                : 'Enter the product name and average weight. Price can be set later.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              setError('')
              setMessage('')
              if (!form.name.trim()) {
                setError('Name is required')
                return
              }
              saveProduct.mutate()
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="h-8 text-xs"
                placeholder="Product name"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Average weight (g)</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min={0}
                value={form.averageWeight}
                onChange={(e) => setForm((f) => ({ ...f, averageWeight: e.target.value }))}
                className="h-8 text-xs"
                placeholder="e.g. 12.5"
              />
            </div>

            {error && formOpen ? (
              <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-200">
                {error}
              </p>
            ) : null}

            <DialogFooter className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  setFormOpen(false)
                  setEditing(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs font-semibold"
                disabled={saveProduct.isPending || !form.name.trim()}
              >
                {saveProduct.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update price modal */}
      <Dialog
        open={Boolean(priceTarget)}
        onOpenChange={(open) => {
          if (!open) { setPriceTarget(null); setPriceDraft(''); setTierDraft([]) }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Update price · {priceTarget?.name}</DialogTitle>
            <DialogDescription>
              {multiPricing
                ? 'Enter each named price per dozen. The first tier is the default. Unit price is calculated automatically.'
                : 'Enter price per dozen. Unit price is calculated automatically.'}
            </DialogDescription>
          </DialogHeader>

          {multiPricing ? (
            /* ── Multi-tier mode ── */
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!priceTarget) return
                const per = perDozenOf(priceTarget)
                const tiers = tierDraft
                  .filter((t) => t.label.trim())
                  .map((t) => ({
                    label: t.label.trim(),
                    price: unitPriceFromDozen(Number(t.price), per),
                    dozen: Number(t.price),
                  }))
                if (tiers.length === 0) { setError('Add at least one price tier'); return }
                for (const t of tiers) {
                  if (!(t.dozen > 0) || !(t.price > 0)) { setError(`Price for "${t.label}" must be greater than zero`); return }
                }
                setError(''); setMessage('')
                savePrice.mutate({
                  id: priceTarget.id,
                  priceTiers: tiers.map((t) => ({ label: t.label, price: t.price })),
                })
              }}
              className="space-y-3"
            >
              <div className="space-y-2">
                {tierDraft.map((tier, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      className="h-8 text-xs flex-1"
                      placeholder="Label (e.g. Retail)"
                      value={tier.label}
                      onChange={(e) => setTierDraft((prev) => prev.map((t, j) => j === i ? { ...t, label: e.target.value } : t))}
                    />
                    <div className="w-36 shrink-0">
                      <NairaAmountInput
                        value={tier.price}
                        onChange={(price) => setTierDraft((prev) => prev.map((t, j) => j === i ? { ...t, price } : t))}
                        placeholder="per dozen"
                      />
                    </div>
                    <button
                      type="button"
                      className="text-zinc-400 hover:text-red-600 shrink-0"
                      onClick={() => setTierDraft((prev) => prev.filter((_, j) => j !== i))}
                    >✕</button>
                  </div>
                ))}
                <button
                  type="button"
                  className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:underline"
                  onClick={() => setTierDraft((prev) => [...prev, { label: '', price: '' }])}
                >+ Add tier</button>
              </div>
              {priceTarget && tierDraft.some((t) => Number(t.price) > 0) ? (
                <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[11px] space-y-1">
                  {tierDraft.filter((t) => t.label.trim() && Number(t.price) > 0).map((t) => (
                    <p key={t.label} className="text-zinc-500">
                      {t.label}: unit price{' '}
                      <span className="font-semibold tabular-nums text-zinc-900">
                        {money(unitPriceFromDozen(Number(t.price), perDozenOf(priceTarget)))}
                      </span>{' '}
                      / pc
                    </p>
                  ))}
                </div>
              ) : null}
              {error && priceTarget && <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-200">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => { setPriceTarget(null); setTierDraft([]) }}>Cancel</Button>
                <Button type="submit" size="sm" className="h-8 text-xs font-semibold" disabled={savePrice.isPending}>
                  {savePrice.isPending ? 'Saving…' : 'Save prices'}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            /* ── Single price mode ── */
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!priceTarget) return
                const pricePerDozen = Number(priceDraft)
                if (!(pricePerDozen > 0)) { setError('Price must be greater than zero'); return }
                const sellingPrice = unitPriceFromDozen(pricePerDozen, perDozenOf(priceTarget))
                if (!(sellingPrice > 0)) { setError('Price must be greater than zero'); return }
                setError(''); setMessage('')
                savePrice.mutate({ id: priceTarget.id, sellingPrice })
              }}
              className="space-y-3.5"
            >
              {priceTarget ? (
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs space-y-1">
                  <p className="font-semibold text-zinc-900">{priceTarget.name}</p>
                  <p className="text-zinc-500">
                    Stock {qtyLabel(priceTarget)}
                    {Number(priceTarget.sellingPrice) > 0
                      ? ` · Current ${money(dozenPriceFromUnit(Number(priceTarget.sellingPrice), perDozenOf(priceTarget)))}/dz`
                      : ''}
                  </p>
                </div>
              ) : null}
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Price per dozen</Label>
                <NairaAmountInput value={priceDraft} onChange={setPriceDraft} placeholder="0" required />
              </div>
              {priceTarget && Number(priceDraft) > 0 ? (
                <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[11px] space-y-1">
                  <p className="text-zinc-500">Unit price <span className="font-semibold tabular-nums text-zinc-900">{money(unitPriceFromDozen(Number(priceDraft), perDozenOf(priceTarget)))}</span> / pc</p>
                </div>
              ) : null}
              {error && priceTarget ? <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-200">{error}</p> : null}
              <DialogFooter>
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => { setPriceTarget(null); setPriceDraft('') }}>Cancel</Button>
                <Button type="submit" size="sm" className="h-8 text-xs font-semibold" disabled={savePrice.isPending}>
                  {savePrice.isPending ? 'Saving…' : 'Save price'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </PageLayout>
  )
}

function SummaryTile({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-zinc-200 bg-white px-3 py-2.5 shadow-xs',
        className,
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900">{value}</p>
    </div>
  )
}
