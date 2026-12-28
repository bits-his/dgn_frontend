/** Shared currency and number formatting helpers. */

export function formatMoney(
  value: number | string | null | undefined,
  currency = 'NGN',
  options?: { maximumFractionDigits?: number; minimumFractionDigits?: number },
): string {
  const num = Number(value || 0)
  const isNeg = num < -0.001
  const abs = Math.abs(num)
  const hasDecimals = abs % 1 !== 0
  const maxFrac = Math.max(0, Math.min(20, options?.maximumFractionDigits ?? 2))
  const minFrac = Math.max(0, Math.min(options?.minimumFractionDigits ?? (hasDecimals ? 2 : 0), maxFrac))
  const formatted = abs.toLocaleString(undefined, {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  })
  const symbol = String(currency || 'NGN').toUpperCase() === 'NGN' ? '₦' : `${currency} `
  return isNeg ? `-${symbol}${formatted}` : `${symbol}${formatted}`
}
