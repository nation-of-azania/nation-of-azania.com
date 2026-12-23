import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * The Gazette's entries get a number of their own, stored with them, and
 * decrees a day they were withdrawn on (src/collections/Articles.ts). What
 * the Gazette has already published is numbered here once, by date within
 * each year (UTC, as the number is given from now on): everything published
 * under a top-level context in the Gazette's design, whichever office it is
 * in. Drafts, and entries taken down, get theirs when they are published.
 * Every saved version of an entry is given its number too, so that editing
 * goes on from a version that knows it.
 */

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "articles" ADD COLUMN "gazette_year" numeric;
  ALTER TABLE "articles" ADD COLUMN "gazette_number" numeric;
  ALTER TABLE "articles" ADD COLUMN "withdrawn_on" timestamp(3) with time zone;
  ALTER TABLE "_articles_v" ADD COLUMN "version_gazette_year" numeric;
  ALTER TABLE "_articles_v" ADD COLUMN "version_gazette_number" numeric;
  ALTER TABLE "_articles_v" ADD COLUMN "version_withdrawn_on" timestamp(3) with time zone;
  CREATE UNIQUE INDEX "gazetteYear_gazetteNumber_idx" ON "articles" USING btree ("gazette_year","gazette_number");
  CREATE INDEX "version_gazetteYear_version_gazetteNumber_idx" ON "_articles_v" USING btree ("version_gazette_year","version_gazette_number");`)

  await db.execute(sql`
  WITH RECURSIVE "gazette" AS (
    SELECT "id" FROM "contexts" WHERE "parent_id" IS NULL AND COALESCE("design"::text, 'gazette') = 'gazette'
    UNION
    SELECT "contexts"."id" FROM "contexts" JOIN "gazette" ON "contexts"."parent_id" = "gazette"."id"
  ), "dated" AS (
    SELECT "id", COALESCE("published_at", "created_at") AS "at"
    FROM "articles"
    WHERE "_status" = 'published' AND "context_id" IN (SELECT "id" FROM "gazette")
  ), "numbered" AS (
    SELECT "id",
      EXTRACT(YEAR FROM "at" AT TIME ZONE 'UTC') AS "year",
      ROW_NUMBER() OVER (PARTITION BY EXTRACT(YEAR FROM "at" AT TIME ZONE 'UTC') ORDER BY "at", "id") AS "number"
    FROM "dated"
  )
  UPDATE "articles" SET "gazette_year" = "numbered"."year", "gazette_number" = "numbered"."number"
  FROM "numbered" WHERE "articles"."id" = "numbered"."id";

  UPDATE "_articles_v" SET "version_gazette_year" = "articles"."gazette_year", "version_gazette_number" = "articles"."gazette_number"
  FROM "articles" WHERE "_articles_v"."parent_id" = "articles"."id" AND "articles"."gazette_number" IS NOT NULL;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "gazetteYear_gazetteNumber_idx";
  DROP INDEX "version_gazetteYear_version_gazetteNumber_idx";
  ALTER TABLE "articles" DROP COLUMN "gazette_year";
  ALTER TABLE "articles" DROP COLUMN "gazette_number";
  ALTER TABLE "articles" DROP COLUMN "withdrawn_on";
  ALTER TABLE "_articles_v" DROP COLUMN "version_gazette_year";
  ALTER TABLE "_articles_v" DROP COLUMN "version_gazette_number";
  ALTER TABLE "_articles_v" DROP COLUMN "version_withdrawn_on";`)
}
