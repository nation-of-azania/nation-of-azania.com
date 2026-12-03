import { fitWithin, PHOTO_QUALITIES, PHOTO_SEND_BYTES, photoFilename } from '@/maps/photos'

/**
 * A photo made ready to send, in the browser: drawn once on a canvas no
 * longer than 1,920 pixels a side and saved as a JPEG. A phone's photo of
 * several megabytes comes out at a few hundred kilobytes, which a function
 * will take (4.5 MB a request) and the store has room for; drawn afresh, it
 * also leaves behind whatever the camera wrote into the file, where it was
 * taken included. A JPEG because every browser's canvas can write one;
 * Safari's writes no WebP, and would quietly hand back a PNG instead.
 */

export type ScaledPhoto = {
  blob: Blob
  name: string
  width: number
  height: number
  /** The file's weight as picked. */
  before: number
}

/** Why a file couldn't be made ready, in words for the person who picked it. */
export class PhotoError extends Error {}

type Drawable = { source: CanvasImageSource; width: number; height: number; close: () => void }

/** The file as a picture the canvas can draw, turned the way the camera held it. */
async function decode(file: Blob): Promise<Drawable> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // An older browser, or a format only <img> reads: try that.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    throw new PhotoError('isn’t a picture this browser can read. Try a JPEG or a PNG.')
  }
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))

/** Scales a picked file down for sending. Throws a PhotoError that reads on after the file's name. */
export async function scalePhoto(file: File): Promise<ScaledPhoto> {
  // A phone may give no type at all; anything that says it's something else is turned away unread.
  if (file.type && !file.type.startsWith('image/')) throw new PhotoError('isn’t a picture.')
  const picture = await decode(file)
  try {
    const { width, height } = fitWithin(picture.width, picture.height)
    if (!width || !height) throw new PhotoError('is empty.')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new PhotoError('couldn’t be scaled down in this browser.')
    // A JPEG has no see-through: whatever was, stands on white.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(picture.source, 0, 0, width, height)
    let blob: Blob | null = null
    for (const quality of PHOTO_QUALITIES) {
      blob = await toJpeg(canvas, quality)
      if (blob && blob.size <= PHOTO_SEND_BYTES) break
    }
    // Let go of the pixels now, rather than when the collector gets to it: six phone photos are a lot of memory.
    canvas.width = 0
    canvas.height = 0
    if (!blob || blob.type !== 'image/jpeg') throw new PhotoError('couldn’t be scaled down in this browser.')
    if (blob.size > PHOTO_SEND_BYTES) throw new PhotoError('is still too large after scaling down.')
    return { blob, name: photoFilename(file.name), width, height, before: file.size }
  } finally {
    picture.close()
  }
}
