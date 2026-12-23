import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Copy, MapPin, MapPinOff, X, ExternalLink, Check } from 'lucide-react'
import { mediaUrl } from '@/lib/maintenanceForm'
import {
  distanceMeters,
  formatCoords,
  hasCoords,
  mapsUrl,
  metaFor,
  type PhotoMeta,
} from '@/lib/photoLocation'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'

/** Full-screen in-page photo viewer (replaces opening images in a new tab). */
export function PhotoLightbox({
  photos,
  meta,
  index,
  onClose,
  onIndexChange,
}: {
  photos: string[]
  meta?: PhotoMeta[]
  index: number | null
  onClose: () => void
  onIndexChange: (i: number) => void
}) {
  const open = index !== null && index >= 0 && index < photos.length
  const [copied, setCopied] = useState(false)

  const go = useCallback(
    (delta: number) => {
      if (index === null || photos.length < 2) return
      onIndexChange((index + delta + photos.length) % photos.length)
    },
    [index, photos.length, onIndexChange],
  )

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        // Stop parent dialogs from closing too.
        e.stopPropagation()
        e.stopImmediatePropagation()
        onClose()
      } else if (e.key === 'ArrowRight') {
        e.stopPropagation()
        go(1)
      } else if (e.key === 'ArrowLeft') {
        e.stopPropagation()
        go(-1)
      }
    }
    window.addEventListener('keydown', onKey, true)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = prevOverflow
    }
  }, [open, go, onClose])

  useEffect(() => setCopied(false), [index])

  if (!open || index === null) return null
  const src = photos[index]
  const m = metaFor(meta, src)
  const located = hasCoords(m)
  const bothSources =
    m?.exifLatitude != null && m?.deviceLatitude != null && m?.exifLongitude != null && m?.deviceLongitude != null
  const gap = bothSources
    ? distanceMeters(m!.exifLatitude!, m!.exifLongitude!, m!.deviceLatitude!, m!.deviceLongitude!)
    : null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-black/90 text-white"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
    >
      <div className="flex items-center justify-between px-3 py-2 text-sm" onClick={(e) => e.stopPropagation()}>
        <span className="tabular-nums text-white/80">
          {index + 1} / {photos.length}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="flex size-10 items-center justify-center rounded-full hover:bg-white/10"
          aria-label="Close"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
        {photos.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              go(-1)
            }}
            className="absolute left-2 z-10 flex size-11 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
            aria-label="Previous photo"
          >
            <ChevronLeft className="size-6" />
          </button>
        )}
        <img
          src={mediaUrl(src)}
          alt=""
          className="max-h-full max-w-full select-none object-contain"
          onClick={(e) => e.stopPropagation()}
        />
        {photos.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              go(1)
            }}
            className="absolute right-2 z-10 flex size-11 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
            aria-label="Next photo"
          >
            <ChevronRight className="size-6" />
          </button>
        )}
      </div>

      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 px-4 py-3 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {located ? (
          <>
            <span className="flex items-center gap-1.5 font-mono text-sm">
              <MapPin className="size-4 text-emerald-400" />
              {formatCoords(m!.latitude, m!.longitude)}
            </span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-semibold uppercase tracking-wide text-white/80">
              {m!.source === 'both' ? 'EXIF + device GPS' : m!.source === 'exif' ? 'Photo EXIF' : 'Device GPS'}
            </span>
            {m!.accuracy != null && <span className="text-white/60">±{Math.round(m!.accuracy)} m</span>}
            {m!.capturedAt && <span className="text-white/60">{formatDateTime(m!.capturedAt)}</span>}
            {gap != null && (
              <span className={cn(gap > 500 ? 'text-amber-300' : 'text-white/60')}>
                Device was {gap < 1000 ? `${Math.round(gap)} m` : `${(gap / 1000).toFixed(1)} km`} from photo location
              </span>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                className="flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 hover:bg-white/10"
                onClick={() => {
                  void navigator.clipboard?.writeText(`${m!.latitude},${m!.longitude}`)
                  setCopied(true)
                }}
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <a
                href={mapsUrl(m!.latitude!, m!.longitude!)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 hover:bg-white/10"
              >
                <ExternalLink className="size-3.5" />
                Map
              </a>
            </div>
          </>
        ) : (
          <span className="flex items-center gap-1.5 text-white/60">
            <MapPinOff className="size-4" />
            No location recorded for this photo
          </span>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** Hook helper: manages which photo is open. */
export function useLightbox() {
  const [index, setIndex] = useState<number | null>(null)
  return {
    index,
    open: (i: number) => setIndex(i),
    close: () => setIndex(null),
    setIndex: (i: number) => setIndex(i),
  }
}
