import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Nothing to change: a snapshot of the schema as a whole. Two migrations
 * were made side by side, 20261203_162142_place_area_colour and
 * 20261203_162937_abroad_photos, each from a schema without the other's
 * change, so the later one's snapshot (the one `migrate:create` and
 * `migrate:check` compare against) lacked the places' area colour, which
 * the earlier one already adds. This migration's snapshot has both; its SQL
 * would have added the area colour a second time, so it runs none.
 */
export async function up(_: MigrateUpArgs): Promise<void> {}

export async function down(_: MigrateDownArgs): Promise<void> {}
