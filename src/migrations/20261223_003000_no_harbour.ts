import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

/**
 * Content, not schema: Azania lies inland and has no harbour (docs/CONTRACT.md,
 * Azania's story). One of the rebel paper's demo articles walked past one.
 * Only that sentence is replaced, and only if it still stands as written.
 */

const SLUG = 'one-window-never-looks'
const BEFORE = 'I walk past the harbour every evening, and every window looks up.'
const AFTER = 'I walk home the same way every evening, and every window looks up.'

type Reworded = { content: unknown; changed: boolean }

function reworded(content: unknown, from: string, to: string): Reworded {
  let changed = false
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (!node || typeof node !== 'object') return node
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => {
        if (key !== 'text' || typeof value !== 'string' || !value.includes(from)) return [key, walk(value)]
        changed = true
        return [key, value.replace(from, to)]
      }),
    )
  }
  return { content: walk(content), changed }
}

async function reword(payload: Payload, req: PayloadRequest, from: string, to: string): Promise<void> {
  const { docs } = await payload.find({
    collection: 'articles',
    where: { slug: { equals: SLUG } },
    depth: 0,
    pagination: false,
    req,
  })
  for (const article of docs) {
    const { content, changed } = reworded(article.content, from, to)
    if (!changed) continue
    await payload.update({
      collection: 'articles',
      id: article.id,
      data: {
        content: content as typeof article.content,
        ...(article._status === 'published' ? { _status: 'published' as const } : {}),
      },
      depth: 0,
      req,
    })
    payload.logger.info(`[no harbour] article "${article.title}" corrected`)
  }
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Nothing to correct on a fresh database, and reading it through the local
  // API would expect columns that later migrations add.
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) return
  await reword(payload, req, BEFORE, AFTER)
}

export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  await reword(payload, req, AFTER, BEFORE)
}
