import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Companies are registered as soon as they're founded, and licensed firms
 * publish in Azeegle News themselves (src/lib/business.ts,
 * src/collections/PressSubmissions.ts, src/collections/NewsLinks.ts).
 *
 * What was waiting for an answer that no longer comes is settled first, while
 * the old values still exist. A company asked for is registered; one refused
 * is struck, with its reason. An article handed in or sent back is its
 * writer's draft again, theirs to publish; a link handed in or sent back
 * isn't shown, and can be put up anew. Nothing goes up by itself: what
 * publishing asks its writer to confirm, nobody has confirmed yet.
 */

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   UPDATE "companies" SET "state" = 'registered', "registered_at" = coalesce("registered_at", now()), "reason" = NULL WHERE "state" = 'asked';
  UPDATE "companies" SET "state" = 'struck' WHERE "state" = 'refused';
  DELETE FROM "press_submissions" WHERE "state" IN ('submitted', 'returned');
  UPDATE "news_links" SET "state" = 'removed', "note" = 'Handed in before links were shown at once. Put it up again yourself.', "decided_at" = now() WHERE "state" = 'submitted';
  UPDATE "news_links" SET "state" = 'removed' WHERE "state" = 'returned';
   ALTER TABLE "press_submissions" ALTER COLUMN "state" SET DATA TYPE text;
  ALTER TABLE "press_submissions" ALTER COLUMN "state" SET DEFAULT 'passed'::text;
  DROP TYPE "public"."enum_press_submissions_state";
  CREATE TYPE "public"."enum_press_submissions_state" AS ENUM('passed', 'returned', 'withdrawn');
  ALTER TABLE "press_submissions" ALTER COLUMN "state" SET DEFAULT 'passed'::"public"."enum_press_submissions_state";
  ALTER TABLE "press_submissions" ALTER COLUMN "state" SET DATA TYPE "public"."enum_press_submissions_state" USING "state"::"public"."enum_press_submissions_state";
  ALTER TABLE "news_links" ALTER COLUMN "state" SET DATA TYPE text;
  ALTER TABLE "news_links" ALTER COLUMN "state" SET DEFAULT 'passed'::text;
  DROP TYPE "public"."enum_news_links_state";
  CREATE TYPE "public"."enum_news_links_state" AS ENUM('passed', 'removed', 'withdrawn');
  ALTER TABLE "news_links" ALTER COLUMN "state" SET DEFAULT 'passed'::"public"."enum_news_links_state";
  ALTER TABLE "news_links" ALTER COLUMN "state" SET DATA TYPE "public"."enum_news_links_state" USING "state"::"public"."enum_news_links_state";
  ALTER TABLE "companies" ALTER COLUMN "state" SET DATA TYPE text;
  ALTER TABLE "companies" ALTER COLUMN "state" SET DEFAULT 'registered'::text;
  DROP TYPE "public"."enum_companies_state";
  CREATE TYPE "public"."enum_companies_state" AS ENUM('registered', 'closed', 'struck');
  ALTER TABLE "companies" ALTER COLUMN "state" SET DEFAULT 'registered'::"public"."enum_companies_state";
  ALTER TABLE "companies" ALTER COLUMN "state" SET DATA TYPE "public"."enum_companies_state" USING "state"::"public"."enum_companies_state";
  DROP INDEX "press_submissions_open_key_idx";
  ALTER TABLE "press_submissions" ADD COLUMN "vow" boolean DEFAULT false;
  ALTER TABLE "news_links" ADD COLUMN "vow" boolean DEFAULT false;
  ALTER TABLE "press_submissions" DROP COLUMN "message";
  ALTER TABLE "press_submissions" DROP COLUMN "open_key";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  UPDATE "press_submissions" SET "state" = 'returned' WHERE "state" = 'withdrawn';
  UPDATE "news_links" SET "state" = 'removed' WHERE "state" = 'withdrawn';
  ALTER TABLE "press_submissions" ALTER COLUMN "state" DROP DEFAULT;
  ALTER TABLE "press_submissions" ALTER COLUMN "state" SET DATA TYPE text;
  DROP TYPE "public"."enum_press_submissions_state";
  CREATE TYPE "public"."enum_press_submissions_state" AS ENUM('submitted', 'returned', 'passed');
  ALTER TABLE "press_submissions" ALTER COLUMN "state" SET DATA TYPE "public"."enum_press_submissions_state" USING "state"::"public"."enum_press_submissions_state";
  ALTER TABLE "press_submissions" ALTER COLUMN "state" SET DEFAULT 'submitted';
  ALTER TABLE "news_links" ALTER COLUMN "state" DROP DEFAULT;
  ALTER TABLE "news_links" ALTER COLUMN "state" SET DATA TYPE text;
  DROP TYPE "public"."enum_news_links_state";
  CREATE TYPE "public"."enum_news_links_state" AS ENUM('submitted', 'returned', 'passed', 'removed');
  ALTER TABLE "news_links" ALTER COLUMN "state" SET DATA TYPE "public"."enum_news_links_state" USING "state"::"public"."enum_news_links_state";
  ALTER TABLE "news_links" ALTER COLUMN "state" SET DEFAULT 'submitted';
  ALTER TABLE "companies" ALTER COLUMN "state" DROP DEFAULT;
  ALTER TABLE "companies" ALTER COLUMN "state" SET DATA TYPE text;
  DROP TYPE "public"."enum_companies_state";
  CREATE TYPE "public"."enum_companies_state" AS ENUM('asked', 'registered', 'refused', 'closed', 'struck');
  ALTER TABLE "companies" ALTER COLUMN "state" SET DATA TYPE "public"."enum_companies_state" USING "state"::"public"."enum_companies_state";
  ALTER TABLE "companies" ALTER COLUMN "state" SET DEFAULT 'asked';
  ALTER TABLE "press_submissions" ADD COLUMN "message" varchar;
  ALTER TABLE "press_submissions" ADD COLUMN "open_key" varchar;
  CREATE UNIQUE INDEX "press_submissions_open_key_idx" ON "press_submissions" USING btree ("open_key");
  ALTER TABLE "press_submissions" DROP COLUMN "vow";
  ALTER TABLE "news_links" DROP COLUMN "vow";`)
}
