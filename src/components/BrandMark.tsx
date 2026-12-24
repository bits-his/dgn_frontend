import { cn } from '@/lib/utils'
import { mediaUrl } from '@/lib/maintenanceForm'

function logoSrc(src?: string | null) {
  if (!src) return APP_LOGO_SRC
  if (src.startsWith('/uploads/') || src.startsWith('http') || src.startsWith('data:') || src.startsWith('blob:')) {
    return mediaUrl(src)
  }
  return src
}

export const APP_LOGO_SRC = '/factory-manager-icon.png'
export const DGN_LOGO_SRC = APP_LOGO_SRC

type BrandMarkProps = {
  className?: string
  size?: number
  alt?: string
}

export function BrandMark({ className, size = 44, alt = 'Factory Manager', src }: BrandMarkProps & { src?: string | null }) {
  return (
    <img
      src={logoSrc(src)}
      alt={alt}
      width={size}
      height={size}
      className={cn('shrink-0 object-contain', className)}
    />
  )
}
