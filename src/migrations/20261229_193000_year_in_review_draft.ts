import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { ITALIC, block, bullets, heading, paragraph, root, text } from '../seed/lexical'

/**
 * Content, not schema: puts the Azanian Times' look back on 2026 in the
 * publishing desk, once, as a draft. It's published there by whoever passes
 * it, or not at all. Its dates and figures are the site's own: the towns'
 * founding days and daily census, the Gazette, the battle tracker, and the
 * Times' two accounts of September. On a fresh database, or one without the
 * Times, nothing is done.
 */

const TITLE = 'The Year We Moved'
const EXCERPT = 'In January there was no Azania. By December it had a capital, an Emperor, a river on the way and an owner for almost everything else. The Times looks back on 2026.'

const log = (payload: Payload, message: string) => payload.logger.info(`[year in review] ${message}`)

const story = () =>
  root(
    paragraph('On the first of January 2026 there was no Azania. There were Condorians in South America and Canadians in North America, and neither had any plans to move.'),
    paragraph('This paper didn’t exist either, so we’ll leave the first eight months to the people who lived them. Our year begins in September, with the worst of it.'),
    heading('September: what we lost'),
    paragraph(
      'Estacion Pequena, Condoria’s economic powerhouse, fell on the 14th. Peru fell on the 20th, still asking to be left alone. On the 25th they came for GirlieTown. ',
      'Far to the north, Canada lost its home to the same two attackers, Imperial Avalonia and the American Syndicate.',
    ),
    paragraph(
      'We’ve told that story twice, in ',
      text('A dictator, a tyranny, a genocide', ITALIC),
      ' and in ',
      text('From the Ashes to Azania', ITALIC),
      ', and won’t tell it a third time. Only this needs repeating: the people who lost those towns went on to build much of what follows.',
    ),
    heading('October: a name on the map'),
    paragraph('They met in southern Africa. Oasis was founded on 9 October. Georgetown followed a day later, and so did a second GirlieTown. Bloemfontein came on the 18th.'),
    paragraph('For a while the map still called us by older names. By the 23rd it said Azania.'),
    block('map', { town: 'Oasis', x: 3264, z: 5112, zoom: 'town', aspect: 'wide', claims: true, pin: false, facts: false, interactive: false, caption: 'Oasis, the capital, founded on 9 October 2026.' }),
    paragraph('On the 29th the Government denounced Imperial Avalonia in the Gazette and recognised what had been done to Condoria as a genocide. The nation was six days old by the map’s count, and it wasn’t being quiet.'),
    heading('November: scaffolding'),
    paragraph('New Patown went up on 7 November and Potatoville on the 26th. Not every town founded that month is still with us. One lasted a day. That’s how a young nation finds out where people actually want to live.'),
    paragraph('Look at the map now and you can see what people do once nobody is besieging them. Georgetown has a clock tower, a bank and somewhere to eat. Bloemfontein has a post office, a church and a Royal Hotel. Oasis has its farms, and Greater China has an embassy.'),
    heading('December: the company'),
    paragraph('Then, on the 22nd, we all woke up to Azeegle.'),
    paragraph('Azeegle draws our maps. Azeegle powers the Government’s Gazette. Azeegle keeps the register of companies and owns most of it, including this newspaper. We’ve been asked to call this wonderful. It’s wonderful.'),
    paragraph('Niflheim, the youngest town in the nation, was founded on the 16th. And on the 29th, with two days to spare, the register got its first company that doesn’t belong to Azeegle: Zentrum Azania. We wish it luck.'),
    heading('The year in numbers'),
    bullets(
      ['10 towns, the oldest of them older than the nation'],
      ['8,340 chunks of land at the last count, up from 6,030 in October. That’s a little over two million blocks, and somebody has to light them all.'],
      ['51 places marked on the map, eight of them portals to somewhere else'],
      ['48 battle sessions fought across the server in the fortnight to 29 December, and not one of them over an Azanian town'],
      ['1 river, unfinished'],
    ),
    heading('About that river'),
    paragraph('Azania is built around the sun. It’s on the flag, it’s in the crest, and at midday it’s hard to argue with. But a nation can’t live on sunshine alone, so it’s digging a river, a great one.'),
    paragraph('It isn’t done. Neither is Azania. Under Emperor Ravellen, with IPaaat as Co-Leader, the nation ends its first year the way it has spent most of it: with a shovel in its hand.'),
    paragraph('In 2026 we were moved. In 2027 we’d like to stay put, and see the water come.'),
  )

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) {
    log(payload, 'fresh database; nothing to do')
    return
  }
  const paper = (await payload.find({ collection: 'contexts', where: { and: [{ design: { equals: 'times' } }, { parent: { exists: false } }] }, limit: 1, depth: 0, req })).docs[0]
  if (!paper) {
    log(payload, 'no Times here; nothing to do')
    return
  }
  const { totalDocs } = await payload.count({ collection: 'articles', where: { and: [{ title: { equals: TITLE } }, { context: { equals: paper.id } }] }, req })
  if (totalDocs) {
    log(payload, 'the draft is there already')
    return
  }
  const { slug } = await payload.create({
    collection: 'articles',
    data: { title: TITLE, excerpt: EXCERPT, type: 'feature', context: paper.id, content: story(), _status: 'draft' },
    draft: true,
    depth: 0,
    req,
  })
  log(payload, `left "${TITLE}" (${slug}) in ${paper.path} as a draft`)
}

/** Takes the draft away again, unless it has been published. */
export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  await payload.delete({ collection: 'articles', where: { and: [{ title: { equals: TITLE } }, { _status: { equals: 'draft' } }, { publishedAt: { exists: false } }] }, req })
}
