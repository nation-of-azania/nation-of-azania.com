import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest, Where } from 'payload'

import { ITALIC, paragraph, root, text } from '../seed/lexical'

/**
 * Content, not schema: sets up GirlieTown on production, once.
 *
 *  - GirlieTown, an office under Government, and GirlieTea, its column in the
 *    Times, both in the Cherry Blossom style
 *  - DefinitelyCasi's byline for both, and her access: Publish in GirlieTown,
 *    Write drafts in GirlieTea (a Times editor publishes the column)
 *  - two sample articles under IPaaat's own bylines, so the style can be seen
 *    on both papers before Casi writes her first
 *
 * The contexts and the byline are plain SQL, naming only the columns there are
 * at this point: the local API reads every column of today's schema, which on
 * a fresh database later migrations have yet to add. Accounts and articles go
 * through it all the same, which production, the one database that had any
 * here, has long done. Anything that already exists is reused, and Casi's
 * account is looked up by name: when it can't be found unambiguously, her
 * access is left for an admin to grant.
 */

const CASI = 'DefinitelyCasi'

const log = (payload: Payload, message: string) => payload.logger.info(`[girlietown] ${message}`)

/** Up to two matches: enough to tell one from none or several. */
async function lookup<TSlug extends 'users' | 'articles'>(
  payload: Payload,
  req: PayloadRequest,
  collection: TSlug,
  where: Where,
) {
  const { docs } = await payload.find({ collection, where, limit: 2, depth: 0, req })
  return docs
}

type Context = { id: number; name: string; path: string }

async function topLevel(db: MigrateUpArgs['db'], slug: string): Promise<Context | undefined> {
  const { rows } = await db.execute(sql`SELECT "id", "name", "path" FROM "contexts" WHERE "slug" = ${slug} AND "parent_id" IS NULL LIMIT 1`)
  return rows[0] as Context | undefined
}

async function ensureContext(
  db: MigrateUpArgs['db'],
  payload: Payload,
  parent: number,
  data: { name: string; slug: string; tagline: string },
): Promise<Context> {
  const { rows } = await db.execute(sql`SELECT "id", "name", "path" FROM "contexts" WHERE "slug" = ${data.slug} AND "parent_id" = ${parent} LIMIT 1`)
  const found = rows[0] as Context | undefined
  if (found) {
    log(payload, `context ${found.path} exists, kept as it is`)
    return found
  }
  // Path and label as the Contexts hook computes them (src/collections/Contexts.ts → placeInTree).
  const { rows: made } = await db.execute(sql`
    INSERT INTO "contexts" ("name", "slug", "parent_id", "tagline", "style", "listed", "path", "label")
    SELECT ${data.name}, ${data.slug}, "id", ${data.tagline}, 'blossom', true, "path" || '/' || ${data.slug}, "label" || ' › ' || ${data.name}
    FROM "contexts" WHERE "id" = ${parent}
    RETURNING "id", "name", "path"`)
  const created = made[0] as Context
  log(payload, `created context ${created.path} (Cherry Blossom)`)
  return created
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // A fresh database has no accounts while migrations run (the production
  // bootstrap makes them afterwards): only the contexts and Casi's byline are
  // set up there.
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  const accounts = Boolean((rows[0] as { any?: boolean } | undefined)?.any)

  const gov = await topLevel(db, 'gov')
  const times = await topLevel(db, 'times')
  if (!gov || !times) {
    log(payload, 'Government or the Times is missing; nothing set up')
    return
  }

  const girlieTown = await ensureContext(db, payload, gov.id, {
    name: 'GirlieTown',
    slug: 'girlietown',
    tagline: 'A town of Azania, under the cherry trees',
  })
  const girlieTea = await ensureContext(db, payload, times.id, {
    name: 'GirlieTea',
    slug: 'girlietea',
    tagline: 'A column from GirlieTown',
  })

  // Casi's account, by username, Minecraft name or display name.
  const candidates = accounts
    ? await lookup(payload, req, 'users', {
        or: [
          { username: { equals: CASI.toLowerCase() } },
          { minecraftName: { equals: CASI } },
          { name: { equals: CASI } },
        ],
      })
    : []
  const casi = candidates.length === 1 ? candidates[0] : undefined
  if (!casi) {
    log(payload, `${candidates.length === 0 ? 'no account' : 'more than one account'} found for ${CASI}; grant her access under Users`)
  } else if (casi.role === 'resident') {
    const grants = (casi.contextAccess ?? []).map((grant) => ({
      context: typeof grant.context === 'number' ? grant.context : grant.context.id,
      level: grant.level,
    }))
    const granted = new Set(grants.map((grant) => grant.context))
    const added = [
      { context: girlieTown.id, level: 'publish' as const },
      { context: girlieTea.id, level: 'write' as const },
    ].filter((grant) => !granted.has(grant.context))
    if (added.length > 0) {
      await payload.update({
        collection: 'users',
        id: casi.id,
        data: { contextAccess: [...grants, ...added] },
        depth: 0,
        req,
      })
    }
    log(payload, `${CASI} is "${casi.username}": ${added.length} grant(s) added`)
  } else {
    log(payload, `${CASI} is "${casi.username}", already ${casi.role}; no grants needed`)
  }

  const { rows: profiles } = await db.execute(sql`SELECT "label" FROM "profiles" WHERE "name" = ${CASI} AND "title" = 'GirlieTown' LIMIT 1`)
  if (profiles[0]) {
    log(payload, `profile ${(profiles[0] as { label: string }).label} exists, kept as it is`)
  } else {
    // Head and label as the Profiles hooks fill them in (src/collections/Profiles.ts): an owner's own name, if there's an owner.
    const minecraftName = casi ? casi.minecraftName || null : CASI
    const label = `${CASI} · GirlieTown (${girlieTown.name}, ${girlieTea.name})`
    const { rows: made } = await db.execute(sql`
      INSERT INTO "profiles" ("name", "title", "minecraft_name", "owner_id", "active", "label")
      VALUES (${CASI}, 'GirlieTown', ${minecraftName}, ${casi?.id ?? null}, true, ${label})
      RETURNING "id"`)
    const { id } = made[0] as { id: number }
    await db.execute(sql`
      INSERT INTO "profiles_rels" ("order", "parent_id", "path", "contexts_id")
      VALUES (1, ${id}, 'contexts', ${girlieTown.id}), (2, ${id}, 'contexts', ${girlieTea.id})`)
    log(payload, `created profile ${label}`)
  }

  // Samples under IPaaat's own bylines (Co-Leader, Editor-in-Chief), which the
  // article hooks pick for these contexts. A fresh database has no accounts
  // yet when migrations run; then there are no samples either. (Production
  // ran an earlier version that took any admin; 20261018_131500 fixes that.)
  const [author] = accounts ? await lookup(payload, req, 'users', { username: { equals: 'ipaaat' } }) : []
  if (!author) {
    log(payload, 'no IPaaat account yet; no sample articles')
    return
  }
  const samples = [
    {
      title: 'GirlieTown Takes Its Place in the Gazette',
      context: girlieTown.id,
      type: 'notice' as const,
      excerpt:
        'GirlieTown, the town of DefinitelyCasi, now keeps its own office in the Gazette. Its statements will appear here, in the town’s Cherry Blossom colours.',
      content: root(
        paragraph(
          'GirlieTown now keeps its own office in the Gazette. Statements and notices from the ',
          'town will be entered into the record here, alongside those of the Chancellery, in ',
          'the town’s own colours: the pinks of its cherry grove.',
        ),
        paragraph(
          'This notice is the office’s first entry, made to show how the town’s records will ',
          'look. GirlieTown’s own statements follow.',
        ),
      ),
    },
    {
      title: 'A First Cup of GirlieTea',
      context: girlieTea.id,
      type: 'opinion' as const,
      excerpt:
        'The Times has a new column. GirlieTea is written from GirlieTown by DefinitelyCasi; this first cup, poured by the editors, shows how it will look.',
      content: root(
        paragraph(
          'The Azanian Times has a new column. GirlieTea is written from GirlieTown by ',
          'DefinitelyCasi, and it takes its colours from the town’s cherry grove.',
        ),
        paragraph(
          'This first cup is poured by the editors, to show how the column will look on the ',
          'front page and in the archive. The first real one is Casi’s to write.',
        ),
        paragraph(text('GirlieTea’s views are its writer’s own.', ITALIC)),
      ),
    },
  ]
  for (const sample of samples) {
    const [existing] = await lookup(payload, req, 'articles', { title: { equals: sample.title } })
    if (existing) {
      log(payload, `article "${sample.title}" exists, kept as it is`)
      continue
    }
    const created = await payload.create({
      collection: 'articles',
      data: { ...sample, author: author.id, _status: 'published' },
      depth: 0,
      req,
    })
    log(payload, `published "${created.title}" at ${created.slug}`)
  }
}

/** Removes the samples and the two contexts, if nothing else was filed there since. */
export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  for (const title of ['GirlieTown Takes Its Place in the Gazette', 'A First Cup of GirlieTea']) {
    await payload.delete({ collection: 'articles', where: { title: { equals: title } }, req })
  }
  await payload.delete({
    collection: 'profiles',
    where: { and: [{ name: { equals: CASI } }, { title: { equals: 'GirlieTown' } }] },
    req,
  })
  for (const slug of ['girlietea', 'girlietown']) {
    const { errors } = await payload.delete({ collection: 'contexts', where: { slug: { equals: slug } }, req })
    if (errors.length > 0) log(payload, `kept context ${slug}: it holds something`)
  }
}
