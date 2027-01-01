import { useMemo, useState } from 'react'
import { ToggleCard } from '@/components/ui/toggle-card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export interface FactoryFlagsState {
  enableWallet: boolean
  enablePaymentVouchers: boolean
  requireScrapGpsPhoto: boolean
  enableBulkProcessing: boolean
  enableOpenCrushing: boolean
  enableSieving: boolean
  enableSecondGrade: boolean
  skipRecycleTransfer: boolean
  enableMarketShops: boolean
  enableTeams: boolean
  allowDeleteScrapAnyStage: boolean
  enableMultiPricing: boolean
  masterbatchInGrams: boolean
  mergeRecycleStoreByColor: boolean
  allowSalesDiscount: boolean
  maxDiscountPercent: string
  allowRawMaterialSale: boolean
  allowCrushedMaterialSale: boolean
  allowPelletSaleToProduction: boolean
  enableWorkTargets: boolean
  approvalMode: string
}

export const DEFAULT_FACTORY_FLAGS: FactoryFlagsState = {
  enableWallet: true,
  enablePaymentVouchers: true,
  requireScrapGpsPhoto: true,
  enableBulkProcessing: false,
  enableOpenCrushing: false,
  enableSieving: false,
  enableSecondGrade: true,
  skipRecycleTransfer: false,
  enableMarketShops: true,
  enableTeams: false,
  allowDeleteScrapAnyStage: false,
  enableMultiPricing: false,
  masterbatchInGrams: false,
  mergeRecycleStoreByColor: false,
  allowSalesDiscount: false,
  maxDiscountPercent: '0',
  allowRawMaterialSale: false,
  allowCrushedMaterialSale: false,
  allowPelletSaleToProduction: false,
  enableWorkTargets: false,
  approvalMode: 'ADMIN_OR_MANAGER',
}

export function getPresetForFactoryType(type: string): Partial<FactoryFlagsState> {
  switch (type) {
    case 'RECYCLING':
      return {
        requireScrapGpsPhoto: true,
        enableBulkProcessing: true,
        enableOpenCrushing: false,
        enableSieving: true,
        enableSecondGrade: false,
        skipRecycleTransfer: false,
        allowRawMaterialSale: true,
        allowCrushedMaterialSale: false,
        allowPelletSaleToProduction: false,
        masterbatchInGrams: false,
        enableMultiPricing: false,
      }
    case 'WASH_ONLY':
      return {
        requireScrapGpsPhoto: true,
        enableBulkProcessing: true,
        enableOpenCrushing: false,
        enableSieving: true,
        enableSecondGrade: false,
        skipRecycleTransfer: false,
        enableMarketShops: false,
        allowRawMaterialSale: true,
        allowPelletSaleToProduction: false,
        masterbatchInGrams: false,
        enableMultiPricing: false,
      }
    case 'PRODUCTION':
      return {
        requireScrapGpsPhoto: false,
        enableBulkProcessing: false,
        enableOpenCrushing: false,
        enableSieving: false,
        enableSecondGrade: false,
        skipRecycleTransfer: false,
        allowDeleteScrapAnyStage: false,
        mergeRecycleStoreByColor: false,
        allowRawMaterialSale: false,
        allowCrushedMaterialSale: false,
        allowPelletSaleToProduction: false,
        enableMarketShops: true,
        enableMultiPricing: false,
        masterbatchInGrams: true,
      }
    case 'GROUP':
      return {
        enableWallet: true,
        enablePaymentVouchers: true,
        enableMarketShops: true,
        enableTeams: false,
        enableWorkTargets: false,
      }
    case 'FULL':
    default:
      return {
        requireScrapGpsPhoto: true,
        enableBulkProcessing: false,
        enableOpenCrushing: false,
        enableSieving: false,
        enableSecondGrade: true,
        skipRecycleTransfer: false,
        enableMarketShops: true,
        masterbatchInGrams: false,
      }
  }
}

type GroupKey = 'processing' | 'sales' | 'workforce'

interface FlagSpec {
  key: keyof Pick<
    FactoryFlagsState,
    | 'requireScrapGpsPhoto'
    | 'enableBulkProcessing'
    | 'enableOpenCrushing'
    | 'enableSieving'
    | 'enableSecondGrade'
    | 'skipRecycleTransfer'
    | 'allowDeleteScrapAnyStage'
    | 'mergeRecycleStoreByColor'
    | 'masterbatchInGrams'
    | 'enableMarketShops'
    | 'allowSalesDiscount'
    | 'enableMultiPricing'
    | 'allowRawMaterialSale'
    | 'allowCrushedMaterialSale'
    | 'allowPelletSaleToProduction'
    | 'enableWallet'
    | 'enablePaymentVouchers'
    | 'enableTeams'
    | 'enableWorkTargets'
  >
  group: GroupKey
  title: string
  description: string
  visibleFor: (factoryType: string) => boolean
}

const isScrapCapable = (ft: string) => ft !== 'PRODUCTION' && ft !== 'GROUP'
const isRecycleCapable = (ft: string) => ft !== 'PRODUCTION' && ft !== 'WASH_ONLY' && ft !== 'GROUP'
const isProductionCapable = (ft: string) => ft === 'FULL' || ft === 'PRODUCTION'
const isNotGroup = (ft: string) => ft !== 'GROUP'
const isSalesCapable = (ft: string) => ft !== 'WASH_ONLY' && ft !== 'GROUP'

const FLAG_SPECS: FlagSpec[] = [
  {
    key: 'requireScrapGpsPhoto',
    group: 'processing',
    title: 'Scrap GPS & photo',
    description: 'Require live location and photo on buying',
    visibleFor: isScrapCapable,
  },
  {
    key: 'enableBulkProcessing',
    group: 'processing',
    title: 'Bulk crushing / washing',
    description: 'Merge multiple scrap lots before processing',
    visibleFor: isScrapCapable,
  },
  {
    key: 'enableOpenCrushing',
    group: 'processing',
    title: 'Open crushing',
    description: 'Keep a crush open, add more scrap lots, wash and recycle the same batch, then close the batch',
    visibleFor: isScrapCapable,
  },
  {
    key: 'enableSieving',
    group: 'processing',
    title: 'Sieving stage',
    description: 'Allow Wash or Sieve selection per lot',
    visibleFor: isScrapCapable,
  },
  {
    key: 'enableSecondGrade',
    group: 'processing',
    title: 'Second grade',
    description: 'Track and separate second-grade material',
    visibleFor: isScrapCapable,
  },
  {
    key: 'skipRecycleTransfer',
    group: 'processing',
    title: 'Direct Washing → Recycling',
    description: 'Skip manual transfer to Recycle store',
    visibleFor: isRecycleCapable,
  },
  {
    key: 'mergeRecycleStoreByColor',
    group: 'processing',
    title: 'Merge recycle store & pellet sales by color',
    description: 'Group same-color stock in Recycle store & Pellet sales, deducting oldest batches first (FIFO)',
    visibleFor: isScrapCapable,
  },
  {
    key: 'allowDeleteScrapAnyStage',
    group: 'processing',
    title: 'Delete scrap at any stage',
    description: 'Allow admins to delete a scrap buy even after crushing. Off = only deletable while still on scrap',
    visibleFor: isScrapCapable,
  },
  {
    key: 'masterbatchInGrams',
    group: 'processing',
    title: 'Masterbatch in grams',
    description: 'Record and display masterbatch material quantities in grams instead of kilograms',
    visibleFor: isProductionCapable,
  },
  {
    key: 'enableMarketShops',
    group: 'sales',
    title: 'Market shops',
    description: 'Track internal shops, stock transfers, and shop sellers',
    visibleFor: isSalesCapable,
  },
  {
    key: 'allowSalesDiscount',
    group: 'sales',
    title: 'Allow sales discounts',
    description: 'Let sales staff apply discounts at checkout',
    visibleFor: isSalesCapable,
  },
  {
    key: 'enableMultiPricing',
    group: 'sales',
    title: 'Multiple price tiers per product',
    description: 'Set named price tiers per product (e.g. Retail, Wholesale, Distributor)',
    visibleFor: isProductionCapable,
  },
  {
    key: 'allowRawMaterialSale',
    group: 'sales',
    title: 'Raw material sales',
    description: 'Allow selling pellets or flakes directly to customers',
    visibleFor: isScrapCapable,
  },
  {
    key: 'allowCrushedMaterialSale',
    group: 'sales',
    title: 'Sell crushed material',
    description: 'Allow selling already crushed lots to material customers',
    visibleFor: isScrapCapable,
  },
  {
    key: 'allowPelletSaleToProduction',
    group: 'sales',
    title: 'Sell pellets to production',
    description: "Sell pellets to this factory's own Material Store from Pellet sales at a chosen price",
    visibleFor: isRecycleCapable,
  },
  {
    key: 'enableWallet',
    group: 'workforce',
    title: 'Processing wallet',
    description: 'Track operator float and pay stages from wallet',
    visibleFor: isNotGroup,
  },
  {
    key: 'enablePaymentVouchers',
    group: 'workforce',
    title: 'Payment vouchers (PV)',
    description: 'Voucher request and approval workflow',
    visibleFor: isNotGroup,
  },
  {
    key: 'enableTeams',
    group: 'workforce',
    title: 'Teams & multi-operator',
    description: 'Allow selecting a team or 2+ operators per run',
    visibleFor: isNotGroup,
  },
  {
    key: 'enableWorkTargets',
    group: 'workforce',
    title: 'Shift targets & bonuses',
    description: 'Enable daily output targets for staff',
    visibleFor: isNotGroup,
  },
]

const TABS: Array<{ key: GroupKey; label: string }> = [
  { key: 'processing', label: 'Processing & Store' },
  { key: 'sales', label: 'Sales & Pricing' },
  { key: 'workforce', label: 'Finance & Workforce' },
]

export function FactoryFlagsSection({
  factoryType,
  flags,
  onChange,
  onApplyPreset,
}: {
  factoryType: string
  flags: FactoryFlagsState
  onChange: (patch: Partial<FactoryFlagsState>) => void
  onApplyPreset?: () => void
}) {
  const [activeTab, setActiveTab] = useState<GroupKey>('processing')

  const visibleByGroup = useMemo(() => {
    const map: Record<GroupKey, FlagSpec[]> = {
      processing: [],
      sales: [],
      workforce: [],
    }
    for (const spec of FLAG_SPECS) {
      if (spec.visibleFor(factoryType)) {
        map[spec.group].push(spec)
      }
    }
    return map
  }, [factoryType])

  const effectiveTab: GroupKey =
    visibleByGroup[activeTab].length > 0 || activeTab === 'workforce'
      ? activeTab
      : TABS.find((t) => visibleByGroup[t.key].length > 0)?.key || 'workforce'

  const currentSpecs = visibleByGroup[effectiveTab]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {TABS.map((tab) => {
            const specs = visibleByGroup[tab.key]
            if (specs.length === 0 && tab.key !== 'workforce') return null
            const activeCount = specs.filter((s) => Boolean(flags[s.key])).length
            const selected = effectiveTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                    selected ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {activeCount}/{specs.length}
                </span>
              </button>
            )
          })}
        </div>
        {onApplyPreset ? (
          <button
            type="button"
            onClick={onApplyPreset}
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            Apply {factoryType.toLowerCase().replace('_', ' ')} preset
          </button>
        ) : null}
      </div>

      {factoryType === 'GROUP' && effectiveTab !== 'workforce' ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-zinc-600">
          Parent holding companies do not run shop-floor stages directly. Configure module flags on each sub-factory or use Approval flow below.
        </p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {currentSpecs.map((spec) => {
            if (spec.key === 'allowSalesDiscount') {
              return (
                <div key={spec.key} className="space-y-2">
                  <ToggleCard
                    checked={Boolean(flags.allowSalesDiscount)}
                    onChange={(checked) => onChange({ allowSalesDiscount: checked })}
                    title={spec.title}
                    description={spec.description}
                  />
                  {flags.allowSalesDiscount ? (
                    <div className="space-y-1 pl-1">
                      <Label className="text-xs font-medium">Max discount % (0 = no cap)</Label>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        className="h-8 max-w-[180px] text-xs"
                        value={flags.maxDiscountPercent}
                        onChange={(e) => onChange({ maxDiscountPercent: e.target.value })}
                      />
                    </div>
                  ) : null}
                </div>
              )
            }
            return (
              <ToggleCard
                key={spec.key}
                checked={Boolean(flags[spec.key])}
                onChange={(checked) => onChange({ [spec.key]: checked })}
                title={spec.title}
                description={spec.description}
              />
            )
          })}
        </div>
      )}

      {effectiveTab === 'workforce' ? (
        <div className="max-w-sm space-y-1.5 pt-1">
          <Label className="text-xs font-medium">Approval flow</Label>
          <Select
            value={flags.approvalMode}
            onValueChange={(value) => onChange({ approvalMode: value })}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ADMIN_OR_MANAGER">Admin or Manager (single step)</SelectItem>
              <SelectItem value="MANAGER_THEN_ADMIN">Manager first, then Admin (two step)</SelectItem>
              <SelectItem value="ADMIN_ONLY">Admin only</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[11px] text-zinc-500">
            Applies to payment vouchers, expenses, and payroll actions.
          </p>
        </div>
      ) : null}
    </div>
  )
}
