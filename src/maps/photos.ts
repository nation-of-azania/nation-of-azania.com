/**
 * A place's photos on Azania Maps, the parts that need no browser: the size
 * a photo is scaled down to before it's sent, the name it's sent under, how
 * a place's photos are laid out on its page, and where a photo lies in the
 * frame it's shown whole in. `pnpm test:photos`.
 */

/** A photo's long side as sent, in pixels: the largest copy the site keeps of any image (Media → `hero`). */
export const PHOTO_LONG_SIDE = 1920

/** JPEG qualities tried in turn: the first that fits `PHOTO_SEND_BYTES` is sent. */
export const PHOTO_QUALITIES = [0.85, 0.75, 0.6] as const

/** The most a photo may weigh as sent: under the server's 4 MB, and a function's 4.5 MB a request. */
export const PHOTO_SEND_BYTES = 3.5 * 1024 * 1024

/** The longest a photo's description may be. */
export const PHOTO_ALT_MAX = 160

/**
 * The size a picture is drawn at so that its long side is `max` at most,
 * its shape kept. Never larger than it came: a small picture stays as it is.
 */
export function fitWithin(width: number, height: number, max = PHOTO_LONG_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * The name a photo is sent under: the file's own, tidied, as a JPEG (which
 * is what the browser makes of it). A phone's "IMG_2041.HEIC" becomes
 * "img-2041.jpg"; a name with nothing left in it becomes "photo.jpg".
 */
export function photoFilename(name: string): string {
  const stem = name
    .replace(/\.[^./\\]+$/, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  return `${stem || 'photo'}.jpg`
}

/** "412 KB", "6.2 MB": a file's weight, as the editor says it. */
export function bytesWords(bytes: number): string {
  if (bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  const mb = bytes / (1024 * 1024)
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`
}

/**
 * How a place's photos lie on its page. One stands alone; two stand side by
 * side; from three, the lead runs the panel's width and the rest share a
 * strip beneath it, so a full six is the lead over a row of five. A cell's
 * shape follows how many share the strip: a screenshot's 16:9 while there's
 * room, squarer as it fills, so the strip keeps much the same height.
 */
export type PhotoLayout = {
  /** Whether the first photo runs the full width, above the strip. */
  lead: boolean
  /** How many share the strip; none for a photo alone. */
  strip: number
  /** A strip cell's shape, as CSS takes it. */
  shape: '16 / 9' | '4 / 3' | '1 / 1'
}

export function photoLayout(count: number): PhotoLayout {
  if (count <= 1) return { lead: count === 1, strip: 0, shape: '16 / 9' }
  if (count === 2) return { lead: false, strip: 2, shape: '16 / 9' }
  const strip = count - 1
  return { lead: true, strip, shape: strip <= 3 ? '16 / 9' : strip === 4 ? '4 / 3' : '1 / 1' }
}

/**
 * Where a picture lies in a frame it's shown whole in, centred
 * (`object-fit: contain`): the frame's own measure, so a press beside the
 * picture can be told from one on it.
 */
export function containRect(
  frame: { width: number; height: number },
  picture: { width: number; height: number },
): { left: number; top: number; width: number; height: number } {
  if (!(picture.width > 0) || !(picture.height > 0) || !(frame.width > 0) || !(frame.height > 0)) {
    return { left: 0, top: 0, width: frame.width, height: frame.height }
  }
  const scale = Math.min(frame.width / picture.width, frame.height / picture.height)
  const width = picture.width * scale
  const height = picture.height * scale
  return { left: (frame.width - width) / 2, top: (frame.height - height) / 2, width, height }
}

/** A list with the item at `from` moved to `to`; the list itself when there's nothing to move. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}
