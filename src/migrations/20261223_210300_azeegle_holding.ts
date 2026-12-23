import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Content, not schema: Azeegle, the first company in the register, becomes
 * Azeegle Holding, at the same address, and what it runs under names of
 * their own become companies it owns. Words somebody has changed since stay.
 */

/** The words of the day, kept here: src/business/azeegle.ts may say it otherwise later. */
const HOLDING = {
  name: 'Azeegle Holding',
  slug: 'azeegle',
  motto: 'We keep Azania.',
  about: 'The Holding makes nothing and sells nothing. It owns the companies that do.\n\nSomebody had to keep a light on that first night, so we did. The lamps, the maps, the presses and the post followed, and one company became several. Nobody has ever asked us to stop.',
  trade: 'holding',
  awning: 'sea',
  sign: 'lantern',
}

const SUBSIDIARIES = [
  {
    name: 'Azeegle Maps',
    slug: 'azeegle-maps',
    motto: 'You are here. We checked.',
    about: 'The whole world, drawn and kept up to date: every town, every road, every shop with its lights on.\n\nIf you can’t find something on it, it’s being looked into.',
    trade: 'services',
    awning: 'lamp',
    sign: 'key',
  },
  {
    name: 'Azeegle News',
    slug: 'azeegle-news',
    motto: 'The news from everywhere we look.',
    about: 'A home for the press of other nations. Their firms write what they like and sign for it.\n\nThey also confirm that none of it is unkind about Azeegle. It saves everyone time.',
    trade: 'press',
    awning: 'sky',
    sign: 'book',
  },
  {
    name: 'The Azanian Times',
    slug: 'the-azanian-times',
    motto: 'Wholly independent. Wholly owned.',
    about: 'Azania’s newspaper, written by Azania’s own people.\n\nThe owner has never told it what to print. The owner has mentioned that it reads every issue.',
    trade: 'press',
    awning: 'deep',
    sign: 'thread',
  },
  {
    name: 'Azeegle GovSec',
    slug: 'azeegle-govsec',
    motto: 'You’re welcome.',
    about: 'Government security, by appointment to the Government.\n\nWe would love to tell you more.',
    trade: 'services',
    awning: 'plum',
    sign: 'shield',
  },
]

const BEFORE = {
  motto: 'We keep Azania.',
  about:
    'The lamps, the maps, the presses, the post. If it works, it’s probably ours.\n\nSomebody had to keep a light on that first night, so we did. Nobody has ever asked us to stop.',
}

/** As nameKey (src/business/rules.ts) makes it of these names. */
const keyOf = (name: string): string => name.toLowerCase().replace(/[^a-z]/g, '')

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "companies"
    SET "name" = ${HOLDING.name}, "name_key" = ${keyOf(HOLDING.name)}, "trade" = ${HOLDING.trade}, "updated_at" = now(),
      "motto" = CASE WHEN "motto" = ${BEFORE.motto} THEN ${HOLDING.motto} ELSE "motto" END,
      "about" = CASE WHEN "about" = ${BEFORE.about} THEN ${HOLDING.about} ELSE "about" END
    WHERE "slug" = ${HOLDING.slug} AND "name_key" = 'azeegle'`)
  for (const { name, slug, motto, about, trade, awning, sign } of SUBSIDIARIES) {
    await db.execute(sql`
      INSERT INTO "companies" ("name", "name_key", "slug", "state", "motto", "about", "trade", "awning", "sign", "registered_at")
      VALUES (${name}, ${keyOf(name)}, ${slug}, 'registered', ${motto}, ${about}, ${trade}, ${awning}, ${sign}, now())
      ON CONFLICT DO NOTHING`)
    await db.execute(sql`
      INSERT INTO "company_ties" ("company_id", "kind", "holder_id", "share", "agreed")
      SELECT "ours"."id", 'owner', "holding"."id", 100, true
      FROM "companies" "ours", "companies" "holding"
      WHERE "ours"."slug" = ${slug} AND "ours"."keeper_id" IS NULL AND "holding"."slug" = ${HOLDING.slug}
        AND NOT EXISTS (SELECT 1 FROM "company_ties" WHERE "company_id" = "ours"."id" AND "kind" = 'owner')`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const { slug } of SUBSIDIARIES) {
    await db.execute(sql`DELETE FROM "company_ties" WHERE "company_id" IN (SELECT "id" FROM "companies" WHERE "slug" = ${slug} AND "keeper_id" IS NULL)`)
    await db.execute(sql`DELETE FROM "companies" WHERE "slug" = ${slug} AND "keeper_id" IS NULL`)
  }
  await db.execute(sql`
    UPDATE "companies"
    SET "name" = 'Azeegle', "name_key" = 'azeegle', "trade" = 'services', "updated_at" = now(),
      "motto" = CASE WHEN "motto" = ${HOLDING.motto} THEN ${BEFORE.motto} ELSE "motto" END,
      "about" = CASE WHEN "about" = ${HOLDING.about} THEN ${BEFORE.about} ELSE "about" END
    WHERE "slug" = ${HOLDING.slug} AND "keeper_id" IS NULL`)
}
