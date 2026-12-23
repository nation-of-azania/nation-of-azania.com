import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

/**
 * Content, not schema: "Who may write in Azania" told applicants to add their
 * player to their account themselves. For now an admin does, on the invitation
 * (src/lib/invites.ts). Only the sentence as it was written is replaced.
 */

const BEFORE = 'Accounts are given by invitation: ask any of Azania’s editors or admins. Add the player you play as, since a licence is given to a player.'
const AFTER = 'Accounts are given by invitation: ask one of Azania’s admins, and say which player you play as, since a licence is given to a player.'

/** The same Lexical state with the words replaced in every text; null when there was nothing to replace. */
function reworded(content: unknown, from: string, to: string): unknown {
  let changed = false
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (!node || typeof node !== 'object') return node
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => {
        if (key !== 'text' || typeof value !== 'string') return [key, walk(value)]
        const text = value.replaceAll(from, to)
        changed ||= text !== value
        return [key, text]
      }),
    )
  }
  const result = walk(content)
  return changed ? result : null
}

async function reword(payload: Payload, req: PayloadRequest, from: string, to: string): Promise<void> {
  const { docs } = await payload.find({ collection: 'pages', where: { slug: { equals: 'who-may-write' } }, depth: 0, pagination: false, req })
  for (const page of docs) {
    const content = reworded(page.content, from, to)
    if (!content) continue
    await payload.update({
      collection: 'pages',
      id: page.id,
      data: { content: content as typeof page.content, ...(page._status === 'published' ? { _status: 'published' } : {}) },
      depth: 0,
      req,
    })
    payload.logger.info(`[accounts by name] page "${page.title}" corrected`)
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
