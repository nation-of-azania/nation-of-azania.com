import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users" ADD COLUMN "claim" varchar;
  ALTER TABLE "users" ADD COLUMN "claim_code" varchar;
  CREATE UNIQUE INDEX "users_claim_code_idx" ON "users" USING btree ("claim_code");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "users_claim_code_idx";
  ALTER TABLE "users" DROP COLUMN "claim";
  ALTER TABLE "users" DROP COLUMN "claim_code";`)
}
