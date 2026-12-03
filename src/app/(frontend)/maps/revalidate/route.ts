import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { createLocalReq, getPayload } from 'payload'

import { mayPictureAbroadFor } from '@/access/abroad'
import { canDrawOnMap, canDrawViews, canSetDiplomacy, mapRightsFor } from '@/access/maps'
import { abroadPageOf, abroadPhotoRow } from '@/maps/photos'

/**
 * Regenerates the cached pages of Azania Maps at once, called by the map
 * after someone draws, so their place, road or event is on the page the
 * server next sends rather than a minute later (the pages otherwise
 * revalidate on their own, see ../layout.tsx). Only for the signed-in
 * people who may draw at all, or set the diplomacy; everyone else waits
 * the minute.
 *
 * After the photos of a town or a nation abroad are set, the map names
 * that one (`{ abroad: owner }`, src/maps/photos.ts → PhotoOwner), and only
 * its page is regenerated, for whoever may set them (src/access/abroad.ts):
 * its residents, who may draw nowhere, among them.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  const req = user ? await createLocalReq({ user }, payload) : null
  if (!req) return Response.json({ revalidated: false }, { status: 403 })

  // A body only ever names a page abroad; the map's other saves send none.
  const body: unknown = await request.json().catch(() => null)
  const abroad = abroadPageOf((body as { abroad?: unknown } | null)?.abroad)
  if (abroad) {
    if (!(await mayPictureAbroadFor(req, abroadPhotoRow(abroad.owner)))) {
      return Response.json({ revalidated: false }, { status: 403 })
    }
    revalidatePath(abroad.path)
    return Response.json({ revalidated: true, path: abroad.path }, { headers: NO_STORE })
  }

  const may = canDrawOnMap(await mapRightsFor(req)) || canSetDiplomacy(user) || (await canDrawViews(req))
  if (!may) return Response.json({ revalidated: false }, { status: 403 })
  // The layout's own path, route group and all: that is the tag every page beneath it carries.
  revalidatePath('/(frontend)/maps', 'layout')
  return Response.json({ revalidated: true }, { headers: NO_STORE })
}
