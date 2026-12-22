import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_users_clearance" ADD VALUE 'director';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users" ALTER COLUMN "clearance" SET DATA TYPE text;
  ALTER TABLE "users" ALTER COLUMN "clearance" SET DEFAULT 'none'::text;
  DROP TYPE "public"."enum_users_clearance";
  CREATE TYPE "public"."enum_users_clearance" AS ENUM('none', 'analyst');
  ALTER TABLE "users" ALTER COLUMN "clearance" SET DEFAULT 'none'::"public"."enum_users_clearance";
  ALTER TABLE "users" ALTER COLUMN "clearance" SET DATA TYPE "public"."enum_users_clearance" USING "clearance"::"public"."enum_users_clearance";`)
}
