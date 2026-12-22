import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest, Where } from 'payload'

import { BOLD, block, bullets, heading, paragraph, root, text } from '../seed/lexical'

/**
 * Content, not schema: opens the first underground paper, once, with two
 * pieces on its board that show how one is used.
 *
 *  - The Off Switch, a paper of its own in the Underground design, left out
 *    of the other papers' menus
 *  - a leaflet, taken down to be read, on how to hang something up, signed
 *    with a shared pen name
 *  - a worry, short enough to be read where it hangs, and unsigned
 *
 * If somebody has opened an underground paper by then, the two go on that
 * one's board instead. The pieces name no account as their writer. On a
 * fresh database nothing is done: the local API would expect columns that
 * later migrations add.
 */

const PEN_NAME = 'The Caretaker'
const LEAFLET = 'How to hang something on this board'
const WORRY = 'One window never looks'

const log = (payload: Payload, message: string) => payload.logger.info(`[off switch] ${message}`)

async function lookup<TSlug extends 'contexts' | 'profiles' | 'articles'>(
  payload: Payload,
  req: PayloadRequest,
  collection: TSlug,
  where: Where,
) {
  const { docs } = await payload.find({ collection, where, limit: 1, depth: 0, req })
  return docs[0]
}

const leaflet = (paper: string) =>
  root(
    paragraph(
      'Everything here was pinned up by somebody who was only passing through. You can be somebody. It takes an ',
      'account, access to this paper from whoever runs it, and five minutes.',
    ),
    heading('Pick your paper'),
    paragraph('Three kinds are short, and get read right where they hang:'),
    bullets(
      [text('Story: ', BOLD), 'something that happened, or might have.'],
      [text('Worry: ', BOLD), 'one thing that keeps you up.'],
      [text('Small ad: ', BOLD), 'wanted, offered or swapped.'],
    ),
    paragraph('Keep those to a hundred words, or the end gets pushed round the back.'),
    paragraph('The other three are taken down and read in the hand, like this one:'),
    bullets(
      [text('Leaflet: ', BOLD), 'news, advice, instructions.'],
      [text('Leak: ', BOLD), 'something Azeegle would rather have kept.'],
      [text('Manifesto: ', BOLD), 'demands, preferably numbered.'],
    ),
    paragraph('Give these an excerpt. It’s all anybody sees before they unfold it.'),
    block('callout', {
      style: 'note',
      title: 'Where the pins are',
      body: [
        '1. In the publishing desk, open Articles and create a new one.',
        `2. Choose ${paper} as its context, then the type.`,
        '3. Write it, add a picture if you have one, and publish. If you can only save drafts, tell whoever runs the paper.',
      ].join('\n'),
    }),
    paragraph('Pictures come out in our one ink, whatever colours they went in with. We only have the one.'),
    heading('Sign it, or don’t'),
    paragraph(
      'Leave the byline empty and your name is blacked out. If you’d like to be known for something, make a pen name ',
      'under Profiles. I did.',
    ),
    paragraph(
      'Readers never learn who wrote what. The people who run this paper and the site still can, so write nothing ',
      'you’d have to run from.',
    ),
    block('quote', { quote: 'Write it as if the lamp can read. It can.', attribution: PEN_NAME }),
    block('callout', {
      style: 'warning',
      title: 'The one rule',
      body: 'Make fun of the company, never of a player. No names, no accusations.',
    }),
    paragraph('That’s all. Pin it, step back, and don’t straighten it. It’s supposed to hang like that.'),
  )

const worry = root(
  paragraph('I walk past the harbour every evening, and every window looks up. You get used to it. You nod.'),
  paragraph('Except one. It has never looked at me. I’ve waved. I’ve stood there holding a fish. Nothing.'),
  paragraph(
    'I’m not worried that it’s broken. I’m worried that somebody is in there, and that they know exactly what ',
    'they’re doing.',
  ),
  paragraph('If it’s you: good evening. I didn’t see anything.'),
)

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) {
    log(payload, 'fresh database; nothing to do')
    return
  }

  let paper = await lookup(payload, req, 'contexts', {
    and: [{ design: { equals: 'underground' } }, { parent: { exists: false } }],
  })
  if (paper) log(payload, `${paper.path} is open already; the pieces go on its board`)
  else {
    paper = await payload.create({
      collection: 'contexts',
      data: {
        name: 'The Off Switch',
        slug: 'the-off-switch',
        design: 'underground',
        tagline: 'We are still looking for it.',
        listed: false,
      },
      depth: 0,
      req,
    })
    log(payload, `opened ${paper.path}`)
  }

  let caretaker = await lookup(payload, req, 'profiles', {
    and: [{ name: { equals: PEN_NAME } }, { contexts: { in: [paper.id] } }],
  })
  if (!caretaker) {
    caretaker = await payload.create({
      collection: 'profiles',
      data: { name: PEN_NAME, title: 'Has the spare key', contexts: [paper.id], active: true },
      depth: 0,
      req,
    })
    log(payload, `made the shared byline ${caretaker.label}`)
  }

  // The worry first, so that the leaflet is the newer as well as the pinned one.
  const now = Date.now()
  const pieces = [
    { title: WORRY, type: 'worry', content: worry, publishedAt: new Date(now - 60_000).toISOString() },
    {
      title: LEAFLET,
      type: 'leaflet',
      excerpt: 'You have something to say, and here is a wall. This is how it gets from you to the cork.',
      content: leaflet(paper.name),
      byline: caretaker.id,
      pinned: true,
      publishedAt: new Date(now).toISOString(),
    },
  ] as const
  for (const piece of pieces) {
    if (await lookup(payload, req, 'articles', { and: [{ title: { equals: piece.title } }, { context: { equals: paper.id } }] })) {
      log(payload, `"${piece.title}" hangs there already`)
      continue
    }
    const { slug } = await payload.create({
      collection: 'articles',
      data: { ...piece, context: paper.id, _status: 'published' },
      depth: 0,
      req,
    })
    log(payload, `hung up "${piece.title}" (${slug})`)
  }
}

/** Takes the two pieces and the pen name down, and the paper too if nothing else hangs there. */
export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  const paper = await lookup(payload, req, 'contexts', { and: [{ design: { equals: 'underground' } }, { parent: { exists: false } }] })
  if (!paper) return
  await payload.delete({ collection: 'articles', where: { and: [{ title: { in: [LEAFLET, WORRY] } }, { context: { equals: paper.id } }] }, req })
  await payload.delete({ collection: 'profiles', where: { and: [{ name: { equals: PEN_NAME } }, { contexts: { in: [paper.id] } }] }, req })
  if (paper.slug !== 'the-off-switch') return
  const { errors } = await payload.delete({ collection: 'contexts', where: { id: { equals: paper.id } }, req })
  if (errors.length > 0) log(payload, 'kept the paper: something else hangs there')
}
