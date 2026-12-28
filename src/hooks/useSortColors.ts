import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { SORT_COLORS, sortColorHex } from '@/lib/sortColors'

export type SortColorItem = {
  id?: number
  code: string
  name: string
  hex?: string | null
  sortOrder?: number
  isActive?: boolean
}

const FALLBACK_COLORS: SortColorItem[] = SORT_COLORS.map((c, idx) => ({
  code: c.code,
  name: c.name,
  hex: sortColorHex(c.code),
  sortOrder: idx,
  isActive: true,
}))

export function useSortColors() {
  const query = useQuery({
    queryKey: ['masters', 'colors'],
    queryFn: async () => {
      const { data } = await api.get('/masters/colors')
      const rows = Array.isArray(data?.data) ? (data.data as SortColorItem[]) : []
      return rows.length > 0 ? rows : FALLBACK_COLORS
    },
    staleTime: 60 * 1000,
  })

  const colors = query.data && query.data.length > 0 ? query.data : FALLBACK_COLORS

  const hexOf = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of colors) {
      if (c.code && c.hex) map.set(c.code.toUpperCase(), c.hex)
    }
    return (code?: string | null) => {
      const key = String(code || '').trim().toUpperCase().replace(/[\s-]+/g, '_')
      return map.get(key) || sortColorHex(key)
    }
  }, [colors])

  const nameOf = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of colors) {
      if (c.code) map.set(c.code.toUpperCase(), c.name)
    }
    return (code?: string | null) => {
      const key = String(code || '').trim().toUpperCase()
      return map.get(key) || code || '—'
    }
  }, [colors])

  return {
    colors,
    hexOf,
    nameOf,
    isLoading: query.isLoading,
  }
}
