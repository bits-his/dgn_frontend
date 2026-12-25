/** Plastic colour grades used when sorting scrap into usable streams. */
export const SORT_COLORS = [
  { code: 'WHITE', name: 'White' },
  { code: 'CLEAR', name: 'Clear / natural' },
  { code: 'TRANSPARENT', name: 'Transparent' },
  { code: 'RED', name: 'Red' },
  { code: 'PINK', name: 'Pink' },
  { code: 'ORANGE', name: 'Orange' },
  { code: 'YELLOW', name: 'Yellow' },
  { code: 'GREEN', name: 'Green' },
  { code: 'LIGHT_GREEN', name: 'Light green' },
  { code: 'BLUE', name: 'Blue' },
  { code: 'LIGHT_BLUE', name: 'Light blue' },
  { code: 'DARK_BLUE', name: 'Dark blue' },
  { code: 'PURPLE', name: 'Purple' },
  { code: 'VIOLET', name: 'Violet' },
  { code: 'BROWN', name: 'Brown' },
  { code: 'GREY', name: 'Grey' },
  { code: 'SILVER', name: 'Silver' },
  { code: 'GOLD', name: 'Gold' },
  { code: 'BLACK', name: 'Black' },
  { code: 'VIJU', name: 'Viju' },
  { code: 'AMASCO', name: 'Amasco' },
  { code: 'MULTICOLOR', name: 'Multicolor' },
  { code: 'MIXED', name: 'Mixed / other' },
] as const

const SORT_COLOR_HEX: Record<string, string> = {
  WHITE: '#f8fafc',
  CLEAR: '#e2e8f0',
  TRANSPARENT: '#e2e8f0',
  BLACK: '#18181b',
  BLUE: '#2563eb',
  SKY_BLUE: '#38bdf8',
  LIGHT_BLUE: '#60a5fa',
  DARK_BLUE: '#1e3a8a',
  NAVY: '#1e3a8a',
  RED: '#dc2626',
  GREEN: '#16a34a',
  LIGHT_GREEN: '#4ade80',
  DARK_GREEN: '#166534',
  YELLOW: '#eab308',
  ORANGE: '#f97316',
  PURPLE: '#9333ea',
  VIOLET: '#7c3aed',
  PINK: '#ec4899',
  BROWN: '#92400e',
  GREY: '#6b7280',
  GRAY: '#6b7280',
  SILVER: '#cbd5e1',
  GOLD: '#ca8a04',
}

export function sortColorHex(code?: string | null): string {
  const key = String(code || '').trim().toUpperCase().replace(/[\s-]+/g, '_')
  return SORT_COLOR_HEX[key] || '#94a3b8'
}
