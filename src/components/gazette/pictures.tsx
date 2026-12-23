import type { Media } from '@/payload-types'

/**
 * Pictures in the Gazette: an upload in the sizes it was saved in
 * (src/collections/Media.ts), for the browser to choose from. Plain images,
 * not next/image: the sizes are there already, and Vercel's image proxy is
 * metered.
 */

const isPicture = (media: Media | number | null | undefined): media is Media =>
  Boolean(media && typeof media === 'object' && media.url && (media.mimeType ?? 'image/').startsWith('image/'))

type Props = {
  media: Media | number | null | undefined
  /** How wide the picture is shown, as an image's `sizes`. */
  sizes: string
  /** Above the fold: fetched first instead of when it comes near. */
  first?: boolean
  className?: string
}

/** Whether there's anything to show: an upload that is there, and a picture. */
export const hasPicture = isPicture

export function Picture({ media, sizes, first = false, className }: Props) {
  if (!isPicture(media)) return null
  const { thumbnail, card, hero } = media.sizes ?? {}
  const saved = [thumbnail, card, hero, media].flatMap((size) => (size?.url && size.width ? [{ url: size.url, width: size.width }] : []))
  // Beside its smaller sizes the original adds nothing but weight.
  const candidates = saved.filter((size, index) => saved.findIndex((other) => other.width === size.width) === index && (size.width <= 1920 || saved.length === 1))
  const shown = card?.url ?? media.url!
  return (
    // eslint-disable-next-line @next/next/no-img-element -- see above
    <img
      alt={media.alt ?? ''}
      className={className}
      decoding="async"
      fetchPriority={first ? 'high' : undefined}
      height={media.height ?? undefined}
      loading={first ? undefined : 'lazy'}
      sizes={candidates.length > 1 ? sizes : undefined}
      src={shown}
      srcSet={candidates.length > 1 ? candidates.map((size) => `${size.url} ${size.width}w`).join(', ') : undefined}
      width={media.width ?? undefined}
    />
  )
}
