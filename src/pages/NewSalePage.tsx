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
} from 'lucide-react'
import { api } from '@/lib/api'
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
  unitsPerDozen?: number | null
  priceTiers?: Array<{ label: string; price: number }> | null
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
  unitsPerDozen: number
  priceTiers: Array<{ label: string; price: number }>
  batches: SellableBatch[]
}

type ProductSaleInput = {
  dozen: string
  tierIndex?: string
}

type Customer = {
  id: number
  name: string
  code: string | null
  customerType: string | null
  contactPerson: string | null
  phone: string | null
  minOrderQty?: number
  priceTier?: string
  creditLimit?: number
  paymentTermsDays?: number
  distributorKind?: string | null
  isMaterialCustomer?: boolean
  materialCreditLimit?: number
  materialCredit?: {
    creditLimit: number
    outstanding: number
    available: number
    utilizationPercent: number
    atLimit: boolean
  } | null
}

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

function money(n: number) {
  return `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function round3(n: number) {
  return +Number(n || 0).toFixed(3)
}

function productStockKey(batch: Pick<SellableBatch, 'productId' | 'productName' | 'uom'>) {
  return `${batch.productId ?? 'none'}::${batch.productName || 'Finished Product'}::${batch.uom || 'pcs'}`
}

function priceTiersOf(row: { priceTiers?: Array<{ label: string; price: number }> | null }) {
  return (row.priceTiers || []).filter((tier) => String(tier.label || '').trim() && Number(tier.price) > 0)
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
        unitsPerDozen: perDozenOf(row.unitsPerDozen),
        priceTiers: priceTiersOf(row),
        batches: batchList,
      } as SellableProduct
    })
    .sort((a, b) => a.productName.localeCompare(b.productName))
}

function allocateQtyToBatches(product: SellableProduct, qty: number, unitPrice: number) {
  // Backend handles FIFO internally — send one line per product.
  // batchNumber is kept as a hint (oldest batch) so the backend can validate
  // and resolve the product even if productId is missing.
  const firstBatch = product.batches[0]
  return {
    lines: [
      {
        productId: product.productId,
        batchNumber: firstBatch?.batchNumber ?? undefined,
        qty: round3(qty),
        unitPrice,
      },
    ],
    remaining: 0,
  }
}

export function NewSalePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const isAdminUser = user?.roleCode === 'ADMIN' || Boolean(user?.isPlatformAdmin)
  const canGiveDiscount = isAdminUser || Boolean(user?.organization?.allowSalesDiscount)
  const multiPricing = Boolean(user?.organization?.enableMultiPricing)
  const allowRawMaterialSale =
    Boolean(user?.organization?.allowRawMaterialSale) || Boolean(user?.isPlatformAdmin)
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
  const [warning, setWarning] = useState<string | null>(null)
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
    queryKey: ['customers'],
    queryFn: async () => {
      const { data } = await api.get('/distributors')
      return data.data as Customer[]
    },
  })

  const sellable = useQuery({
    queryKey: ['sellable-batches'],
    queryFn: async () => {
      const { data } = await api.get('/sales/sellable-batches')
      return data.data as SellableBatch[]
    },
  })

  // Match customer param to customer ID if code was passed
  useEffect(() => {
    if (!customers.data?.length || !initialCustomerParam) return
    const found = customers.data.find(
      (c) => String(c.id) === String(initialCustomerParam) || c.code === initialCustomerParam,
    )
    if (found && String(customerId) !== String(found.id)) {
      setCustomerId(String(found.id))
    }
  }, [customers.data, initialCustomerParam, customerId])

  const selectedCustomer = (customers.data ?? []).find((c) => String(c.id) === String(customerId))
  const selectedIsDistributor = selectedCustomer?.customerType === 'DISTRIBUTOR'

  const distributorCredit = useQuery({
    queryKey: ['distributor-credit', selectedCustomer?.code],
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
    const list = customers.data || []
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
        const unitPriceNum = unitPriceForSale(product, input, multiPricing)
        list.push({
          product,
          qty: qtyNum,
          unitPrice: unitPriceNum,
          lineTotal: qtyNum * unitPriceNum,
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
  const thisSaleDue = isShopIssue ? 0 : Math.max(0, computed.balance)
  const projectedOutstanding = (credit?.outstanding || 0) + thisSaleDue
  const creditBlocked = Boolean(
    !isShopIssue &&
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

  const submit = async (confirmLowMargin: boolean) => {
    setError(null)
    setWarning(null)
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
          isShopIssue ? 0 : line.unitPrice,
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
        confirmLowMargin: isShopIssue ? true : confirmLowMargin,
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
      } else if (body && body.warning) {
        setWarning(String(body.message))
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
                <Link to={`/sales/${result.saleNumber}/invoice`}>
                  <Printer className="size-3.5" /> Print invoice
                </Link>
              </Button>
            )}
            {!transferDone && result.amountPaid > 0.001 && (
              <Button variant="outline" size="sm" className="h-8 font-semibold gap-1.5" asChild>
                <Link to={`/sales/${result.saleNumber}/receipt`}>
                  <Printer className="size-3.5" /> Print receipt
                </Link>
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-8 font-semibold gap-1.5" asChild>
              <Link to={`/sales/${result.saleNumber}`}>
                <FileText className="size-3.5" /> {transferDone ? 'Open transfer' : 'Open sale'}
              </Link>
            </Button>
            <Button variant="ghost" size="sm" className="h-8 font-semibold" onClick={() => navigate('/sales')}>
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
      {!isShopIssue && isPelletRoute && (allowRawMaterialSale || allowCrushedMaterialSale) ? (
        <div className="mb-4 inline-flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-100 p-1">
          {allowRawMaterialSale ? (
            <button
              type="button"
              onClick={() => setSaleTab('recycled')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                saleTab === 'recycled' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Recycled stock
            </button>
          ) : null}
          {allowCrushedMaterialSale ? (
            <button
              type="button"
              onClick={() => setSaleTab('crushed')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                saleTab === 'crushed' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Crushed stock
            </button>
          ) : null}
        </div>
      ) : null}

      {isPelletRoute && !allowRawMaterialSale && !allowCrushedMaterialSale ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Pellet, raw, and crushed sales are turned off for this factory.
        </p>
      ) : saleTab === 'crushed' && allowCrushedMaterialSale && !isShopIssue ? (
        <CrushedSaleForm />
      ) : saleTab === 'recycled' && allowRawMaterialSale && !isShopIssue ? (
        <RecycledSaleForm />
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
                  ? 'Finished goods must be inspected and accepted by quality control before they can be sold.'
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
              const unitPriceNum = unitPriceForSale(product, input, multiPricing)
              const dozenPrice = dozenPriceFromUnit(unitPriceNum, per)
              const lineTotal = enteredQty * unitPriceNum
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
                                const tierDozen = dozenPriceFromUnit(Number(tier.price), per)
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

        {/* Right Column: Checkout & Customer Information — first on mobile so customers are reachable */}
        <div className="order-1 lg:order-2 lg:col-span-5 xl:col-span-4 space-y-4">
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs space-y-4 lg:sticky lg:top-20">
            <h2 className="text-sm font-semibold text-zinc-900 border-b border-zinc-100 pb-2.5">
              {isShopIssue ? 'Shop & transfer' : 'Customer & Checkout'}
            </h2>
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
                              <span className="truncate">{c.name}</span>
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
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Paid Now (₦)
                    </label>
                    {computed.total > 0 && (
                      <button
                        type="button"
                        className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                        onClick={() => {
                          const due = Math.max(0, +(computed.total - (Number(advanceApplied) || 0)).toFixed(2))
                          setAmountPaid(due > 0 ? String(due) : '')
                        }}
                      >
                        Full
                      </button>
                    )}
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    className="h-8 text-xs tabular-nums"
                  />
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
            {warning && (
              <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                <p className="font-semibold mb-1.5">{warning}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs bg-white font-semibold inline-flex flex-row items-center gap-1.5"
                  onClick={() => submit(true)}
                >
                  Proceed anyway with low margin
                </Button>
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
                  onClick={() => submit(false)}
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

function RecycledSaleForm() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [inputs, setInputs] = useState<Record<string, { qty: string; price: string }>>({})
  const [selectedCustomer, setSelectedCustomer] = useState('')
  const [paidNow, setPaidNow] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  const lotsQuery = useQuery({
    queryKey: ['recycle-store'],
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
    queryKey: ['distributors'],
    queryFn: async () => {
      const { data } = await api.get('/distributors')
      return (Array.isArray(data?.data) ? data.data : []) as Customer[]
    },
  })

  const lotRows = useMemo(() => {
    const out: Array<{
      key: string
      batchId: number
      batchNumber: string
      batchType: string
      colorCode: string | null
      colorLabel: string
      availableKg: number
      costPerKg: number | null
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
          out.push({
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
        out.push({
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
    const q = search.trim().toLowerCase()
    if (!q) return out
    return out.filter(
      (r) =>
        r.colorLabel.toLowerCase().includes(q) ||
        r.batchNumber.toLowerCase().includes(q),
    )
  }, [lotsQuery.data, search])

  const customers = customersQuery.data || []
  const selected = customers.find((c) => String(c.id) === selectedCustomer)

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
  const paidAmount = Math.max(0, Number(paidNow || 0))
  const balanceDue = Math.max(0, +(grossValue - paidAmount).toFixed(2))

  const hasCustomer = Boolean(selectedCustomer)
  const resolvedBuyerName = selected?.name || ''
  const qtyExceeded = activeItems.some((item) => item.qty > item.row.availableKg + 0.001)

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
    for (const item of activeItems) {
      if (item.qty > item.row.availableKg + 0.001) {
        return setErr(`Only ${item.row.availableKg} kg available for ${item.row.colorLabel}.`)
      }
    }
    setSaving(true)
    try {
      const creditNote = balanceDue > 0.01 ? ` [CREDIT · Balance ₦${balanceDue.toLocaleString()}]` : ''
      let remainingPaid = paidAmount
      for (const item of activeItems) {
        const lineTotal = +(item.qty * item.price).toFixed(2)
        const linePaid = +Math.min(remainingPaid, lineTotal).toFixed(2)
        remainingPaid = +Math.max(0, remainingPaid - linePaid).toFixed(2)
        await api.post(`/recycle-store/${encodeURIComponent(item.row.batchNumber)}/sell`, {
          qty: item.qty,
          unitPrice: item.price,
          buyerName: resolvedBuyerName,
          customerId: Number(selectedCustomer),
          colorCode: item.row.colorCode || undefined,
          amountPaid: linePaid,
          paymentStatus: balanceDue > 0.01 ? 'CREDIT' : 'PAID',
          notes: `${notes.trim()}${creditNote}`.trim() || undefined,
        })
      }
      setOk(`Sold ${totalKg.toLocaleString()} kg to ${resolvedBuyerName}.`)
      setInputs({})
      setPaidNow('')
      setNotes('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['recycle-store'] }),
        queryClient.invalidateQueries({ queryKey: ['inter-company-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['receivables'] }),
        queryClient.invalidateQueries({ queryKey: ['distributors'] }),
      ])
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
    <form onSubmit={handleSubmit} className="grid gap-5 grid-cols-1 lg:grid-cols-12">
      {/* Left: Available pellets (same card layout as Finished Goods) */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 shadow-xs">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Available Pellets</h2>
            <p className="text-xs text-zinc-500">Enter kg and price per kg on any colour to sell.</p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search colour…"
              className="h-8.5 pl-8 text-xs"
            />
          </div>
        </div>

        {lotsQuery.isLoading ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-6 text-xs text-zinc-500">
            Loading store stock…
          </div>
        ) : lotRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-xs text-zinc-500">
            No stock available in Recycle Store.
          </div>
        ) : (
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            {lotRows.map((l) => {
              const inp = inputs[l.key] || { qty: '', price: '' }
              const hasQty = Number(inp.qty || 0) > 0
              const isExceeded = Number(inp.qty || 0) > l.availableKg + 0.001
              return (
                <div
                  key={l.key}
                  className={`rounded-xl border bg-white p-3.5 shadow-xs transition ${
                    isExceeded
                      ? 'border-red-400 ring-1 ring-red-400/20'
                      : hasQty
                        ? 'border-emerald-500 ring-1 ring-emerald-500/20'
                        : 'border-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 border border-amber-200/70">
                      {l.colorLabel}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">{l.batchNumber}</span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <p className="text-xs text-zinc-600">
                      Available: <strong className="font-mono text-zinc-900">{l.availableKg.toLocaleString()} kg</strong>
                    </p>
                    <p className="text-xs font-semibold tabular-nums text-zinc-800">
                      {l.costPerKg != null
                        ? `Cost ₦${l.costPerKg.toLocaleString()}/kg`
                        : 'Cost —/kg'}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                      KG & PRICE
                    </span>
                    <button
                      type="button"
                      onClick={() => setLineField(l.key, 'qty', String(l.availableKg))}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      Max
                    </button>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0"
                      value={inp.qty}
                      onChange={(e) => setLineField(l.key, 'qty', e.target.value)}
                      className={`h-9 text-xs font-mono ${isExceeded ? 'border-red-400 bg-red-50/50' : ''}`}
                    />
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="₦ / kg"
                      value={inp.price}
                      onChange={(e) => setLineField(l.key, 'price', e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  {isExceeded ? (
                    <p className="mt-1.5 text-[11px] font-semibold text-red-700">
                      Exceeds available ({l.availableKg.toLocaleString()} kg)
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Right: Customer & Checkout (matches Finished Goods) */}
      <div className="lg:col-span-5 xl:col-span-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs h-fit space-y-4">
        <h2 className="text-sm font-semibold text-zinc-900">Customer & Checkout</h2>

        <div className="space-y-2">
          <label className="text-xs font-medium text-zinc-700">Customer</label>
          <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Select a customer…" />
            </SelectTrigger>
            <SelectContent>
              {customers.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-700">Paid Now (₦)</label>
          <Input
            type="number"
            min="0"
            step="any"
            placeholder="0"
            value={paidNow}
            onChange={(e) => setPaidNow(e.target.value)}
            className="h-9 text-xs font-mono"
          />
          <p className="text-[11px] text-zinc-400">Cash / transfer collected today. Leave 0 for credit.</p>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-700">Remarks / Notes</label>
          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery address, driver contact, truck plate…"
            className="text-xs"
          />
        </div>

        <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-1.5 text-xs">
          <div className="flex justify-between text-zinc-600">
            <span>Gross value ({activeItems.length} item{activeItems.length === 1 ? '' : 's'} · {totalKg.toLocaleString()} kg)</span>
            <span className="font-mono font-medium text-zinc-900">₦{grossValue.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-bold text-zinc-900 text-sm pt-1 border-t border-zinc-200">
            <span>Net Payable</span>
            <span className="font-mono">₦{grossValue.toLocaleString()}</span>
          </div>
          {grossValue > 0 && totalCost > 0 && (
            <div className="flex justify-between text-zinc-600">
              <span>Estimated Margin</span>
              <span className={`font-mono font-semibold ${estMargin >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                ₦{estMargin.toLocaleString()} ({marginPct}%)
              </span>
            </div>
          )}
          <div className="flex justify-between text-zinc-600 pt-1 border-t border-zinc-200/70">
            <span>Cash paid now</span>
            <span className="font-mono font-semibold text-emerald-700">₦{paidAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-zinc-700 font-semibold">
            <span>Balance Due</span>
            <span className="font-mono">₦{balanceDue.toLocaleString()}</span>
          </div>
        </div>

        {err && <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-700">{err}</p>}
        {ok && <p className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">{ok}</p>}

        <div className="grid grid-cols-3 gap-2">
          <Button type="button" variant="outline" className="h-9 text-xs" onClick={() => navigate('/pellet-sales')}>
            Cancel
          </Button>
          <Button
            type="submit"
            className="col-span-2 h-9 text-xs font-semibold"
            disabled={saving || !activeItems.length || !hasCustomer || qtyExceeded}
          >
            {saving ? 'Saving…' : 'Record sale'}
          </Button>
        </div>
        {!hasCustomer && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Select a customer first.
          </p>
        )}
        {qtyExceeded ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
            Quantity is more than the available kg.
          </p>
        ) : null}
      </div>
    </form>
  )
}

function CrushedSaleForm() {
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
    queryKey: ['crushed-stock'],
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
    queryKey: ['distributors'],
    queryFn: async () => {
      const { data } = await api.get('/distributors')
      return (Array.isArray(data?.data) ? data.data : []) as Customer[]
    },
  })

  const lotRows = useMemo(() => {
    const out: Array<{
      key: string
      batchId: number
      batchNumber: string
      colorCode: string | null
      colorLabel: string
      availableKg: number
      costPerKg: number | null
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
          out.push({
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
        out.push({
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
    const q = search.trim().toLowerCase()
    const filtered = !q
      ? out
      : out.filter(
          (r) =>
            r.colorLabel.toLowerCase().includes(q) ||
            r.batchNumber.toLowerCase().includes(q),
        )
    if (!initialBatch) return filtered
    return filtered.sort((a, b) => {
      const aMatch = a.batchNumber === initialBatch ? 0 : 1
      const bMatch = b.batchNumber === initialBatch ? 0 : 1
      return aMatch - bMatch
    })
  }, [lotsQuery.data, search, initialBatch])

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
  const creditBlocked =
    Boolean(selected) &&
    balanceDue > 0.01 &&
    Number(credit?.creditLimit || selected?.materialCreditLimit || 0) + 0.001 <
      Number(credit?.outstanding || 0) + balanceDue

  const hasCustomer = Boolean(selectedCustomer)
  const resolvedBuyerName = selected?.name || ''
  const qtyExceeded = activeItems.some((item) => item.qty > item.row.availableKg + 0.001)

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
    }
    setSaving(true)
    try {
      const creditNote = balanceDue > 0.01 ? ` [CREDIT · Balance ₦${balanceDue.toLocaleString()}]` : ''
      let remainingPaid = paidAmount
      let lastSaleNumber = ''
      for (const item of activeItems) {
        const lineTotal = +(item.qty * item.price).toFixed(2)
        const linePaid = +Math.min(remainingPaid, lineTotal).toFixed(2)
        remainingPaid = +Math.max(0, remainingPaid - linePaid).toFixed(2)
        const { data } = await api.post(`/crushed-stock/${encodeURIComponent(item.row.batchNumber)}/sell`, {
          qty: item.qty,
          unitPrice: item.price,
          buyerName: resolvedBuyerName,
          customerId: Number(selectedCustomer),
          colorCode: item.row.colorCode || undefined,
          orderQtyKg: totalKg,
          amountPaid: linePaid,
          paymentStatus: balanceDue > 0.01 ? 'CREDIT' : 'PAID',
          notes: `${notes.trim()}${creditNote}`.trim() || undefined,
        })
        if (data?.saleNumber) lastSaleNumber = data.saleNumber
      }
      setOk(`Sold ${totalKg.toLocaleString()} kg to ${resolvedBuyerName}.`)
      if (lastSaleNumber) navigate(`/pellet-sales/${lastSaleNumber}`)
      setInputs({})
      setPaidNow('')
      setNotes('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['crushed-stock'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['distributors'] }),
        queryClient.invalidateQueries({ queryKey: ['receivables'] }),
      ])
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
    <form onSubmit={handleSubmit} className="grid gap-5 grid-cols-1 lg:grid-cols-12">
      <div className="lg:col-span-7 xl:col-span-8 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 shadow-xs">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Available crushed stock</h2>
            <p className="text-xs text-zinc-500">Enter kg and price per kg on any colour to sell.</p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search colour or lot…"
              className="h-8.5 pl-8 text-xs"
            />
          </div>
        </div>

        {lotsQuery.isLoading ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-6 text-xs text-zinc-500">
            Loading crushed stock…
          </div>
        ) : lotRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-xs text-zinc-500">
            No crushed stock available to sell.
          </div>
        ) : (
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            {lotRows.map((l) => {
              const inp = inputs[l.key] || { qty: '', price: '' }
              const hasQty = Number(inp.qty || 0) > 0
              const isExceeded = Number(inp.qty || 0) > l.availableKg + 0.001
              return (
                <div
                  key={l.key}
                  className={`rounded-xl border bg-white p-3.5 shadow-xs transition ${
                    isExceeded
                      ? 'border-red-400 ring-1 ring-red-400/20'
                      : hasQty
                        ? 'border-emerald-500 ring-1 ring-emerald-500/20'
                        : 'border-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 border border-amber-200/70">
                      {l.colorLabel}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">{l.batchNumber}</span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <p className="text-xs text-zinc-600">
                      Available: <strong className="font-mono text-zinc-900">{l.availableKg.toLocaleString()} kg</strong>
                    </p>
                    <p className="text-xs font-semibold tabular-nums text-zinc-800">
                      {l.costPerKg != null
                        ? `Cost ₦${l.costPerKg.toLocaleString()}/kg`
                        : 'Cost —/kg'}
                    </p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="kg"
                      value={inp.qty}
                      onChange={(e) => setLineField(l.key, 'qty', e.target.value)}
                      className={`h-9 text-xs font-mono ${isExceeded ? 'border-red-400 bg-red-50/50' : ''}`}
                    />
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="₦ / kg"
                      value={inp.price}
                      onChange={(e) => setLineField(l.key, 'price', e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  {isExceeded ? (
                    <p className="mt-1.5 text-[11px] font-semibold text-red-700">
                      Exceeds available ({l.availableKg.toLocaleString()} kg)
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="lg:col-span-5 xl:col-span-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs h-fit space-y-4">
        <h2 className="text-sm font-semibold text-zinc-900">Customer & checkout</h2>
        <div className="space-y-2">
          <label className="text-xs font-medium text-zinc-700">Customer</label>
          <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Select a customer…" />
            </SelectTrigger>
            <SelectContent>
              {materialCustomers.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selected ? (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Material credit left</span>
              <span className="font-mono font-semibold">{money(Number(credit?.available ?? selected.materialCreditLimit ?? 0))}</span>
            </div>
            <CreditBar
              percent={Number(credit?.utilizationPercent || 0)}
              atLimit={Boolean(credit?.atLimit) || creditBlocked}
            />
            {creditBlocked ? (
              <p className="text-[11px] font-semibold text-red-700">This unpaid amount would exceed the material credit limit.</p>
            ) : Number(credit?.creditLimit || selected.materialCreditLimit || 0) <= 0 ? (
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

        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-700">Paid Now (₦)</label>
          <Input
            type="number"
            min="0"
            step="any"
            placeholder="0"
            value={paidNow}
            onChange={(e) => setPaidNow(e.target.value)}
            className="h-9 text-xs font-mono"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-700">Remarks / Notes</label>
          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="text-xs"
          />
        </div>

        <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-1.5 text-xs">
          <div className="flex justify-between text-zinc-600">
            <span>Total ({totalKg.toLocaleString()} kg)</span>
            <span className="font-mono font-medium text-zinc-900">₦{grossValue.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-zinc-700 font-semibold">
            <span>Balance Due</span>
            <span className="font-mono">₦{balanceDue.toLocaleString()}</span>
          </div>
        </div>

        {err && <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-700">{err}</p>}
        {ok && <p className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">{ok}</p>}

        <div className="grid grid-cols-3 gap-2">
          <Button type="button" variant="outline" className="h-9 text-xs" onClick={() => navigate('/pellet-sales')}>
            Cancel
          </Button>
          <Button
            type="submit"
            className="col-span-2 h-9 text-xs font-semibold"
            disabled={saving || !activeItems.length || !hasCustomer || creditBlocked || belowMinKg || qtyExceeded}
          >
            {saving ? 'Saving…' : 'Record sale'}
          </Button>
        </div>
        {qtyExceeded ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
            Quantity is more than the available kg.
          </p>
        ) : null}
      </div>
    </form>
  )
}
