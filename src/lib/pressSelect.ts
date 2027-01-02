import * as React from 'react'

const MOVE_PX = 10

/** Distinguish a tap from a scroll so mobile list drags do not pick the row under the finger. */
export function usePressSelect() {
  const start = React.useRef<{ x: number; y: number } | null>(null)

  return {
    onPointerDown: (e: React.PointerEvent) => {
      start.current = { x: e.clientX, y: e.clientY }
    },
    consumeClick: (e: React.MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const origin = start.current
      start.current = null
      if (!origin) return true
      return Math.hypot(e.clientX - origin.x, e.clientY - origin.y) <= MOVE_PX
    },
  }
}

export function shouldAutoFocusSearch() {
  if (typeof window === 'undefined') return true
  return !window.matchMedia('(pointer: coarse)').matches
}
