import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Content, not schema: Bedrock names (with their dot) that were kept as the
 * Minecraft name, before there was a field of their own, move to it, since
 * that field is for Java names now (src/fields/minecraftName.ts). Byline
 * profiles that took the dotted name from their owner lose it, as they do
 * when it's moved by hand (src/collections/Users.ts → followMinecraftName):
 * it only ever brought them the skin service's stock head, and their
 * initials stand in now. An account that already has another Bedrock name is
 * left alone.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "profiles" SET "minecraft_name" = NULL
    FROM "users"
    WHERE "profiles"."owner_id" = "users"."id"
      AND "users"."minecraft_name" LIKE '.%'
      AND "profiles"."minecraft_name" = "users"."minecraft_name"
      AND coalesce("users"."bedrock_name", '') IN ('', "users"."minecraft_name");`)
  await db.execute(sql`
    UPDATE "users" SET "bedrock_name" = "minecraft_name", "minecraft_name" = NULL
    WHERE "minecraft_name" LIKE '.%' AND coalesce("bedrock_name", '') IN ('', "minecraft_name");`)
}

/** Bedrock names of accounts without a Java one go back, as the field before this one took either. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "users" SET "minecraft_name" = "bedrock_name"
    WHERE coalesce("minecraft_name", '') = '' AND "bedrock_name" LIKE '.%';`)
}
