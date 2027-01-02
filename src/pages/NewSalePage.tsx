import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Check,
  Printer,
  AlertTriangle,
  FileText,
  ChevronDown,
  Recycle,
  Layers,
} from 'lucide-react'
import { api } from '@/lib/api'
import { getEffectiveOrgId } from '@/lib/auth'
import { useAuthStore } from '@/stores/auth-store'
import { PageLayout } from '@/components/PageLayout'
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
import { RecycledSaleForm } from '@/pages/sales/RecycledSaleForm'
import { CrushedSaleForm } from '@/pages/sales/CrushedSaleForm'
import { money, type SaleCustomer as Customer } from '@/pages/sales/shared'
import {
  dozenCount,
  dozenPriceFromUnit,
  isPieceUom,
  pcsFromDozen,
  perDozenOf,
  qtyDozenLabel,
} from '@/lib/units'

type SellableBatch = {
  id: number
  batchNumber: string
  productId: number | null
  productCode: string | null
  productName: string | null
  qtyAvailable: number
  uom: string
  locationId: number | null
  locationName: string | null
  unitCost: number | null
  sellingPrice?: number | null
  standardPrice?: number | null
  dozenPrice?: number | null
  unitsPerDozen?: number | null
  priceTiers?: Array<{ label: string; price: number; dozen?: number }> | null
  // API now returns one row per product with all contributing batches embedded
  batches?: {
    batchId: number
    batchNumber: string
    businessDate: string | null
    qty: number
  }[]
}

type SellableProduct = {
  key: string
  productId: number | null
  productCode: string | null
  productName: string
  qtyAvailable: number
  uom: string
  locationName: string | null
  unitCost: number | null
  sellingPrice: number | null
  standardPrice: number | null
  dozenPrice: number | null
  unitsPerDozen: number
  priceTiers: Array<{ label: string; price: number; dozen?: number }>
  batches: SellableBatch[]
}

type ProductSaleInput = {
  dozen: string
  tierIndex?: string
}

// Customer type imported from ./sales/shared

type DistributorCreditView = {
  creditLimit: number
  outstanding: number
  availableCredit: number
  utilizationPercent: number
  status: 'GREEN' | 'YELLOW' | 'RED'
  overdueCount: number
  overdueAmount: number
  minOrderQty?: number
  distributorKind?: string
  advanceBalance?: number
  paymentTermsDays?: number
}

// money() imported from ./sales/shared

function round2(n: number) {
  return +Number(n || 0).toFixed(2)
}

function round3(n: number) {
  return +Number(n || 0).toFixed(3)
}

function saleLineTotal(qty: number, dozenPrice: number, pieceUom: boolean, perDozen: number, unitPrice?: number) {
  if (pieceUom) return round2((perDozen > 0 ? qty / perDozen : 0) * dozenPrice)
  return round2(qty * (unitPrice ?? dozenPrice))
}

function productStockKey(batch: Pick<SellableBatch, 'productId' | 'productName' | 'uom'>) {
  return `${batch.productId ?? 'none'}::${batch.productName || 'Finished Product'}::${batch.uom || 'pcs'}`
}

function priceTiersOf(row: { priceTiers?: Array<{ label: string; price: number; dozen?: number }> | null }) {
  return (row.priceTiers || []).filter((tier) => String(tier.label || '').trim() && Number(tier.price) > 0)
}

/** Dozen price straight from the API row/tier — the client never rebuilds it from a unit price. */
function dozenPriceForSale(
  product: Pick<SellableProduct, 'dozenPrice' | 'priceTiers' | 'unitsPerDozen'>,
  input: ProductSaleInput | undefined,
  multiPricing: boolean,
) {
  const tiers = priceTiersOf(product)
  if (multiPricing && tiers.length > 0) {
    const idx = Number(input?.tierIndex)
    const chosen = Number.isInteger(idx) && tiers[idx] ? tiers[idx] : tiers[0]
    if (chosen?.dozen && chosen.dozen > 0) return chosen.dozen
    return dozenPriceFromUnit(Number(chosen.price) || 0, product.unitsPerDozen)
  }
  if (product.dozenPrice && product.dozenPrice > 0) return product.dozenPrice
  return 0
}
function unitPriceForSale(
  product: Pick<SellableProduct, 'standardPrice' | 'sellingPrice' | 'priceTiers'>,
  input: ProductSaleInput | undefined,
  multiPricing: boolean,
) {
  const tiers = priceTiersOf(product)
  if (multiPricing && tiers.length > 0) {
    const idx = Number(input?.tierIndex)
    const chosen = Number.isInteger(idx) && tiers[idx] ? tiers[idx] : tiers[0]
    return Number(chosen.price) || 0
  }
  return Number(product.standardPrice ?? product.sellingPrice) || 0
}

function accumulateSellableProducts(rows: SellableBatch[]): SellableProduct[] {
  // API returns one row per product with embedded batches[] in FIFO order.
  // We just map directly — no need to group anymore.
  return rows
    .map((row) => {
      // Build the batches list: prefer the embedded batches[] array from the API,
      // fall back to a single synthetic entry using the top-level batchNumber.
      const batchList: SellableProduct['batches'] =
        row.batches && row.batches.length > 0
          ? row.batches.map((b) => ({
              id: b.batchId,
              batchNumber: b.batchNumber,
              productId: row.productId,
              productCode: row.productCode,
              productName: row.productName,
              qtyAvailable: b.qty,
              uom: row.uom,
              locationId: row.locationId,
              locationName: row.locationName,
              unitCost: row.unitCost,
              sellingPrice: row.sellingPrice ?? null,
              standardPrice: row.standardPrice ?? null,
              unitsPerDozen: row.unitsPerDozen ?? null,
              priceTiers: priceTiersOf(row),
            }))
          : row.batchNumber
            ? [
                {
                  id: row.id,
                  batchNumber: row.batchNumber,
                  productId: row.productId,
                  productCode: row.productCode,
                  productName: row.productName,
                  qtyAvailable: row.qtyAvailable,
                  uom: row.uom,
                  locationId: row.locationId,
                  locationName: row.locationName,
                  unitCost: row.unitCost,
                  sellingPrice: row.sellingPrice ?? null,
                  standardPrice: row.standardPrice ?? null,
                  unitsPerDozen: row.unitsPerDozen ?? null,
                  priceTiers: priceTiersOf(row),
                },
              ]
            : []

      const key = productStockKey(row)
      return {
        key,
        productId: row.productId,
        productCode: row.productCode,
        productName: row.productName || 'Finished Product',
        qtyAvailable: row.qtyAvailable,
        uom: row.uom || 'pcs',
        locationName: row.locationName,
        unitCost: row.unitCost,
        sellingPrice: row.sellingPrice ?? null,
        standardPrice: row.standardPrice ?? null,
        dozenPrice: row.dozenPrice ?? null,
        unitsPerDozen: perDozenOf(row.unitsPerDozen),
        priceTiers: priceTiersOf(row),
        batches: batchList,
      } as SellableProduct
    })
    .sort((a, b) => a.productName.localeCompare(b.productName))
}

function allocateQtyToBatches(
  product: SellableProduct,
  qty: number,
  pricing?: { unitPrice?: number; dozenPrice?: number; tierLabel?: string | null },
) {
  // Backend handles FIFO internally — send one line per product.
  // batchNumber is kept as a hint (oldest batch) so the backend can validate
  // and resolve the product even if productId is missing.
  // Piece goods bill by the dozen price only; non-piece goods still carry a unit price.
  const firstBatch = product.batches[0]
  const base = {
    productId: product.productId,
    batchNumber: firstBatch?.batchNumber ?? undefined,
    qty: round3(qty),
  }
  const line = isPieceUom(product.uom)
    ? {
        ...base,
        ...(pricing?.dozenPrice && pricing.dozenPrice > 0 ? { dozenPrice: pricing.dozenPrice } : {}),
        ...(pricing?.tierLabel ? { tierLabel: pricing.tierLabel } : {}),
      }
    : {
        ...base,
        ...(pricing?.unitPrice && pricing.unitPrice > 0 ? { unitPrice: pricing.unitPrice } : {}),
      }
  return { lines: [line], remaining: 0 }
}

export function NewSalePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const orgId = getEffectiveOrgId(user)
  const isAdminUser = user?.roleCode === 'ADMIN' || Boolean(user?.isPlatformAdmin)
  const canGiveDiscount = isAdminUser || Boolean(user?.organization?.allowSalesDiscount)
  const multiPricing = Boolean(user?.organization?.enableMultiPricing)
  const allowRawMaterialSale =
    Boolean(user?.organization?.allowRawMaterialSale) ||
    Boolean(user?.organization?.allowPelletSaleToProduction) ||
    Boolean(user?.isPlatformAdmin)
  const allowCrushedMaterialSale = Boolean(user?.organization?.allowCrushedMaterialSale)
  const maxDiscountPercent = Number(user?.organization?.maxDiscountPercent || 0)
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const isPelletRoute =
    location.pathname.startsWith('/pellet-sales') || location.pathname.startsWith('/crushed-sales')
  const isCrushedRoute = location.pathname.startsWith('/crushed-sales') || searchParams.get('tab') === 'crushed'
  const materialSalesPath = isPelletRoute ? '/pellet-sales' : '/sales'
  const [saleTab, setSaleTab] = useState<'finished' | 'recycled' | 'crushed'>(
    isCrushedRoute && allowCrushedMaterialSale
      ? 'crushed'
      : searchParams.get('tab') === 'recycled' || (isPelletRoute && allowRawMaterialSale)
        ? 'recycled'
        : isPelletRoute && allowCrushedMaterialSale
          ? 'crushed'
          : 'finished',
  )
  const initialCustomerParam = searchParams.get('distributor') || searchParams.get('customer') || ''

  const [customerId, setCustomerId] = useState(initialCustomerParam)
  const [customerSearch, setCustomerSearch] = useState('')
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false)
  const [discount, setDiscount] = useState('0')
  const [amountPaid, setAmountPaid] = useState('')
  const [advanceApplied, setAdvanceApplied] = useState('')
  const [notes, setNotes] = useState('')
  const [itemSearch, setItemSearch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    saleNumber: string
    amountPaid: number
    shopTransfer?: boolean
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const customerPickerRef = useRef<HTMLDivElement>(null)

  // Map of product key -> { qty, unitPrice }
  const [productInputs, setProductInputs] = useState<Record<string, ProductSaleInput>>({})

  const customers = useQuery({
    queryKey: ['customers', orgId],
    queryFn: async () => {
      const { data } = await api.get('/distributors')
      return data.data as Customer[]
    },
  })

  const sellable = useQuery({
    queryKey: ['sellable-batches', orgId],
    queryFn: async () => {
      const { data } = await api.get('/sales/sellable-batches')
      return data.data as SellableBatch[]
    },
  })

  // Match customer param to customer ID if code was passed (ignore sister factories on finished-goods sales)
  useEffect(() => {
    if (!customers.data?.length || !initialCustomerParam) return
    const found = customers.data.find(
      (c) =>
        String(c.distributorKind || '').toUpperCase() !== 'FACTORY' &&
        (String(c.id) === String(initialCustomerParam) || c.code === initialCustomerParam),
    )
    if (found && String(customerId) !== String(found.id)) {
      setCustomerId(String(found.id))
    }
  }, [customers.data, initialCustomerParam, customerId])

  const selectedCustomer = (customers.data ?? []).find((c) => String(c.id) === String(customerId))
  const selectedIsDistributor = selectedCustomer?.customerType === 'DISTRIBUTOR'

  const distributorCredit = useQuery({
    queryKey: ['distributor-credit', orgId, selectedCustomer?.code],
    enabled: Boolean(selectedIsDistributor && selectedCustomer?.code),
    queryFn: async () => {
      const { data } = await api.get(`/distributors/${selectedCustomer!.code}`)
      const profile = data.data as {
        minOrderQty?: number
        distributorKind?: string
        advanceBalance?: number
        paymentTermsDays?: number
        ledger?: { advance?: number }
        credit: DistributorCreditView & {
          available?: number
          atLimit?: boolean
          advanceBalance?: number
          paymentTermsDays?: number
        }
      }
      const credit = profile.credit
      const utilization = Number(credit.utilizationPercent || 0)
      return {
        creditLimit: Number(credit.creditLimit || 0),
        outstanding: Number(credit.outstanding || 0),
        availableCredit: Number(credit.available ?? credit.availableCredit ?? 0),
        utilizationPercent: utilization,
        status: (credit.atLimit || utilization >= 100
          ? 'RED'
          : utilization >= 80
            ? 'YELLOW'
            : 'GREEN') as 'GREEN' | 'YELLOW' | 'RED',
        overdueCount: Number(credit.overdueCount || 0),
        overdueAmount: Number(credit.overdueAmount || 0),
        // Gross ADVANCE wallet available to apply on a sale (not netted display)
        advanceBalance: Number(
          profile.ledger?.advance ??
          (credit as { advanceGross?: number }).advanceGross ??
          profile.advanceBalance ??
          credit.advanceBalance ??
          0,
        ),
        paymentTermsDays: Number(
          profile.paymentTermsDays ?? credit.paymentTermsDays ?? 14,
        ),
        minOrderQty: Number(profile.minOrderQty || 0),
        distributorKind: profile.distributorKind,
      } as DistributorCreditView
    },
  })

  useEffect(() => {
    function handleOutside(e: MouseEvent | TouchEvent) {
      if (!customerPickerRef.current?.contains(e.target as Node)) {
        setCustomerMenuOpen(false)
      }
    }
    if (customerMenuOpen) {
      document.addEventListener('mousedown', handleOutside)
      document.addEventListener('touchstart', handleOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [customerMenuOpen])

  // When switching distributor, clear advance application
  useEffect(() => {
    if (!selectedIsDistributor) {
      setAdvanceApplied('')
    }
  }, [selectedIsDistributor, selectedCustomer?.id])

  const filteredCustomers = useMemo(() => {
    const list = (customers.data || []).filter(
      (c) => String(c.distributorKind || '').toUpperCase() !== 'FACTORY',
    )
    const q = customerSearch.trim().toLowerCase()
    const filtered = !q
      ? list
      : list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.code && c.code.toLowerCase().includes(q)) ||
          (c.phone && c.phone.toLowerCase().includes(q)),
      )
    // Keep the selected customer visible even if search excludes them
    if (customerId) {
      const selected = list.find((c) => String(c.id) === String(customerId))
      if (selected && !filtered.some((c) => c.id === selected.id)) {
        return [selected, ...filtered]
      }
    }
    return filtered
  }, [customers.data, customerSearch, customerId])

  const products = useMemo(
    () => accumulateSellableProducts(sellable.data || []),
    [sellable.data],
  )

  useEffect(() => {
    if (!products.length) return
    setProductInputs((prev) => {
      const next = { ...prev }
      for (const product of products) {
        if (!next[product.key]) next[product.key] = { dozen: '', tierIndex: '0' }
      }
      return next
    })
  }, [products])

  const patchInput = (productKey: string, patch: Partial<ProductSaleInput>) => {
    setProductInputs((prev) => ({
      ...prev,
      [productKey]: {
        ...(prev[productKey] || { dozen: '', tierIndex: '0' }),
        ...patch,
      },
    }))
  }

  const handleMaxQty = (product: SellableProduct) => {
    if (!isPieceUom(product.uom)) {
      patchInput(product.key, { dozen: String(product.qtyAvailable) })
      return
    }
    const dz = dozenCount(product.qtyAvailable, product.unitsPerDozen)
    patchInput(product.key, {
      dozen: dz ? String(dz) : '',
    })
  }

  const handleClearQty = (productKey: string) => {
    patchInput(productKey, { dozen: '' })
  }

  const activeLines = useMemo(() => {
    if (!products.length) return []
    const list = []
    for (const product of products) {
      const input = productInputs[product.key]
      const qtyNum = isPieceUom(product.uom)
        ? pcsFromDozen(input?.dozen || 0, product.unitsPerDozen)
        : Number(input?.dozen) || 0
      if (qtyNum > 0) {
        const piece = isPieceUom(product.uom)
        const dozenPriceNum = dozenPriceForSale(product, input, multiPricing)
        const tiers = multiPricing ? priceTiersOf(product) : []
        const tierIdx = Number(input?.tierIndex)
        const chosenTier = multiPricing && tiers.length > 0
          ? (Number.isInteger(tierIdx) && tiers[tierIdx] ? tiers[tierIdx] : tiers[0])
          : null
        const unitPriceNum = piece ? 0 : unitPriceForSale(product, input, multiPricing)
        list.push({
          product,
          qty: qtyNum,
          unitPrice: unitPriceNum || undefined,
          dozenPrice: dozenPriceNum,
          tierLabel: chosenTier ? chosenTier.label : null,
          lineTotal: saleLineTotal(qtyNum, dozenPriceNum, piece, product.unitsPerDozen, unitPriceNum || undefined),
          lineCost: qtyNum * (product.unitCost || 0),
        })
      }
    }
    return list
  }, [products, productInputs, multiPricing])

  const computed = useMemo(() => {
    let subtotal = 0
    let cost = 0
    let totalQty = 0
    for (const line of activeLines) {
      subtotal += line.lineTotal
      cost += line.lineCost
      totalQty += line.qty
    }
    const disc = Number(discount) || 0
    const total = Math.max(0, subtotal - disc)
    const margin = subtotal - disc - cost
    const cash = Number(amountPaid) || 0
    const advance = Number(advanceApplied) || 0
    const paidNow = cash + advance
    return {
      subtotal,
      cost,
      total,
      margin,
      marginPercent: subtotal - disc > 0 ? (margin / (subtotal - disc)) * 100 : 0,
      cash,
      advance,
      paidNow,
      balance: total - paidNow,
      qty: totalQty,
      itemCount: activeLines.length,
    }
  }, [activeLines, discount, amountPaid, advanceApplied])

  const filteredProducts = useMemo(() => {
    const q = itemSearch.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) =>
        p.productName.toLowerCase().includes(q) ||
        (p.productCode && p.productCode.toLowerCase().includes(q)) ||
        (p.locationName && p.locationName.toLowerCase().includes(q)),
    )
  }, [products, itemSearch])

  const credit = distributorCredit.data
  const isShopIssue =
    String(
      selectedCustomer?.distributorKind || credit?.distributorKind || '',
    ).toUpperCase() === 'SHOP'
  const isFactoryBuyer =
    String(
      selectedCustomer?.distributorKind || credit?.distributorKind || '',
    ).toUpperCase() === 'FACTORY'
  const thisSaleDue = isShopIssue ? 0 : Math.max(0, computed.balance)
  const projectedOutstanding = (credit?.outstanding || 0) + thisSaleDue
  const creditBlocked = Boolean(
    !isShopIssue &&
    !(isFactoryBuyer && Number(credit?.creditLimit || 0) <= 0.001) &&
    selectedIsDistributor &&
    credit &&
    thisSaleDue > 0.001 &&
    projectedOutstanding > credit.creditLimit + 0.001,
  )
  const minOrderQty = Number(
    credit?.minOrderQty ?? selectedCustomer?.minOrderQty ?? 0,
  )
  const belowMin = Boolean(
    !isShopIssue &&
    selectedIsDistributor &&
    minOrderQty > 0 &&
    computed.qty + 0.0001 < minOrderQty,
  )
  const stockExceeded = activeLines.some((line) => line.qty > line.product.qtyAvailable + 0.0001)
  const canSubmit = Boolean(
    customerId && activeLines.length > 0 && !saving && !creditBlocked && !belowMin && !stockExceeded,
  )
  const submitBlockedReason = !customerId
    ? 'Select a customer first.'
    : activeLines.length === 0
      ? 'Enter a quantity on at least one product.'
      : stockExceeded
        ? 'Quantity is more than the available stock.'
      : belowMin
        ? `This customer’s minimum is ${qtyDozenLabel(minOrderQty, 'pcs')}. You currently have ${qtyDozenLabel(computed.qty, 'pcs')}.`
        : creditBlocked
          ? 'This sale would exceed their credit limit. Collect more payment or reduce the order.'
          : saving
            ? isShopIssue
              ? 'Transferring stock…'
              : 'Recording sale…'
            : null

  const submit = async () => {
    setError(null)
    setSaving(true)
    try {
      const termsDays = Number(
        credit?.paymentTermsDays ?? selectedCustomer?.paymentTermsDays ?? 14,
      )
      const saleType = isShopIssue
        ? 'SHOP_TRANSFER'
        : computed.balance <= 0.001
          ? 'CASH'
          : selectedIsDistributor
            ? `NET_${termsDays}`
            : 'CREDIT'

      const saleLines = []
      for (const line of activeLines) {
        const allocated = allocateQtyToBatches(
          line.product,
          line.qty,
          isShopIssue
            ? undefined
            : { unitPrice: line.unitPrice, dozenPrice: line.dozenPrice, tierLabel: line.tierLabel },
        )
        if (allocated.remaining > 0.0001) {
          setError(
            `Only ${qtyDozenLabel(line.qty - allocated.remaining, line.product.uom, line.product.unitsPerDozen)} of ${line.product.productName} is available.`,
          )
          setSaving(false)
          return
        }
        saleLines.push(...allocated.lines)
      }

      const { data } = await api.post('/sales', {
        customerId: Number(customerId),
        saleType,
        lines: saleLines,
        discount: isShopIssue || !canGiveDiscount ? 0 : Number(discount) || 0,
        amountPaid: isShopIssue ? 0 : Number(amountPaid) || 0,
        advanceApplied: isShopIssue ? 0 : Number(advanceApplied) || 0,
        notes,
        confirmLowMargin: true,
      })
      setResult({
        saleNumber: data.saleNumber,
        amountPaid: isShopIssue
          ? 0
          : (Number(amountPaid) || 0) + (Number(advanceApplied) || 0),
        shopTransfer: Boolean(data.shopTransfer) || isShopIssue,
      })
      queryClient.invalidateQueries({ queryKey: ['sales'] })
      queryClient.invalidateQueries({ queryKey: ['sales-overview'] })
      queryClient.invalidateQueries({ queryKey: ['sellable-batches'] })
      queryClient.invalidateQueries({ queryKey: ['inventory-overview'] })
      queryClient.invalidateQueries({ queryKey: ['distributors'] })
      queryClient.invalidateQueries({ queryKey: ['distributor'] })
      queryClient.invalidateQueries({ queryKey: ['distributor-credit'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    } catch (err: unknown) {
      const res = (err as { response?: { data?: Record<string, unknown> } }).response
      const body = res?.data
      if (body && body.code === 'CREDIT_LIMIT_EXCEEDED') {
        setError(String(body.err || body.message || 'Credit limit reached'))
      } else if (body && body.code === 'BELOW_MIN_ORDER_QTY') {
        setError(String(body.err || 'This sale is below the distributor minimum'))
      } else if (body && body.errors) {
        setError(Object.values(body.errors as Record<string, string>).join(' · '))
      } else {
        setError(String((body && body.err) || 'Could not record the sale'))
      }
    } finally {
      setSaving(false)
    }
  }

  if (result) {
    const transferDone = Boolean(result.shopTransfer)
    return (
      <PageLayout
        title={transferDone ? 'Stock transferred' : 'Sale recorded'}
        description={
          transferDone
            ? `Transfer #${result.saleNumber} — goods moved to the shop`
            : `Invoice #${result.saleNumber} created successfully`
        }
        back={true}
        backLabel="Back to sales"
        onBack={() => navigate(materialSalesPath)}
      >
        <div className="max-w-xl mx-auto rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs text-center">
          <div className="mx-auto size-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
            <Check className="size-6" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            {transferDone ? 'Transfer confirmed' : 'Sale Confirmed'}
          </h2>
          <p className="font-mono text-sm font-semibold text-[var(--accent-strong)] mt-1">
            {result.saleNumber}
          </p>
          <p className="text-xs text-zinc-500 mt-2">
            {transferDone
              ? 'Factory stock was reduced. No money was recorded here — the shop seller will record the sale at the stall.'
              : 'The finished goods inventory balances have been deducted and customer ledger updated.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {!transferDone && (
              <Button size="sm" className="h-8 font-semibold gap-1.5" asChild>
                <Link to={`${materialSalesPath}/${result.saleNumber}/invoice`}>
                  <Printer className="size-3.5" /> Print invoice
                </Link>
              </Button>
            )}
            {!transferDone && result.amountPaid > 0.001 && (
              <Button variant="outline" size="sm" className="h-8 font-semibold gap-1.5" asChild>
                <Link to={`${materialSalesPath}/${result.saleNumber}/receipt`}>
                  <Printer className="size-3.5" /> Print receipt
                </Link>
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-8 font-semibold gap-1.5" asChild>
              <Link to={`${materialSalesPath}/${result.saleNumber}`}>
                <FileText className="size-3.5" /> {transferDone ? 'Open transfer' : 'Open sale'}
              </Link>
            </Button>
            <Button variant="ghost" size="sm" className="h-8 font-semibold" onClick={() => navigate(materialSalesPath)}>
              All sales
            </Button>
          </div>
        </div>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title={isShopIssue ? 'Issue stock to shop' : isPelletRoute ? 'New material sale' : 'New sale'}
      description={
        isShopIssue
          ? 'Move finished goods to the market shop — no invoice or payment. The stall records sales.'
          : isPelletRoute
            ? 'Sell pellet, raw, or crushed material to a customer.'
            : 'Select products and enter quantity & price — stock is the total of that product, not each production lot'
      }
      back={true}
      backLabel="Back to sales"
      onBack={() => navigate(materialSalesPath)}
    >
      {!isShopIssue && isPelletRoute && allowRawMaterialSale && allowCrushedMaterialSale ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/80 p-1.5">
          <div className="grid w-full sm:w-auto grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setSaleTab('recycled')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                saleTab === 'recycled'
                  ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/80'
                  : 'text-zinc-500 hover:bg-white/60 hover:text-zinc-900'
              }`}
            >
              <Recycle className={`size-3.5 ${saleTab === 'recycled' ? 'text-emerald-600' : 'text-zinc-400'}`} />
              <span>Pellet / Recycled</span>
            </button>
            <button
              type="button"
              onClick={() => setSaleTab('crushed')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                saleTab === 'crushed'
                  ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/80'
                  : 'text-zinc-500 hover:bg-white/60 hover:text-zinc-900'
              }`}
            >
              <Layers className={`size-3.5 ${saleTab === 'crushed' ? 'text-amber-600' : 'text-zinc-400'}`} />
              <span>Crushed stock</span>
            </button>
          </div>
          <p className="hidden sm:block pr-2 text-[11px] text-zinc-500">
            {saleTab === 'recycled'
              ? 'Sell finished pellets from recycle store'
              : 'Sell crushed flakes to material customers'}
          </p>
        </div>
      ) : null}

      {isPelletRoute && !allowRawMaterialSale && !allowCrushedMaterialSale ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Pellet, raw, and crushed sales are turned off for this factory.
        </p>
      ) : saleTab === 'crushed' && allowCrushedMaterialSale && !isShopIssue ? (
        <CrushedSaleForm
          onSuccess={(info) => setResult(info)}
        />
      ) : saleTab === 'recycled' && allowRawMaterialSale && !isShopIssue ? (
        <RecycledSaleForm
          onSuccess={(info) => setResult(info)}
        />
      ) : isPelletRoute ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          No pellet, raw, or crushed sale type is available for this factory.
        </p>
      ) : (
      <div className="grid gap-6 grid-cols-1 lg:grid-cols-12">
        {/* Left Column: Goods for Sale with Direct Quantity & Price Input */}
        <div className="order-2 lg:order-1 lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-3.5 rounded-xl border border-zinc-200/80 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900">Available Goods</h2>
                {activeLines.length > 0 && (
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200/60">
                    {activeLines.length} product{activeLines.length === 1 ? '' : 's'} in sale (
                    {qtyDozenLabel(
                      computed.qty,
                      activeLines.length === 1 ? activeLines[0].product.uom : 'pcs',
                      activeLines.length === 1 ? activeLines[0].product.unitsPerDozen : 12,
                    )}
                    )
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500">
                Available finished goods, added together by product
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400 pointer-events-none" />
              <Input
                type="text"
                placeholder="Search product..."
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                className="pl-8 text-xs h-8"
              />
            </div>
          </div>

          {sellable.isLoading && (
            <div className="py-12 text-center text-xs text-zinc-400">
              Loading sellable products…
            </div>
          )}

          {!sellable.isLoading && filteredProducts.length === 0 && (
            <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-zinc-800">
                {products.length === 0
                  ? 'No sellable inventory available'
                  : 'No matching items found'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {products.length === 0
                  ? 'Produce finished goods to make them available for sale.'
                  : 'Try searching with a different keyword.'}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredProducts.map((product) => {
              const per = perDozenOf(product.unitsPerDozen)
              const pieceUom = isPieceUom(product.uom)
              const input = productInputs[product.key] || { dozen: '', tierIndex: '0' }
              const availableDozen = dozenCount(product.qtyAvailable, per)
              const enteredDozen = Number(input.dozen) || 0
              const enteredQty = pieceUom ? pcsFromDozen(enteredDozen, per) : enteredDozen
              const isSelected = enteredQty > 0
              const tiers = multiPricing ? priceTiersOf(product) : []
              const dozenPrice = dozenPriceForSale(product, input, multiPricing)
              const unitPriceNum = pieceUom ? 0 : unitPriceForSale(product, input, multiPricing)
              const lineTotal = saleLineTotal(enteredQty, unitPriceNum, pieceUom, per)
              const costTotal = enteredQty * (product.unitCost || 0)
              const lineMargin = lineTotal - costTotal
              const lineMarginPct = lineTotal > 0 ? (lineMargin / lineTotal) * 100 : 0
              const isExceeded = pieceUom
                ? enteredDozen > availableDozen
                : enteredQty > product.qtyAvailable
              const costPerDozen =
                product.unitCost != null ? dozenPriceFromUnit(product.unitCost, per) : null
              const inputClass = `h-8 text-xs font-semibold tabular-nums ${isExceeded
                ? 'border-red-400 focus-visible:ring-red-400 bg-red-50/50'
                : isSelected
                  ? 'border-emerald-400 focus-visible:ring-emerald-400 bg-white'
                  : ''
                }`

              return (
                <div
                  key={product.key}
                  className={`rounded-xl border p-3.5 transition-all duration-150 flex flex-col justify-between ${isSelected
                    ? 'border-emerald-500 bg-emerald-50/20 shadow-xs ring-1 ring-emerald-500/20'
                    : 'border-zinc-200/80 bg-white hover:border-zinc-300 shadow-2xs'
                    }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5 mb-1.5">
                      <span className="font-mono text-[11px] font-bold text-[var(--accent-strong)] bg-zinc-100 px-2 py-0.5 rounded">
                        {product.productCode || 'Product'}
                      </span>
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/70 border border-emerald-300 px-1.5 py-0.5 rounded-full">
                          <Check className="size-2.5" /> In Order
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-zinc-400">
                          {product.locationName || 'Finished store'}
                        </span>
                      )}
                    </div>

                    <h3 className="font-semibold text-xs text-zinc-900 line-clamp-1">
                      {product.productName}
                    </h3>

                    <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
                      <span>
                        Available:{' '}
                        <strong className="text-zinc-800">
                          {qtyDozenLabel(product.qtyAvailable, product.uom, per)}
                        </strong>
                      </span>
                      {pieceUom && costPerDozen != null && costPerDozen > 0 && (
                        <span>
                          Cost: <strong className="text-zinc-700">{money(costPerDozen)}/dz</strong>
                        </span>
                      )}
                      {!pieceUom && product.unitCost != null && (
                        <span>
                          Cost: <strong className="text-zinc-700">{money(product.unitCost)}/{product.uom}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-zinc-100">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        {pieceUom ? 'Dozen & price' : 'Quantity & price'}
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMaxQty(product)}
                          className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        >
                          Max
                        </button>
                        {isSelected && (
                          <button
                            type="button"
                            onClick={() => handleClearQty(product.key)}
                            className="text-[10px] text-zinc-400 hover:text-red-600 cursor-pointer ml-1"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-2">
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                          {pieceUom ? 'Dozen' : 'Qty'}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          max={pieceUom ? availableDozen : product.qtyAvailable}
                          step={pieceUom ? '1' : 'any'}
                          placeholder="0"
                          value={input.dozen}
                          onChange={(e) => patchInput(product.key, { dozen: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                          {isShopIssue ? 'Type' : pieceUom ? 'Price / dz' : 'Unit price'}
                        </label>
                        {!isShopIssue && tiers.length > 0 ? (
                          <Select
                            value={input.tierIndex || '0'}
                            onValueChange={(tierIndex) => patchInput(product.key, { tierIndex })}
                          >
                            <SelectTrigger className="h-8 text-xs font-semibold">
                              <SelectValue placeholder="Choose price" />
                            </SelectTrigger>
                            <SelectContent>
                              {tiers.map((tier, index) => {
                                const tierDozen = tier.dozen && tier.dozen > 0 ? tier.dozen : dozenPriceFromUnit(Number(tier.price), per)
                                const priceLabel = pieceUom ? `${money(tierDozen)}/dz` : money(Number(tier.price))
                                return (
                                  <SelectItem key={`${tier.label}-${index}`} value={String(index)}>
                                    <span className="tabular-nums">{priceLabel}</span>
                                    <span className="text-zinc-500"> · {tier.label}</span>
                                  </SelectItem>
                                )
                              })}
                            </SelectContent>
                          </Select>
                        ) : (
                        <div
                          className={`h-8 px-2.5 flex items-center rounded-md border text-xs font-semibold tabular-nums ${isShopIssue
                            ? 'border-sky-200 bg-sky-50 text-sky-900'
                            : dozenPrice > 0 || unitPriceNum > 0
                              ? 'border-zinc-200 bg-zinc-50 text-zinc-900'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                        >
                          {isShopIssue
                            ? 'Transfer'
                            : pieceUom
                              ? dozenPrice > 0
                                ? money(dozenPrice)
                                : 'No price'
                              : unitPriceNum > 0
                                ? money(unitPriceNum)
                                : 'No price'}
                        </div>
                        )}
                      </div>
                    </div>
                    {isExceeded && (
                      <p className="text-[10px] text-red-600 mt-0.5">
                        Exceeds stock ({qtyDozenLabel(product.qtyAvailable, product.uom, per)})
                      </p>
                    )}
                    {!isShopIssue && unitPriceNum <= 0 && (
                      <p className="text-[10px] text-amber-700 mt-0.5">
                        Set this on Product pricing first
                      </p>
                    )}

                    {/* Live Line Calculation */}
                    {isSelected && (
                      <div className="mt-2.5 pt-2 border-t border-emerald-200/50 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-emerald-800">
                          {isShopIssue
                            ? qtyDozenLabel(enteredQty, product.uom, per)
                            : money(lineTotal)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {!isShopIssue && unitPriceNum > 0 && product.unitCost != null && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${lineMargin >= 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-800'
                                }`}
                            >
                              {lineMarginPct.toFixed(1)}% margin
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Column: Checkout & Customer Information — sticky on desktop */}
        <div className="order-1 lg:order-2 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 shadow-sm space-y-4 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
              <h2 className="text-sm font-semibold text-zinc-900">
                {isShopIssue ? 'Shop & transfer' : 'Customer & Checkout'}
              </h2>
              {activeLines.length > 0 && (
                <span className="inline-flex items-center rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                  {activeLines.length} item{activeLines.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
            {isShopIssue && (
              <p className="rounded-xl border border-sky-200/80 bg-sky-50/80 px-3 py-2 text-[11px] leading-relaxed text-sky-900">
                This is a <strong>stock transfer</strong> to the market shop — no price, invoice, or payment.
                The person at the stall records the sale when a customer buys.
              </p>
            )}

            {/* Customer combobox: search + select in one field */}
            <div ref={customerPickerRef}>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Customer <span className="text-red-500">*</span>
              </label>
              {customers.isLoading ? (
                <p className="text-xs text-zinc-500 py-2">Loading customers…</p>
              ) : customers.isError ? (
                <div className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700 space-y-1.5">
                  <p className="font-medium">Could not load customers.</p>
                  <p className="text-[11px] text-red-600/90">
                    If you are on a phone, open the app using your computer&apos;s Wi‑Fi address (not localhost), then retry.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs bg-white"
                    onClick={() => customers.refetch()}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400 pointer-events-none" />
                  <Input
                    type="text"
                    inputMode="search"
                    placeholder="Search and select a customer…"
                    value={
                      customerMenuOpen
                        ? customerSearch
                        : selectedCustomer
                          ? selectedCustomer.name
                          : customerSearch
                    }
                    onChange={(e) => {
                      setCustomerSearch(e.target.value)
                      setCustomerMenuOpen(true)
                      if (customerId) setCustomerId('')
                    }}
                    onFocus={() => {
                      setCustomerMenuOpen(true)
                      if (selectedCustomer && !customerSearch) {
                        setCustomerSearch('')
                      }
                    }}
                    className="pl-8 pr-8 h-9 text-xs"
                    autoComplete="off"
                  />
                  <ChevronDown
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400 pointer-events-none transition-transform ${customerMenuOpen ? 'rotate-180' : ''
                      }`}
                  />
                  {customerMenuOpen && (
                    <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto overscroll-contain rounded-md border border-zinc-200 bg-white p-1 shadow-md dark:border-zinc-800 dark:bg-zinc-950">
                      {filteredCustomers.length === 0 ? (
                        <p className="px-2 py-3 text-xs text-zinc-500">No customers match.</p>
                      ) : (
                        filteredCustomers.map((c) => {
                          const selected = String(c.id) === String(customerId)
                          return (
                            <button
                              key={c.id}
                              type="button"
                              className={`flex w-full items-center justify-between gap-2 rounded-sm px-2 py-2.5 sm:py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 ${selected ? 'bg-zinc-100 font-bold dark:bg-zinc-800' : ''
                                }`}
                              onClick={() => {
                                setCustomerId(String(c.id))
                                setCustomerSearch('')
                                setAdvanceApplied('')
                                setCustomerMenuOpen(false)
                              }}
                            >
                              <span className="truncate">
                                {c.name}
                                {String(c.distributorKind || '').toUpperCase() === 'FACTORY' ? ' (Factory)' : ''}
                              </span>
                              {selected && <Check className="size-3.5 shrink-0 text-zinc-700" />}
                            </button>
                          )
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Distributor Credit + Advance — not for market shop transfers */}
            {!isShopIssue && selectedIsDistributor && credit && (
              <div className="rounded-xl border border-zinc-100 bg-zinc-50/60 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Credit utilization</span>
                  <span className="font-semibold text-zinc-800">
                    {money(credit.outstanding)} / {money(credit.creditLimit)}
                  </span>
                </div>
                <CreditBar
                  percent={credit.utilizationPercent}
                  atLimit={credit.status === 'RED' || credit.utilizationPercent >= 100}
                />
                <div className="flex items-center justify-between text-xs pt-1 border-t border-zinc-200/70">
                  <span className="text-zinc-500">Advance balance</span>
                  <span className="font-semibold text-teal-800">
                    {money(Number(credit.advanceBalance || 0))}
                  </span>
                </div>
                {creditBlocked && (
                  <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700 font-medium flex items-center gap-1.5">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    Credit limit exceeded by {money(projectedOutstanding - credit.creditLimit)}
                  </p>
                )}
                {belowMin && (
                  <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800 font-medium">
                    Order volume ({qtyDozenLabel(computed.qty, 'pcs')}) is below customer minimum of {qtyDozenLabel(minOrderQty, 'pcs')}
                  </p>
                )}
              </div>
            )}

            {!isShopIssue && (
              <div className={`grid gap-3 ${canGiveDiscount ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {canGiveDiscount ? (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Discount (₦)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="h-8 text-xs tabular-nums"
                  />
                  <p className="mt-1 text-[10px] text-zinc-400">
                    {maxDiscountPercent > 0 && !isAdminUser
                      ? `Max ${maxDiscountPercent}% allowed — unit prices stay fixed`
                      : 'Use this to reduce the total — unit prices stay fixed'}
                  </p>
                </div>
                ) : null}
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Paid Now (₦)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0"
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(e.target.value)}
                      className="h-8 text-xs tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={computed.total <= 0}
                      className="h-8 shrink-0 px-2.5 text-xs font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
                      onClick={() => {
                        const due = Math.max(0, +(computed.total - (Number(advanceApplied) || 0)).toFixed(2))
                        setAmountPaid(due > 0 ? String(due) : '')
                      }}
                    >
                      Full
                    </Button>
                  </div>
                  <p className="mt-1 text-[10px] text-zinc-400">Cash / transfer collected today</p>
                </div>
              </div>
            )}

            {!isShopIssue &&
              selectedIsDistributor &&
              Number(credit?.advanceBalance || 0) > 0.001 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Use from advance (₦)
                    </label>
                    <button
                      type="button"
                      className="text-[10px] font-bold text-teal-700 hover:text-teal-800"
                      onClick={() => {
                        const available = Number(credit?.advanceBalance || 0)
                        const remaining = Math.max(0, computed.total - (Number(amountPaid) || 0))
                        setAdvanceApplied(String(Math.min(available, remaining)))
                      }}
                    >
                      Use max
                    </button>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={advanceApplied}
                    onChange={(e) => setAdvanceApplied(e.target.value)}
                    className="h-8 text-xs tabular-nums"
                  />
                  <p className="mt-1 text-[10px] text-zinc-400">
                    Deducted from their {money(Number(credit?.advanceBalance || 0))} advance wallet
                  </p>
                </div>
              )}

            {/* Notes */}
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Remarks / Notes
              </label>
              <Textarea
                rows={2}
                placeholder={
                  isShopIssue
                    ? 'Driver, vehicle, or delivery note…'
                    : 'Delivery address, driver contact, truck plate...'
                }
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="text-xs"
              />
            </div>

            {/* Summary */}
            <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3.5 space-y-2 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>{isShopIssue ? 'Products' : `Gross value (${activeLines.length} products)`}</span>
                <span className="tabular-nums font-medium">
                  {isShopIssue
                    ? `${activeLines.length} · ${qtyDozenLabel(computed.qty, 'pcs')}`
                    : money(computed.subtotal)}
                </span>
              </div>
              {isShopIssue ? (
                <div className="flex justify-between text-zinc-900 font-bold border-t border-zinc-200/80 pt-2">
                  <span>Factory invoice</span>
                  <span className="tabular-nums text-sm text-teal-800">None · transfer only</span>
                </div>
              ) : (
                <>
                  {Number(discount) > 0 && (
                    <div className="flex justify-between text-zinc-600">
                      <span>Discount</span>
                      <span className="tabular-nums text-rose-600">- {money(Number(discount))}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-zinc-900 font-bold border-t border-zinc-200/80 pt-2">
                    <span>Net Payable</span>
                    <span className="tabular-nums text-sm">{money(computed.total)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600 text-[11px]">
                    <span>Estimated Margin</span>
                    <span
                      className={`tabular-nums font-semibold ${computed.margin >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                    >
                      {money(computed.margin)} ({computed.marginPercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-zinc-200/80 pt-2 font-semibold">
                    <span className="text-zinc-700">Cash paid now</span>
                    <span className="tabular-nums text-teal-700">{money(computed.cash)}</span>
                  </div>
                  {computed.advance > 0.001 && (
                    <div className="flex justify-between font-semibold">
                      <span className="text-zinc-700">From advance</span>
                      <span className="tabular-nums text-teal-700">{money(computed.advance)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold">
                    <span className="text-zinc-900">Balance Due</span>
                    <span
                      className={`tabular-nums ${computed.balance > 0 ? 'text-rose-700 font-bold' : 'text-zinc-800'
                        }`}
                    >
                      {money(Math.max(0, computed.balance))}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Error & Warning Messages */}
            {error && (
              <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700 font-medium">
                {error}
              </div>
            )}

            {/* Action Buttons arranged horizontally */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-row items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 px-4 font-semibold text-xs whitespace-nowrap inline-flex flex-row items-center justify-center"
                  onClick={() => navigate('/sales')}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="flex-1 h-9 font-semibold text-xs gap-1.5 whitespace-nowrap inline-flex flex-row items-center justify-center"
                  disabled={!canSubmit}
                  onClick={() => submit()}
                >
                  {saving
                    ? isShopIssue
                      ? 'Transferring…'
                      : 'Recording sale…'
                    : isShopIssue
                      ? 'Issue stock'
                      : 'Record sale'}
                </Button>
              </div>
              {!canSubmit && submitBlockedReason && (
                <p className="text-[11px] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-2">
                  {submitBlockedReason}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      )}
    </PageLayout>
  )
}

