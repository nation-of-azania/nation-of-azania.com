import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { AZEEGLE } from '../business/azeegle'

/** Content, not schema: Azeegle is the first company in the register of Azeegle Business. */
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
