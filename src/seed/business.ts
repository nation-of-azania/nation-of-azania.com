import type { Payload } from 'payload'

import { HOLDING, SUBSIDIARIES } from '../business/azeegle'
import type { Company } from '../payload-types'

/**
 * Sample companies for a development database: made up, like the rest of the
 * seed, and never on a live page: one belongs to another, one was struck, and
 * two have shops on the map. Then Azeegle's own, as the live site has them.
 * Idempotent, by name.
 */
export async function seedBusiness(payload: Payload, admin: number, mayor: number): Promise<void> {
  // Oasis by Towny's id, where the map answered: its page lists the companies at home there.
  const oasis = (await payload.find({ collection: 'towns', where: { slug: { equals: 'oasis' } }, limit: 1, depth: 0, select: { townyId: true } })).docs[0]?.townyId ?? null
  const company = async (data: Partial<Company> & Pick<Company, 'name'>): Promise<{ id: number; made: boolean }> => {
    const { docs } = await payload.find({ collection: 'companies', where: { name: { equals: data.name } }, limit: 1, depth: 0 })
    if (docs[0]) return { id: docs[0].id, made: false }
    const registered = { state: 'registered' as const, registeredAt: '2026-11-20T12:00:00.000Z' }
    const { id } = await payload.create({ collection: 'companies', data: { ...registered, ...(data.town ? { townKey: oasis } : {}), ...data } as Company, depth: 0 })
    return { id, made: true }
  }
  const tie = (data: Record<string, unknown>) => payload.create({ collection: 'company-ties', data: { agreed: true, ...data } as never, depth: 0 })

  const group = await company({
    name: 'Sunstone Holdings', motto: 'We own things, gently.', trade: 'holding', awning: 'deep', sign: 'key', town: 'Oasis', keeper: admin,
    about: 'Sunstone looks after a handful of small companies in the heartland.\n\nIt makes nothing itself and is proud of how well.',
  })
  const bakery = await company({
    name: 'Sunwell Bakery', motto: 'Bread by sunrise.', trade: 'food', awning: 'lamp', sign: 'bread', town: 'Oasis', keeper: mayor,
    about: 'Bread, pies and honey cake for hungry river diggers. The ovens are lit before the sun is.',
  })
  const picks = await company({ name: 'Deepcut Picks', motto: 'Sharpened while you wait.', trade: 'tools', awning: 'clay', sign: 'pickaxe', town: 'Oasis', keeper: admin })
  const closed = await company({ name: 'Mudlark Boots', motto: 'Boots that kept the river out.', trade: 'fashion', awning: 'leaf', sign: 'thread', keeper: admin, state: 'closed', closedAt: '2026-12-10T12:00:00.000Z' })
  await company({ name: 'Lamp & Wick', motto: 'A light for every window.', trade: 'goods', awning: 'sea', sign: 'lantern', town: 'Oasis', keeper: mayor, state: 'struck', reason: 'Sold matches next to the hay.' })

  // Azeegle's own, as a migration writes them on the live site (src/migrations/20261223_*_azeegle_holding.ts).
  const own = ({ at: _, ...words }: (typeof SUBSIDIARIES)[number] | typeof HOLDING) => company({ ...words, keeper: null, town: null })
  const holding = await own(HOLDING)
  for (const words of SUBSIDIARIES) {
    const { id, made } = await own(words)
    if (made) await tie({ company: id, kind: 'owner', holder: holding.id, share: 100 })
  }

  if (group.made) await tie({ company: group.id, kind: 'owner', player: 'IPaaat', role: 'Founder', share: 100 })
  if (bakery.made) {
    await tie({ company: bakery.id, kind: 'owner', player: 'DefinitelyCasi', role: 'Founder', share: 60 })
    await tie({ company: bakery.id, kind: 'owner', holder: group.id, share: 40 })
    await tie({ company: bakery.id, kind: 'staff', player: 'IPaaat', role: 'Taster' })
  }
  if (picks.made) await tie({ company: picks.id, kind: 'owner', holder: group.id, share: 100 })
  if (closed.made) await tie({ company: closed.id, kind: 'owner', player: 'IPaaat', role: 'Founder' })

  const shop = async (name: string, data: Record<string, unknown>) => {
    const { totalDocs } = await payload.count({ collection: 'places', where: { name: { equals: name } } })
    if (!totalDocs) await payload.create({ collection: 'places', data: { name, category: 'shop', ...data } as never, depth: 0 })
  }
  await shop('Sunwell Bakery, market stall', {
    description: 'Under the yellow awning.', hours: 'From sunrise', company: bakery.id, point: { x: 3424, y: 66, z: 5096 },
    wares: [{ item: 'Bread', chest: true }, { item: 'Pumpkin pie', chest: true }, { item: 'Sunrise buns', chest: false }, { item: 'Honey cake by the slice', chest: false }, { item: 'Wedding cakes', chest: false }],
  })
  await shop('Deepcut Picks', {
    company: picks.id, point: { x: 3404, y: 64, z: 5078 },
    wares: [{ item: 'Pickaxe sharpening', chest: false }, { item: 'Left-handed shovels', chest: false }],
  })
}
