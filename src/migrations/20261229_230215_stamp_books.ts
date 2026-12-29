import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Azeegle Pass's stamp books: the companies' own, and which are in whose pass (collections/Books.ts). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_company_books_state" AS ENUM('out', 'withdrawn', 'down');
  CREATE TYPE "public"."enum_company_books_awning" AS ENUM('sea', 'lamp', 'sky', 'deep', 'coral', 'blossom', 'leaf', 'clay', 'plum');
  CREATE TYPE "public"."enum_company_books_sign" AS ENUM('sun', 'bread', 'cup', 'wheat', 'fish', 'egg', 'pickaxe', 'gem', 'axe', 'log', 'brick', 'hammer', 'sword', 'shield', 'bottle', 'book', 'lantern', 'flower', 'thread', 'cart', 'chest', 'key');
  CREATE TABLE "held_books" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"holder_id" integer,
  	"key" varchar NOT NULL,
  	"name" varchar NOT NULL,
  	"on" varchar NOT NULL,
  	"sealed_on" varchar,
  	"number" numeric
  );
  
  CREATE TABLE "company_books" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"company_id" integer NOT NULL,
  	"state" "enum_company_books_state" DEFAULT 'out' NOT NULL,
  	"blurb" varchar,
  	"awning" "enum_company_books_awning" DEFAULT 'sea' NOT NULL,
  	"sign" "enum_company_books_sign" DEFAULT 'sun' NOT NULL,
  	"start_id" integer,
  	"places" jsonb NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "held_books_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "company_books_id" integer;
  ALTER TABLE "held_books" ADD CONSTRAINT "held_books_holder_id_users_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "company_books" ADD CONSTRAINT "company_books_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "company_books" ADD CONSTRAINT "company_books_start_id_places_id_fk" FOREIGN KEY ("start_id") REFERENCES "public"."places"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "held_books_holder_idx" ON "held_books" USING btree ("holder_id");
  CREATE INDEX "held_books_key_idx" ON "held_books" USING btree ("key");
  CREATE UNIQUE INDEX "holder_key_idx" ON "held_books" USING btree ("holder_id","key");
  CREATE INDEX "company_books_company_idx" ON "company_books" USING btree ("company_id");
  CREATE INDEX "company_books_start_idx" ON "company_books" USING btree ("start_id");
  CREATE INDEX "company_books_updated_at_idx" ON "company_books" USING btree ("updated_at");
  CREATE INDEX "company_books_created_at_idx" ON "company_books" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_held_books_fk" FOREIGN KEY ("held_books_id") REFERENCES "public"."held_books"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_company_books_fk" FOREIGN KEY ("company_books_id") REFERENCES "public"."company_books"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_held_books_id_idx" ON "payload_locked_documents_rels" USING btree ("held_books_id");
  CREATE INDEX "payload_locked_documents_rels_company_books_id_idx" ON "payload_locked_documents_rels" USING btree ("company_books_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "held_books" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "company_books" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "held_books" CASCADE;
  DROP TABLE "company_books" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_held_books_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_company_books_fk";
  
  DROP INDEX "payload_locked_documents_rels_held_books_id_idx";
  DROP INDEX "payload_locked_documents_rels_company_books_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "held_books_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "company_books_id";
  DROP TYPE "public"."enum_company_books_state";
  DROP TYPE "public"."enum_company_books_awning";
  DROP TYPE "public"."enum_company_books_sign";`)
}
