import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { HOLDING, SUBSIDIARIES } from '../business/azeegle'

/**
 * Content, not schema: Azeegle, the first company in the register, becomes
 * Azeegle Holding, at the same address, and what it runs under names of
 * their own become companies it owns. Words somebody has changed since stay.
 */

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
