import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

/**
 * Content, not schema: Azania's head of state is Emperor Ravellen. Corrects
 * who leads the nation, and whom to ask in game, on the About page. The words
 * are replaced wherever a page has them and nothing else is touched, so a
 * page already corrected by hand stays as it is.
 */

const WORDS: [before: string, after: string][] = [
  ['Chancellor Luixtiter', 'Emperor Ravellen'],
  ['ask the Chancellor', 'ask the Emperor'],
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
    payload.logger.info(`[emperor] page "${page.title}" corrected`)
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
