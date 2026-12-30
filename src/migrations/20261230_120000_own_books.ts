import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * Azeegle Pass's own stamp books, which belong to no company, and drafts,
 * which a new book is until it's given out. The states are made anew rather
 * than added to: Postgres won't use a value added in the same transaction.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "company_books" ALTER COLUMN "company_id" DROP NOT NULL;
  ALTER TABLE "company_books" ALTER COLUMN "state" DROP DEFAULT;
  ALTER TABLE "company_books" ALTER COLUMN "state" SET DATA TYPE text;
  DROP TYPE "public"."enum_company_books_state";
  CREATE TYPE "public"."enum_company_books_state" AS ENUM('draft', 'out', 'withdrawn', 'down');
  ALTER TABLE "company_books" ALTER COLUMN "state" SET DATA TYPE "public"."enum_company_books_state" USING "state"::"public"."enum_company_books_state";
  ALTER TABLE "company_books" ALTER COLUMN "state" SET DEFAULT 'draft'::"public"."enum_company_books_state";`)
}

/** Back to companies' books alone: Azeegle Pass's own have no place there and go; a company's draft is a withdrawn book. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DELETE FROM "company_books" WHERE "company_id" IS NULL;
  UPDATE "company_books" SET "state" = 'withdrawn' WHERE "state" = 'draft';
  ALTER TABLE "company_books" ALTER COLUMN "company_id" SET NOT NULL;
  ALTER TABLE "company_books" ALTER COLUMN "state" DROP DEFAULT;
  ALTER TABLE "company_books" ALTER COLUMN "state" SET DATA TYPE text;
  DROP TYPE "public"."enum_company_books_state";
  CREATE TYPE "public"."enum_company_books_state" AS ENUM('out', 'withdrawn', 'down');
  ALTER TABLE "company_books" ALTER COLUMN "state" SET DATA TYPE "public"."enum_company_books_state" USING "state"::"public"."enum_company_books_state";
  ALTER TABLE "company_books" ALTER COLUMN "state" SET DEFAULT 'out'::"public"."enum_company_books_state";`)
}
