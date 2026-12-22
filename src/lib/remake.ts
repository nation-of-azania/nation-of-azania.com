import { revalidatePath } from 'next/cache'
import type { PayloadRequest } from 'payload'

import { worldTowns } from '../access/standing'
import { worldSlug } from '../maps/abroad'
import { abroadHref, eventHref, MAPS_PATH, nationHref, placeHref, roadHref, townHref } from '../maps/url'

const HREF = { places: placeHref, roads: roadHref, events: eventHref }

/** Has the pages that show one place, road or event made again: its own, its town's, its nation's and the front. */
export async function remakeFeature(
  req: PayloadRequest,
  collection: keyof typeof HREF,
  doc: { id: number; town?: unknown; townKey?: string | null },
): Promise<void> {
  revalidatePath(MAPS_PATH)
  revalidatePath(HREF[collection](doc.id))
  const own =
    typeof doc.town === 'number'
      ? await req.payload.findByID({ collection: 'towns', id: doc.town, depth: 0, disableErrors: true, select: { slug: true, nation: true } })
      : null
  const abroad = own || !doc.townKey ? null : (await worldTowns(req))?.find(({ key }) => key === doc.townKey)
  if (own) revalidatePath(townHref(own.slug))
  if (abroad) revalidatePath(abroadHref(worldSlug(abroad.name)))
  const nation = own?.nation ?? abroad?.nation
  if (nation) revalidatePath(nationHref(worldSlug(nation)))
}
