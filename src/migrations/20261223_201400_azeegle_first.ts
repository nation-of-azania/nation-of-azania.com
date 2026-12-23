import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/** Content, not schema: Azeegle is the first company in the register of Azeegle Business. It became a holding in 20261223_*_azeegle_holding. */
const AZEEGLE = {
  name: 'Azeegle',
  motto: 'We keep Azania.',
  about:
    'The lamps, the maps, the presses, the post. If it works, it’s probably ours.\n\nSomebody had to keep a light on that first night, so we did. Nobody has ever asked us to stop.',
  trade: 'services',
  awning: 'sea',
  sign: 'lantern',
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  const { name, motto, about, trade, awning, sign } = AZEEGLE
  await db.execute(sql`
    INSERT INTO "companies" ("name", "name_key", "slug", "state", "motto", "about", "trade", "awning", "sign", "registered_at")
    VALUES (${name}, 'azeegle', 'azeegle', 'registered', ${motto}, ${about}, ${trade}, ${awning}, ${sign}, now())
    ON CONFLICT DO NOTHING`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DELETE FROM "companies" WHERE "slug" = 'azeegle'`)
}
