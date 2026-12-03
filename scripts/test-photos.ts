/**
 * A place's photos on Azania Maps (src/maps/photos.ts), checked without a
 * browser: the size a photo is scaled down to before it's sent, the name
 * it's sent under, a file's weight in words, how a place's photos are laid
 * out on its page, where a photo lies in the frame it's opened in, and a
 * photo moved up or down the editor's sheet.
 *
 *   pnpm test:photos
 */
import { PLACE_PHOTOS_MAX } from '../src/maps/data'
import {
  bytesWords,
  containRect,
  fitWithin,
  moved,
  PHOTO_LONG_SIDE,
  PHOTO_QUALITIES,
  PHOTO_SEND_BYTES,
  photoFilename,
  photoLayout,
} from '../src/maps/photos'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

check(PHOTO_LONG_SIDE === 1920, 'a photo is sent 1,920 pixels long at most')
check(PHOTO_QUALITIES[0] === 0.85, 'at a quality of 0.85 first')
check(PHOTO_SEND_BYTES < 4 * 1024 * 1024, 'and never heavier than the server takes (4 MB)')

check(same(fitWithin(4000, 3000), { width: 1920, height: 1440 }), 'a phone’s 4000 × 3000 comes down to 1920 × 1440')
check(same(fitWithin(3000, 4000), { width: 1440, height: 1920 }), 'upright, to 1440 × 1920')
check(same(fitWithin(3840, 2160), { width: 1920, height: 1080 }), 'a 4K screenshot to 1920 × 1080')
check(same(fitWithin(1920, 1080), { width: 1920, height: 1080 }), 'one already that size is left as it is')
check(same(fitWithin(800, 600), { width: 800, height: 600 }), 'a small one is never made larger')
check(same(fitWithin(12000, 10), { width: 1920, height: 2 }), 'a sliver keeps its shape')
check(same(fitWithin(50000, 3), { width: 1920, height: 1 }), 'and at least a pixel')
check(same(fitWithin(0, 100), { width: 0, height: 0 }), 'nothing stays nothing')
check(same(fitWithin(4000, 3000, 960), { width: 960, height: 720 }), 'to another long side when asked')

check(photoFilename('IMG_2041.HEIC') === 'img-2041.jpg', 'a phone’s name is tidied, and says JPEG')
check(photoFilename('Hafen Café bei Nacht.PNG') === 'hafen-cafe-bei-nacht.jpg', 'spaces and accents go')
check(photoFilename('2026-10-30_21.14.05.png') === '2026-10-30-21-14-05.jpg', 'only the last extension is the extension')
check(photoFilename('.png') === 'photo.jpg' && photoFilename('') === 'photo.jpg', 'a name with nothing in it is "photo"')
check(photoFilename('日本.jpg') === 'photo.jpg', 'as is one with no Latin letters')
check(photoFilename(`${'a'.repeat(200)}.jpg`).length === 64, 'a long name is cut')
check(photoFilename('screenshot') === 'screenshot.jpg', 'a name without an extension')

check(bytesWords(412 * 1024) === '412 KB', 'kilobytes, whole')
check(bytesWords(6.24 * 1024 * 1024) === '6.2 MB', 'megabytes, to a tenth')
check(bytesWords(12.4 * 1024 * 1024) === '12 MB', 'whole from ten')
check(bytesWords(300) === '300 B', 'bytes')

check(same(photoLayout(0), { lead: false, strip: 0, shape: '16 / 9' }), 'no photos: nothing')
check(same(photoLayout(1), { lead: true, strip: 0, shape: '16 / 9' }), 'one stands alone')
check(same(photoLayout(2), { lead: false, strip: 2, shape: '16 / 9' }), 'two stand side by side')
check(same(photoLayout(3), { lead: true, strip: 2, shape: '16 / 9' }), 'three: the lead over two')
check(same(photoLayout(4), { lead: true, strip: 3, shape: '16 / 9' }), 'four: the lead over three')
check(same(photoLayout(5), { lead: true, strip: 4, shape: '4 / 3' }), 'five: the strip’s cells squarer')
check(same(photoLayout(6), { lead: true, strip: 5, shape: '1 / 1' }), 'six: the lead over a row of five squares')
check(
  Array.from({ length: PLACE_PHOTOS_MAX + 1 }, (_, count) => photoLayout(count)).every(
    (layout, count) => (layout.lead ? 1 : 0) + (layout.lead || layout.strip ? layout.strip : 0) === count,
  ),
  'every photo has its cell, up to the most a place may have',
)
{
  // The strip's height in a 416-pixel panel: much the same however many share it.
  const heights = [4, 5, 6].map((count) => {
    const { strip, shape } = photoLayout(count)
    const [w, h] = shape.split(' / ').map(Number)
    return ((416 / strip) * h) / w
  })
  check(Math.max(...heights) - Math.min(...heights) < 8, 'from four photos the strip keeps its height')
}

check(
  same(containRect({ width: 1000, height: 500 }, { width: 400, height: 400 }), { left: 250, top: 0, width: 500, height: 500 }),
  'a square in a wide frame: bands left and right',
)
check(
  same(containRect({ width: 400, height: 800 }, { width: 1920, height: 1080 }), { left: 0, top: 287.5, width: 400, height: 225 }),
  'a screenshot on a phone held upright: bands above and below',
)
check(
  same(containRect({ width: 300, height: 200 }, { width: 0, height: 0 }), { left: 0, top: 0, width: 300, height: 200 }),
  'a photo of no known size fills the frame',
)

check(same(moved(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']), 'the last made the lead')
check(same(moved(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']), 'the lead moved one later')
{
  const list = ['a', 'b']
  check(moved(list, 0, -1) === list && moved(list, 1, 2) === list && moved(list, 1, 1) === list, 'nowhere to go: the same list')
}

if (failed) process.exit(1)
console.log('\nAll photo checks passed.')
