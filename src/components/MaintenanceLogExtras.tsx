import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Images, Loader2, MapPin, MapPinOff, X } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { NairaAmountInput } from '@/components/ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  DOWNTIME_DAY_OPTIONS,
  DOWNTIME_HOUR_OPTIONS,
  parsePhotoUrls,
  uploadImageFile,
  type DowntimeUnit,
  type PhotoUploadKind,
  mediaUrl,
} from '@/lib/maintenanceForm'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { PhotoLightbox, useLightbox } from '@/components/PhotoLightbox'
import {
  capturePhotoLocation,
  formatCoords,
  getDeviceLocation,
  hasCoords,
  metaFor,
  parsePhotoMeta,
  type PhotoMeta,
} from '@/lib/photoLocation'

function GpsBadge({ meta, small }: { meta?: PhotoMeta; small?: boolean }) {
  const ok = hasCoords(meta)
  return (
    <span
      title={ok ? `${formatCoords(meta!.latitude, meta!.longitude)} (${meta!.source})` : 'No location'}
      className={cn(
        'pointer-events-none absolute bottom-0.5 left-0.5 flex items-center justify-center rounded-full',
        small ? 'size-4' : 'size-6',
        ok ? 'bg-emerald-600 text-white' : 'bg-zinc-500/80 text-white',
      )}
    >
      {ok ? <MapPin className={small ? 'size-2.5' : 'size-3.5'} /> : <MapPinOff className={small ? 'size-2.5' : 'size-3.5'} />}
    </span>
  )
}

export function MaintenanceCostAndDowntime({
  cost,
  onCost,
  downUnit,
  downValue,
  onDownUnit,
  onDownValue,
}: {
  cost: string
  onCost: (v: string) => void
  downUnit: DowntimeUnit
  downValue: string
  onDownUnit: (u: DowntimeUnit) => void
  onDownValue: (v: string) => void
}) {
  const durationOptions = downUnit === 'days' ? DOWNTIME_DAY_OPTIONS : DOWNTIME_HOUR_OPTIONS

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <Label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Cost (₦)</Label>
        <NairaAmountInput
          value={cost}
          onChange={onCost}
          placeholder="0"
          className="mt-1 h-9"
          inputClassName="h-9 text-xs font-mono"
        />
      </div>
      <div>
        <Label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Downtime</Label>
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <Select
            value={downUnit}
            onValueChange={(val) => {
              const unit = val as DowntimeUnit
              onDownUnit(unit)
              onDownValue(unit === 'days' ? '1' : '1')
            }}
          >
            <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white dark:bg-zinc-950">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hours">Hours</SelectItem>
              <SelectItem value="days">Days</SelectItem>
            </SelectContent>
          </Select>
          <Select value={downValue} onValueChange={onDownValue}>
            <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white dark:bg-zinc-950">
              <SelectValue placeholder="Duration" />
            </SelectTrigger>
            <SelectContent>
              {durationOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  )
}

export function PhotoGallery({
  photos,
  meta,
  size = 'md',
  maxThumbs,
}: {
  photos: string[]
  meta?: PhotoMeta[] | string | null
  size?: 'sm' | 'md' | 'lg'
  /** Show only the first N thumbnails (viewer still pages through all). */
  maxThumbs?: number
}) {
  const lb = useLightbox()
  const metaList = Array.isArray(meta) ? meta : parsePhotoMeta(meta)
  if (!photos.length) return null
  const box =
    size === 'lg' ? 'size-24 sm:size-28' : size === 'sm' ? 'size-10' : 'size-16 sm:size-20'
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {(maxThumbs ? photos.slice(0, maxThumbs) : photos).map((src, idx) => (
          <button
            type="button"
            key={`${src.slice(0, 32)}-${idx}`}
            onClick={(e) => {
              e.stopPropagation()
              lb.open(idx)
            }}
            className={cn(
              'relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800',
              box,
            )}
          >
            <img src={mediaUrl(src)} alt="" className="size-full object-cover" loading="lazy" />
            {metaList.length > 0 && <GpsBadge meta={metaFor(metaList, src)} small={size === 'sm'} />}
          </button>
        ))}
        {maxThumbs && photos.length > maxThumbs ? (
          <button
            type="button"
            className="text-[10px] font-semibold text-zinc-500"
            onClick={(e) => {
              e.stopPropagation()
              lb.open(maxThumbs)
            }}
          >
            +{photos.length - maxThumbs}
          </button>
        ) : null}
      </div>
      <PhotoLightbox
        photos={photos}
        meta={metaList}
        index={lb.index}
        onClose={lb.close}
        onIndexChange={lb.setIndex}
      />
    </>
  )
}

const PHOTO_ACCEPT = 'image/*,.heic,.heif,image/heic,image/heif'

export function MaintenancePhotoPicker({
  photos,
  onChange,
  label = 'Photos',
  variant = 'default',
  required = false,
  kind = 'maintenance',
  meta,
  onMetaChange,
  requireGps = false,
}: {
  photos: string[]
  onChange: (next: string[]) => void
  label?: string
  /** Larger camera/gallery controls for phone use (security gate). */
  variant?: 'default' | 'phone'
  required?: boolean
  /** Folder used when uploading immediately after pick. */
  kind?: PhotoUploadKind
  /** Per-photo location metadata (EXIF + device GPS). */
  meta?: PhotoMeta[]
  onMetaChange?: (next: PhotoMeta[]) => void
  /** Reject photos that have neither EXIF GPS nor device GPS. */
  requireGps?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lb = useLightbox()
  // Keep latest meta for async uploads.
  const metaRef = useRef<PhotoMeta[]>(meta || [])
  useEffect(() => {
    metaRef.current = meta || []
  }, [meta])
  const trackMeta = Boolean(onMetaChange)

  function removeAt(idx: number) {
    const url = photos[idx]
    onChange(photos.filter((_, i) => i !== idx))
    if (onMetaChange) onMetaChange(metaRef.current.filter((m) => m.url !== url))
  }

  async function addFiles(files: FileList | null) {
    if (!files?.length || busy) return
    setError(null)
    setBusy(true)
    const next = [...photos]
    const nextMeta = [...metaRef.current]
    const failures: string[] = []
    // One device GPS request per batch of picked files.
    const devicePromise = trackMeta ? getDeviceLocation() : null
    devicePromise?.catch(() => undefined)
    try {
      for (const file of Array.from(files)) {
        if (next.length >= 8) break
        try {
          let loc = null as Awaited<ReturnType<typeof capturePhotoLocation>> | null
          if (devicePromise) {
            loc = await capturePhotoLocation(file, devicePromise)
            if (requireGps && !hasCoords(loc.location)) {
              failures.push(
                loc.deviceError?.message ||
                  'Could not get GPS location for this photo. Turn on location and try again.',
              )
              continue
            }
          }
          const url = await uploadImageFile(file, kind)
          next.push(url)
          if (loc) nextMeta.push({ url, ...loc.location })
        } catch (err) {
          const msg =
            (err as { response?: { data?: { err?: string; msg?: string } }; message?: string })
              .response?.data?.err ||
            (err as { response?: { data?: { msg?: string } } }).response?.data?.msg ||
            (err as { message?: string }).message ||
            'Could not upload photo'
          failures.push(msg)
        }
      }
      if (next.length !== photos.length) {
        onChange(next)
        if (onMetaChange) onMetaChange(nextMeta)
      }
      if (failures.length) {
        setError(failures[0])
      }
    } finally {
      setBusy(false)
    }
  }

  const phone = variant === 'phone'
  const canAdd = photos.length < 8 && !busy

  return (
    <div>
      <Label
        className={cn(
          'font-bold text-zinc-700 dark:text-zinc-300',
          phone ? 'text-sm' : 'text-xs',
        )}
      >
        {label}
        {required ? <span className="text-red-600"> *</span> : null}
      </Label>

      {phone ? (
        <div className="mt-2 space-y-3">
          {canAdd && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label
                className={cn(
                  'flex h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-zinc-900 text-sm font-semibold text-white active:bg-zinc-800',
                  busy && 'pointer-events-none opacity-70',
                )}
              >
                {busy ? <Loader2 className="size-5 shrink-0 animate-spin" /> : <Camera className="size-5 shrink-0" />}
                {busy ? (trackMeta ? 'Locating & uploading…' : 'Uploading…') : 'Take photo'}
                <input
                  type="file"
                  accept={PHOTO_ACCEPT}
                  capture="environment"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => {
                    void addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
              <label
                className={cn(
                  'flex h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white text-sm font-semibold text-zinc-800 active:bg-zinc-50',
                  busy && 'pointer-events-none opacity-70',
                )}
              >
                {busy ? <Loader2 className="size-5 shrink-0 animate-spin" /> : <Images className="size-5 shrink-0" />}
                {busy ? 'Uploading…' : 'From gallery'}
                <input
                  type="file"
                  accept={PHOTO_ACCEPT}
                  multiple
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => {
                    void addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
          )}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          {requireGps ? (
            <p className="flex items-center gap-1 text-xs text-zinc-500">
              <MapPin className="size-3.5" />
              GPS location is required. Allow location access when asked.
            </p>
          ) : null}
          {photos.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-6 text-center text-sm text-zinc-500">
              Take a clear photo of the load, goods, or vehicle.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((src, idx) => (
                <div
                  key={`${src.slice(0, 48)}-${idx}`}
                  className="relative aspect-[4/3] overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100"
                >
                  <img
                    src={mediaUrl(src)}
                    alt="Uploaded photo"
                    className="size-full cursor-zoom-in object-cover"
                    onClick={() => lb.open(idx)}
                    onError={(e) => {
                      e.currentTarget.style.opacity = '0.2'
                      e.currentTarget.title = 'Could not preview image — check connection or reload'
                    }}
                  />
                  {trackMeta && <GpsBadge meta={metaFor(meta, src)} />}
                  <button
                    type="button"
                    className="absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-black/70 text-white"
                    onClick={() => removeAt(idx)}
                    aria-label="Remove photo"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-1 space-y-1.5">
          <div className="flex flex-wrap gap-2">
            {photos.map((src, idx) => (
              <div
                key={`${src.slice(0, 48)}-${idx}`}
                className="relative size-16 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
              >
                <img
                  src={mediaUrl(src)}
                  alt="Uploaded photo"
                  className="size-full cursor-zoom-in object-cover"
                  onClick={() => lb.open(idx)}
                  onError={(e) => {
                    e.currentTarget.style.opacity = '0.2'
                    e.currentTarget.title = 'Could not preview image — check connection or reload'
                  }}
                />
                {trackMeta && <GpsBadge meta={metaFor(meta, src)} small />}
                <button
                  type="button"
                  className="absolute right-0.5 top-0.5 flex size-5 items-center justify-center rounded-full bg-black/70 text-white"
                  onClick={() => removeAt(idx)}
                  aria-label="Remove photo"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
            {canAdd && (
              <label className="flex size-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-zinc-300 text-zinc-500 dark:border-zinc-700">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                <span className="text-[9px] font-semibold">{busy ? '…' : 'Add'}</span>
                <input
                  type="file"
                  accept={PHOTO_ACCEPT}
                  capture="environment"
                  multiple
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => {
                    void addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
            )}
          </div>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          {requireGps ? (
            <p className="text-[11px] text-zinc-500">
              <MapPin className="mr-0.5 inline size-3" />
              GPS location is required. Allow location access when asked.
            </p>
          ) : null}
        </div>
      )}
      <PhotoLightbox
        photos={photos}
        meta={meta}
        index={lb.index}
        onClose={lb.close}
        onIndexChange={lb.setIndex}
      />
    </div>
  )
}

export type MaintenanceViewRecord = {
  id: number
  title: string
  maintenanceType?: string | null
  status?: string | null
  technician?: string | null
  cost?: number | string | null
  downtimeMinutes?: number | string | null
  partsReplaced?: string | null
  notes?: string | null
  photoUrls?: string[] | string | null
  photoMeta?: PhotoMeta[] | string | null
  startedAt?: string | null
  endedAt?: string | null
  performedDate?: string | null
  createdAt?: string | null
  machine?: { id?: number; name?: string; code?: string } | null
}

function money(n: number | string | null | undefined) {
  const v = Number(n || 0)
  return `₦${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function minsLabel(min: number | string | null | undefined) {
  const n = Number(min || 0)
  if (!(n > 0)) return '0 min'
  if (n >= 60) {
    const h = Math.floor(n / 60)
    const m = Math.round(n % 60)
    return m > 0 ? `${h}h ${m}m` : `${h}h`
  }
  return `${n} min`
}

export function MaintenanceViewDialog({
  record,
  open,
  onOpenChange,
  onEdit,
}: {
  record: MaintenanceViewRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit?: (record: MaintenanceViewRecord) => void
}) {
  if (!record) return null
  const photos = parsePhotoUrls(record.photoUrls)
  const from = record.startedAt || record.performedDate || record.createdAt
  const to = record.endedAt || record.performedDate

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-zinc-900">
            {record.title || 'Maintenance'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-1.5">
            {record.maintenanceType ? (
              <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                {record.maintenanceType}
              </span>
            ) : null}
            {record.status ? (
              <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                {record.status}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 text-xs">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">When</p>
              <p className="mt-0.5 font-semibold text-zinc-900">{formatDateTime(from || '')}</p>
              {to && from && String(to) !== String(from) ? (
                <p className="text-[11px] text-zinc-500">→ {formatDateTime(to)}</p>
              ) : null}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Machine</p>
              <p className="mt-0.5 font-semibold text-zinc-900">
                {record.machine?.name || '—'}
                {record.machine?.code ? ` (${record.machine.code})` : ''}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Technician</p>
              <p className="mt-0.5 font-semibold text-zinc-900">{record.technician || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Cost</p>
              <p className="mt-0.5 font-semibold text-zinc-900">{money(record.cost)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Downtime</p>
              <p className="mt-0.5 font-semibold text-zinc-900">{minsLabel(record.downtimeMinutes)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Parts</p>
              <p className="mt-0.5 font-semibold text-zinc-900">{record.partsReplaced || '—'}</p>
            </div>
          </div>

          {record.notes ? (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Notes</p>
              <p className="mt-1 text-xs text-zinc-700 whitespace-pre-wrap">{record.notes}</p>
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Photos {photos.length ? `(${photos.length})` : ''}
            </p>
            {photos.length > 0 ? (
              <PhotoGallery photos={photos} meta={record.photoMeta} size="lg" />
            ) : (
              <p className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-3 py-6 text-center text-xs text-zinc-500">
                No photos attached to this record.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {onEdit ? (
            <Button
              type="button"
              variant="outline"
              className="h-9 text-xs"
              onClick={() => {
                onOpenChange(false)
                onEdit(record)
              }}
            >
              Edit
            </Button>
          ) : null}
          <Button type="button" className="h-9 text-xs" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
