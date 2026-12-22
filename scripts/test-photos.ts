/**
 * Photos on Azania Maps (src/maps/photos.ts, src/maps/data.ts), a place's,
 * a town's and the nation's, checked without a browser: the size a photo
 * is scaled down to before it's sent, the name it's sent under, a file's
 * weight in words, where a photo lies in the frame it's opened in, a photo
 * moved up or down the editor's sheet, the photos a document carries as
 * the map shows them, how the photos of towns and nations abroad are kept
 * and who may set them, and what of the nation's settings someone other
 * than an admin may set.
 *
 *   pnpm test:photos
 */
import { mapPlace, mapTown, photoIdsOf, photosOf, type MapPhoto } from '../src/maps/data'
import {
  abroadPageOf,
  abroadPhotoKey,
  abroadPhotoRow,
  abroadRowOf,
  beyondPhotos,
  bytesWords,
  containRect,
  fitWithin,
  mayPictureAbroad,
  mayPictureAnyAbroad,
  moved,
  NO_STANDING,
  ownerKey,
  PHOTO_LONG_SIDE,
  PHOTO_QUALITIES,
  PHOTO_SEND_BYTES,
  photoFilename,
  standingAbroad,
} from '../src/maps/photos'
import { cartographyOf } from '../src/maps/cartography'
import type { Media, Place, Town } from '../src/payload-types'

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

// The photos a document carries, as the map shows them: a place's, a town's, the nation's settings alike.
{
  const media = (id: number, mimeType = 'image/jpeg', url: string | null = `/media/${id}.jpg`) =>
    ({
      id,
      alt: `Photo ${id}`,
      url,
      mimeType,
      width: 1920,
      height: 1080,
      sizes: { thumbnail: { url: `/media/${id}-480.jpg` }, card: { url: `/media/${id}-960.jpg` } },
    }) as unknown as Media
  const shown = (id: number): MapPhoto => ({
    id,
    alt: `Photo ${id}`,
    url: `/media/${id}.jpg`,
    width: 1920,
    height: 1080,
    thumb: `/media/${id}-480.jpg`,
    card: `/media/${id}-960.jpg`,
    addedBy: null,
  })
  const found = new Map([3, 1, 2].map((id) => [id, shown(id)]))

  check(same(photoIdsOf({ photos: [3, media(1), null, 2] }), [3, 1, 2]), 'ids in order, whether ids or media, a gap left out')
  check(photoIdsOf(null).length === 0 && photoIdsOf({}).length === 0 && photoIdsOf({ photos: null }).length === 0, 'nothing carried: no ids')
  check(same(photosOf({ photos: [2, 3, 1] }, found).map((photo) => photo.id), [2, 3, 1]), 'read at depth 0: looked up by id, in the document’s order')
  check(same(photosOf({ photos: [2, 9, 1] }, found).map((photo) => photo.id), [2, 1]), 'a photo whose media is gone is left out')
  check(photosOf({ photos: [1, 2] }).length === 0, 'ids and nothing to look them up in: none')
  check(same(photosOf({ photos: [media(4), media(5)] }), [shown(4), shown(5)]), 'read at depth 1: the media carried, as the map shows them')
  check(
    same(photosOf({ photos: [media(4), media(6, 'audio/mpeg'), media(7, 'image/png', null)] }).map((photo) => photo.id), [4]),
    'what isn’t an image, or has no file, is left out',
  )
  check(photosOf({ photos: [] }, found).length === 0 && photosOf(null, found).length === 0, 'none carried: none shown')

  const town = mapTown({ id: 12, name: 'GirlieTown', slug: 'girlietown', townyId: 'abc', photos: [3, 1], claims: [], updatedAt: '', createdAt: '' } as unknown as Town, found)
  check(same(town.photos.map((photo) => photo.id), [3, 1]), 'a town carries its photos, the lead first')
  check(mapTown({ id: 13, name: 'Bare', slug: 'bare', townyId: 'def', claims: [], updatedAt: '', createdAt: '' } as unknown as Town, found).photos.length === 0, 'a town without: none, not undefined')
  const place = mapPlace({ id: 5, name: 'Café', category: 'cafe', point: { x: 1, z: 2 }, photos: [2], updatedAt: '', createdAt: '' } as unknown as Place, found)
  check(same(place?.photos.map((photo) => photo.id), [2]), 'a place the same way')
}

check(ownerKey({ kind: 'town', id: 12 }) === 'town:12' && ownerKey({ kind: 'nation' }) === 'nation', 'whose photos, as a key')

// Towns and nations abroad: kept by a town's Towny id, a nation's name in any case, with spaces or underscores.
{
  const id = 'f3a1c2d4-0000-4000-8000-000000000001'
  check(abroadPhotoKey('town', ` ${id} `) === id, 'a town abroad is kept by its Towny id, trimmed')
  check(abroadPhotoKey('town', 'AbC') === 'AbC', 'and an id’s case is its own')
  check(
    abroadPhotoKey('nation', 'The_Balkan_Kingdom') === 'the balkan kingdom' &&
      abroadPhotoKey('nation', '  the  BALKAN kingdom ') === 'the balkan kingdom',
    'a nation by its name: any case, spaces or underscores, alike',
  )
  check(
    same(abroadPhotoRow({ kind: 'abroad-town', id, slug: 'oasis' }), { kind: 'town', key: id }) &&
      same(abroadPhotoRow({ kind: 'abroad-nation', name: 'New_Zealand', slug: 'new-zealand' }), { kind: 'nation', key: 'new zealand' }),
    'an owner abroad as its row',
  )
  check(
    ownerKey({ kind: 'abroad-town', id, slug: 'oasis' }) === `abroad-town:${id}` &&
      ownerKey({ kind: 'abroad-nation', name: 'New_Zealand', slug: 'new-zealand' }) === ownerKey({ kind: 'abroad-nation', name: 'new zealand', slug: 'x' }),
    'as a key, a nation spelt either way is the one nation; the page doesn’t enter into it',
  )
  check(ownerKey({ kind: 'abroad-town', id: '12', slug: 'a' }) !== ownerKey({ kind: 'town', id: 12 }), 'a town abroad is never one of Azania’s by its key')
  check(same(abroadRowOf({ kind: 'nation', key: 'New_Zealand' }), { kind: 'nation', key: 'new zealand' }), 'a row read back, as kept')
  check(abroadRowOf({ kind: 'place', key: 'x' }) === null && abroadRowOf({ kind: 'town', key: '  ' }) === null && abroadRowOf(null) === null, 'a row naming nothing: none')

  // Where someone lives abroad, by the world's reading.
  const world = [
    { id: 'oasis', nation: 'New_Zealand', people: ['Kiwi_Bob', '.BedrockAnn'] },
    { id: 'harbour', nation: 'New_Zealand', people: ['Tui'] },
    { id: 'lonely', nation: null, people: ['Hermit'] },
    { id: 'quarry', nation: 'New_Zealand', people: [] },
    { id: null, nation: 'Atlantis', people: ['kiwi_bob'] },
  ]
  check(same(standingAbroad(['KIWI_BOB'], world), { towns: ['oasis'], nations: ['new zealand'] }), 'a resident, in any case: their town and its nation')
  check(same(standingAbroad([' .bedrockann '], world), { towns: ['oasis'], nations: ['new zealand'] }), 'a Bedrock player by their dotted name')
  check(same(standingAbroad(['Hermit'], world), { towns: ['lonely'], nations: [] }), 'a town of no nation: the town alone')
  check(standingAbroad(['Nobody'], world) === NO_STANDING && standingAbroad([], world) === NO_STANDING && standingAbroad(['  '], world) === NO_STANDING, 'nobody there, or no name: nowhere')
  check(same(standingAbroad(['BedrockAnn'], world), NO_STANDING), 'the dot is part of a Bedrock name')
  check(
    same(standingAbroad(['Hermit', '.BedrockAnn'], world), { towns: ['oasis', 'lonely'], nations: ['new zealand'] }),
    'someone of two names, Java and Bedrock: the towns and nations of both',
  )
  check(!standingAbroad(['kiwi_bob'], world).nations.includes('atlantis'), 'a town the map gives no id counts for nothing')

  const bob = standingAbroad(['Kiwi_Bob'], world)
  const town = (key: string) => ({ kind: 'town' as const, key })
  const nation = (key: string) => ({ kind: 'nation' as const, key })
  check(mayPictureAbroad('none', bob, town('oasis')), 'a resident sets their own town’s photos, with no rank at all')
  check(mayPictureAbroad('none', bob, nation('New_Zealand')) && mayPictureAbroad('none', bob, nation('new zealand')), 'and their nation’s, however it’s spelt')
  check(!mayPictureAbroad('none', bob, town('harbour')), 'not another town of their nation')
  check(!mayPictureAbroad('nation', bob, town('lonely')) && !mayPictureAbroad('nation', NO_STANDING, nation('new zealand')), 'nor anywhere else, even of the nation rank')
  check(!mayPictureAbroad('town', NO_STANDING, town('oasis')), 'the town rank alone sets nothing abroad')
  check(
    mayPictureAbroad(cartographyOf({ cartography: 'world' }), NO_STANDING, town('harbour')) &&
      mayPictureAbroad(cartographyOf({ role: 'editor' }), NO_STANDING, nation('atlantis')),
    'the world rank and staff, anywhere abroad',
  )
  check(mayPictureAnyAbroad('none', bob) && !mayPictureAnyAbroad('nation', NO_STANDING) && mayPictureAnyAbroad('world', NO_STANDING), 'who may send photos for abroad at all')

  // The page the map names after setting them, checked: anyone may send anything.
  check(
    same(abroadPageOf({ kind: 'abroad-town', id, slug: 'oasis-f3a1' }), {
      owner: { kind: 'abroad-town', id, slug: 'oasis-f3a1' },
      path: '/maps/abroad/oasis-f3a1',
    }),
    'a town abroad: its page',
  )
  check(abroadPageOf({ kind: 'abroad-nation', name: 'New_Zealand', slug: 'new-zealand' })?.path === '/maps/nation/new-zealand', 'a nation: its page')
  check(abroadPageOf({ kind: 'abroad-nation', name: 'New_Zealand', slug: 'atlantis' }) === null, 'a nation’s page is its own name’s, not another’s')
  check(
    abroadPageOf({ kind: 'abroad-town', id, slug: '../town/x' }) === null &&
      abroadPageOf({ kind: 'abroad-town', id, slug: 'Oasis' }) === null &&
      abroadPageOf({ kind: 'abroad-town', id: ' ', slug: 'oasis' }) === null,
    'no address out of the world’s pages, and none without an id',
  )
  check(abroadPageOf({ kind: 'town', id: 12, slug: 'oasis' }) === null && abroadPageOf(null) === null && abroadPageOf('oasis') === null, 'nothing else at all')
}

// The nation's settings: staff and the nation's cartographers set its photos from the map, and nothing else.
check(beyondPhotos({ photos: [1, 2] }).length === 0, 'photos alone: nothing beyond')
check(beyondPhotos({ photos: [] }).length === 0, 'none at all: still only the photos')
check(same(beyondPhotos({ photos: [1], relations: [] }), ['relations']), 'the diplomacy too: beyond')
check(same(beyondPhotos({ nations: [{ name: 'X' }], syncNote: 'hi' }), ['nations', 'syncNote']), 'the Towny nations and the result: beyond')
check(beyondPhotos({ photos: [1], siegeWatch: undefined }).length === 0, 'a field left undefined sets nothing')
check(beyondPhotos(null).length === 0 && beyondPhotos('photos').length === 0, 'no object: nothing')

if (failed) process.exit(1)
console.log('\nAll photo checks passed.')
