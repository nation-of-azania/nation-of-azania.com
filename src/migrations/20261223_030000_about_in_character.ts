import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

/**
 * Content, not schema: the About page is the Government's own, so it speaks of
 * Azania as a nation and starts with its true story (docs/CONTRACT.md,
 * Azania's story). That Azania is played on a server, and how to get there, is
 * said once, out of character, under the footer of every page of the Gazette.
 * Only words that still stand as written are replaced.
 */

const WORDS: [before: string, after: string][] = [
  // A paragraph is stored in several texts, so each of these lies within one of them.
  [
    'Azania is a roleplay nation on the Rulercraft Minecraft server. This site is her ',
    'Azania is a nation in the heart of southern Africa, founded by Condorians and Canadians who were driven from their homes and started again together. This site is its ',
  ],
  [
    'Visit Azania on the Rulercraft server (play.rulercraft.com) and speak with any ',
    'Builders and traders of good standing are always welcome. To settle here, speak with any ',
  ],
  ['ask the Emperor or the Co-Leader in game.', 'ask the Emperor or the Co-Leader.'],
]

/** The same Lexical state with the words replaced in every text; null when there was nothing to replace. */
function reworded(content: unknown, words: [string, string][]): unknown {
  let changed = false
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (!node || typeof node !== 'object') return node
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => {
        if (key !== 'text' || typeof value !== 'string') return [key, walk(value)]
        const text = words.reduce((all, [from, to]) => all.replaceAll(from, to), value)
        changed ||= text !== value
        return [key, text]
      }),
    )
  }
  const result = walk(content)
  return changed ? result : null
}

async function reword(payload: Payload, req: PayloadRequest, words: [string, string][]): Promise<void> {
  const { docs } = await payload.find({ collection: 'pages', depth: 0, pagination: false, req })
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
    payload.logger.info(`[about] page "${page.title}" corrected`)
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
  await reword(payload, req, WORDS.map(([before, after]) => [after, before]))
}
