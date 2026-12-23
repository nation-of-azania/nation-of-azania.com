import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

/**
 * Content, not schema: "Who may write in Azania" said the Government reads
 * everything before it appears. Licensed firms publish themselves now, and
 * answer for it (src/press/words.ts has the page as it reads today). Only
 * sentences still as they were written are replaced.
 */

const WORDS: readonly (readonly [before: string, after: string])[] = [
  [
    'Azania reads a great deal and signs very little without reading it first. This page says who may publish here, where, and what has to happen before they do.',
    'Azania reads a great deal, and most of it after it’s printed. This page says who may publish here, where, and what they answer for when they do.',
  ],
  [
    'What is read before it appears',
    'What a firm answers for',
  ],
  [
    'Everything. The firm hands in an article or a link, and the Government passes it for publication or sends it back with a note. A change to a published article is read the same way.',
    'Everything it publishes. Nobody reads it first: an article or a link is up the moment the firm publishes it, and so is a change to one. Each time, whoever publishes confirms one thing: that it says nothing negative about Azeegle directly.',
  ],
  [
    'A link is passed on the day it is looked at. The page behind it belongs to the firm and may change; if it does, the link may be taken down.',
    'The page behind a link belongs to the firm and may change. The firm answers for that, too.',
  ],
  [
    'A firm may disagree with Azania. Something is sent back if it:',
    'A firm may disagree with Azania. The Government takes something down, and says why, if it:',
  ],
  [
    'nothing new is published. What was already passed stays up, under a notice.',
    'nothing new is published. What was already up stays up, under a notice.',
  ],
]

/** The same Lexical state with the words replaced in every text; null when there was nothing to replace. */
function reworded(content: unknown, words: typeof WORDS): unknown {
  let changed = false
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (!node || typeof node !== 'object') return node
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => {
        if (key !== 'text' || typeof value !== 'string') return [key, walk(value)]
        const text = words.reduce((now, [from, to]) => now.replaceAll(from, to), value)
        changed ||= text !== value
        return [key, text]
      }),
    )
  }
  const result = walk(content)
  return changed ? result : null
}

async function reword(payload: Payload, req: PayloadRequest, words: typeof WORDS): Promise<void> {
  const { docs } = await payload.find({ collection: 'pages', where: { slug: { equals: 'who-may-write' } }, depth: 0, pagination: false, req })
  for (const page of docs) {
    const content = reworded(page.content, words)
    if (!content) continue
    await payload.update({
      collection: 'pages',
      id: page.id,
      data: { content: content as typeof page.content, ...(page._status === 'published' ? { _status: 'published' } : {}) },
      depth: 0,
      req,
    })
    payload.logger.info(`[press answers for itself] page "${page.title}" corrected`)
  }
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Nothing to correct on a fresh database, and reading it through the local
  // API would expect columns that later migrations add.
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) return
  await reword(payload, req, WORDS)
}

export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  await reword(payload, req, WORDS.map(([before, after]) => [after, before] as const))
}
