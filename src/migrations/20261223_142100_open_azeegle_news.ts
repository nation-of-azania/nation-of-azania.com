import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest, Where } from 'payload'

import { AZEEGLE_NEWS, WHO_MAY_WRITE, whoMayWriteContent } from '../press/words'

/**
 * Content, not schema: opens Azeegle News, with the page that says
 * who may write in Azania, and marks the Times' Guest Column as the one part
 * of the nation's own papers open to invited guests, so whoever has access
 * there keeps it (src/access/scope.ts). On a fresh database nothing is done:
 * the bootstrap opens it (src/seed/bootstrap.ts).
 */

const log = (payload: Payload, message: string) => payload.logger.info(`[azeegle news] ${message}`)

async function lookup<TSlug extends 'contexts' | 'pages'>(payload: Payload, req: PayloadRequest, collection: TSlug, where: Where) {
  const { docs } = await payload.find({ collection, where, limit: 1, depth: 0, req })
  return docs[0]
}

const NEWS: Where = { and: [{ design: { equals: 'hub' } }, { parent: { exists: false } }] }

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) {
    log(payload, 'fresh database; nothing to do')
    return
  }

  const { rowCount } = await db.execute(sql`
    UPDATE "contexts" SET "open_to_guests" = true
    WHERE "slug" = 'guest' AND "parent_id" IN (SELECT "id" FROM "contexts" WHERE "design" = 'times' AND "parent_id" IS NULL)`)
  log(payload, rowCount ? 'the Guest Column is open to invited guests' : 'there is no Guest Column')

  let news = await lookup(payload, req, 'contexts', NEWS)
  if (news) log(payload, `${news.path} is open already`)
  else {
    // After everything that has a place in the menus.
    const { docs } = await payload.find({ collection: 'contexts', where: { parent: { exists: false } }, pagination: false, depth: 0, req })
    const order = Math.max(0, ...docs.map((context) => context.order ?? 0)) + 1
    news = await payload.create({ collection: 'contexts', data: { ...AZEEGLE_NEWS, order, listed: true }, depth: 0, req })
    log(payload, `opened ${news.path}`)
  }
  if (await lookup(payload, req, 'pages', { and: [{ slug: { equals: WHO_MAY_WRITE.slug } }, { context: { equals: news.id } }] })) return
  await payload.create({ collection: 'pages', data: { ...WHO_MAY_WRITE, content: whoMayWriteContent(), context: news.id, _status: 'published' }, depth: 0, req })
  log(payload, `wrote "${WHO_MAY_WRITE.title}"`)
}

/** Closes Azeegle News again, unless a nation has a branch there; then it's kept, as is its page. */
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`UPDATE "contexts" SET "open_to_guests" = false`)
  const news = await lookup(payload, req, 'contexts', NEWS)
  if (!news) return
  if (await lookup(payload, req, 'contexts', { parent: { equals: news.id } })) {
    log(payload, 'kept Azeegle News: a nation has a branch there')
    return
  }
  await payload.delete({ collection: 'pages', where: { context: { equals: news.id } }, req })
  await payload.delete({ collection: 'contexts', where: { id: { equals: news.id } }, req })
  log(payload, 'closed Azeegle News')
}
