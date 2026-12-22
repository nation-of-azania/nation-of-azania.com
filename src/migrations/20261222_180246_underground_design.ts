import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * The underground press: a fourth design for contexts, and the article types
 * that go with it (src/contexts/designs.ts). Values are only added, so no row
 * changes and nothing uses the design until a context is given it.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_articles_type" ADD VALUE 'leaflet';
  ALTER TYPE "public"."enum_articles_type" ADD VALUE 'leak';
  ALTER TYPE "public"."enum_articles_type" ADD VALUE 'manifesto';
  ALTER TYPE "public"."enum_articles_type" ADD VALUE 'story';
  ALTER TYPE "public"."enum_articles_type" ADD VALUE 'worry';
  ALTER TYPE "public"."enum_articles_type" ADD VALUE 'small-ad';
  ALTER TYPE "public"."enum_articles_design" ADD VALUE 'underground';
  ALTER TYPE "public"."enum__articles_v_version_type" ADD VALUE 'leaflet';
  ALTER TYPE "public"."enum__articles_v_version_type" ADD VALUE 'leak';
  ALTER TYPE "public"."enum__articles_v_version_type" ADD VALUE 'manifesto';
  ALTER TYPE "public"."enum__articles_v_version_type" ADD VALUE 'story';
  ALTER TYPE "public"."enum__articles_v_version_type" ADD VALUE 'worry';
  ALTER TYPE "public"."enum__articles_v_version_type" ADD VALUE 'small-ad';
  ALTER TYPE "public"."enum__articles_v_version_design" ADD VALUE 'underground';
  ALTER TYPE "public"."enum_contexts_design" ADD VALUE 'underground';`)
}

/** Refused by Postgres, with nothing lost, while any context or article still uses the design. */
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "articles" ALTER COLUMN "type" SET DATA TYPE text;
  DROP TYPE "public"."enum_articles_type";
  CREATE TYPE "public"."enum_articles_type" AS ENUM('dispatch', 'decree', 'statement', 'explanation', 'notice', 'news', 'feature', 'analysis', 'opinion', 'announcement', 'standard', 'resolution', 'report', 'case-study');
  ALTER TABLE "articles" ALTER COLUMN "type" SET DATA TYPE "public"."enum_articles_type" USING "type"::"public"."enum_articles_type";
  ALTER TABLE "articles" ALTER COLUMN "design" SET DATA TYPE text;
  DROP TYPE "public"."enum_articles_design";
  CREATE TYPE "public"."enum_articles_design" AS ENUM('gazette', 'times', 'international');
  ALTER TABLE "articles" ALTER COLUMN "design" SET DATA TYPE "public"."enum_articles_design" USING "design"::"public"."enum_articles_design";
  ALTER TABLE "_articles_v" ALTER COLUMN "version_type" SET DATA TYPE text;
  DROP TYPE "public"."enum__articles_v_version_type";
  CREATE TYPE "public"."enum__articles_v_version_type" AS ENUM('dispatch', 'decree', 'statement', 'explanation', 'notice', 'news', 'feature', 'analysis', 'opinion', 'announcement', 'standard', 'resolution', 'report', 'case-study');
  ALTER TABLE "_articles_v" ALTER COLUMN "version_type" SET DATA TYPE "public"."enum__articles_v_version_type" USING "version_type"::"public"."enum__articles_v_version_type";
  ALTER TABLE "_articles_v" ALTER COLUMN "version_design" SET DATA TYPE text;
  DROP TYPE "public"."enum__articles_v_version_design";
  CREATE TYPE "public"."enum__articles_v_version_design" AS ENUM('gazette', 'times', 'international');
  ALTER TABLE "_articles_v" ALTER COLUMN "version_design" SET DATA TYPE "public"."enum__articles_v_version_design" USING "version_design"::"public"."enum__articles_v_version_design";
  ALTER TABLE "contexts" ALTER COLUMN "design" SET DATA TYPE text;
  DROP TYPE "public"."enum_contexts_design";
  CREATE TYPE "public"."enum_contexts_design" AS ENUM('gazette', 'times', 'international');
  ALTER TABLE "contexts" ALTER COLUMN "design" SET DATA TYPE "public"."enum_contexts_design" USING "design"::"public"."enum_contexts_design";`)
}
