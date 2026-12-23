export type PhotoMeta = {
  url: string
  /** Best coordinate: EXIF if present, otherwise device GPS. */
  latitude: number | null
  longitude: number | null
  accuracy?: number | null
  capturedAt?: string | null
  source?: 'exif' | 'gps' | 'both' | null
  exifLatitude?: number
  exifLongitude?: number
  deviceLatitude?: number
  deviceLongitude?: number
  deviceAccuracy?: number
}

export type CapturedLocation = Omit<PhotoMeta, 'url'>

type Coords = { latitude: number; longitude: number; accuracy?: number }

function validCoords(lat: unknown, lng: unknown): boolean {
  const a = Number(lat)
  const b = Number(lng)
  return (
    Number.isFinite(a) && Number.isFinite(b) && a >= -90 && a <= 90 && b >= -180 && b <= 180 &&
    !(a === 0 && b === 0)
  )
}

/** Read GPS + capture time from the ORIGINAL file (before canvas compression strips EXIF). */
export async function readExifLocation(
  file: File,
): Promise<{ coords: Coords | null; takenAt: string | null }> {
  try {
    const exifr = (await import('exifr')).default
    const data = (await exifr.parse(file, {
      gps: true,
      pick: ['latitude', 'longitude', 'DateTimeOriginal', 'CreateDate'],
    })) as
      | { latitude?: number; longitude?: number; DateTimeOriginal?: Date; CreateDate?: Date }
      | undefined
    if (!data) return { coords: null, takenAt: null }
    const taken = data.DateTimeOriginal || data.CreateDate
    const takenAt = taken instanceof Date && !Number.isNaN(taken.getTime()) ? taken.toISOString() : null
    if (validCoords(data.latitude, data.longitude)) {
      return { coords: { latitude: Number(data.latitude), longitude: Number(data.longitude) }, takenAt }
    }
    return { coords: null, takenAt }
  } catch {
    return { coords: null, takenAt: null }
  }
}

export class DeviceLocationError extends Error {
  code: 'unsupported' | 'denied' | 'unavailable' | 'timeout'
  constructor(code: DeviceLocationError['code'], message: string) {
    super(message)
    this.code = code
  }
}

/** Current device position via the browser Geolocation API. */
export function getDeviceLocation(timeoutMs = 15000): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new DeviceLocationError('unsupported', 'This device/browser does not support location.'))
      return
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      reject(new DeviceLocationError('unsupported', 'Location needs a secure (https) connection.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new DeviceLocationError(
              'denied',
              'Location permission was denied. Allow location for this site in your browser settings.',
            ),
          )
        } else if (err.code === err.TIMEOUT) {
          reject(new DeviceLocationError('timeout', 'Getting your location took too long. Try again outdoors.'))
        } else {
          reject(new DeviceLocationError('unavailable', 'Your location is unavailable. Turn on GPS and try again.'))
        }
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    )
  })
}

/**
 * Collect both EXIF GPS (from the photo file) and the device's current GPS.
 * Primary coords prefer EXIF (where the photo was actually taken), falling back to device.
 */
export async function capturePhotoLocation(
  file: File,
  devicePromise: Promise<Coords>,
): Promise<{ location: CapturedLocation; deviceError: DeviceLocationError | null }> {
  const [exif, device] = await Promise.all([
    readExifLocation(file),
    devicePromise.then(
      (c) => ({ ok: true as const, c }),
      (e: unknown) => ({
        ok: false as const,
        e:
          e instanceof DeviceLocationError
            ? e
            : new DeviceLocationError('unavailable', 'Your location is unavailable.'),
      }),
    ),
  ])

  const exifC = exif.coords
  const devC = device.ok ? device.c : null
  const location: CapturedLocation = {
    latitude: exifC?.latitude ?? devC?.latitude ?? null,
    longitude: exifC?.longitude ?? devC?.longitude ?? null,
    accuracy: exifC ? null : devC?.accuracy ?? null,
    capturedAt: exif.takenAt || new Date().toISOString(),
    source: exifC && devC ? 'both' : exifC ? 'exif' : devC ? 'gps' : null,
    ...(exifC ? { exifLatitude: exifC.latitude, exifLongitude: exifC.longitude } : {}),
    ...(devC
      ? {
          deviceLatitude: devC.latitude,
          deviceLongitude: devC.longitude,
          ...(devC.accuracy != null ? { deviceAccuracy: devC.accuracy } : {}),
        }
      : {}),
  }
  return { location, deviceError: device.ok ? null : device.e }
}

export function hasCoords(m?: Partial<PhotoMeta> | null): boolean {
  return Boolean(m && validCoords(m.latitude, m.longitude))
}

export function formatCoords(lat?: number | null, lng?: number | null): string {
  if (lat == null || lng == null) return '—'
  return `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`
}

export function mapsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`
}

/** Distance in metres between two coordinates (haversine). */
export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function parsePhotoMeta(raw: unknown): PhotoMeta[] {
  if (!raw) return []
  let arr: unknown = raw
  if (typeof raw === 'string') {
    try {
      arr = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []
  return arr.filter(
    (m): m is PhotoMeta => Boolean(m) && typeof m === 'object' && typeof (m as PhotoMeta).url === 'string',
  )
}

export function metaFor(meta: PhotoMeta[] | undefined, url: string): PhotoMeta | undefined {
  return meta?.find((m) => m.url === url)
}
