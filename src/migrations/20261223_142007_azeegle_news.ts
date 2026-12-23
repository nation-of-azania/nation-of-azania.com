import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Azeegle News and the licences of the firms in it (src/press/licence.ts):
 * the design, licences, articles and links handed in, pictures held until
 * one is passed, and which contexts of the nation's own papers are open to
 * invited guests. Only adds; what goes in is the next migration's, as a new
 * enum value can't be used in the transaction that adds it. Going down
 * fails, and changes nothing, while a branch or an article is left.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_press_submissions_state" AS ENUM('submitted', 'returned', 'passed');
  CREATE TYPE "public"."enum_news_links_state" AS ENUM('submitted', 'returned', 'passed', 'removed');
  CREATE TYPE "public"."enum_press_licences_outlet" AS ENUM('azeegle', 'website');
  CREATE TYPE "public"."enum_press_licences_state" AS ENUM('applied', 'granted', 'refused', 'suspended', 'withdrawn');
  ALTER TYPE "public"."enum_articles_design" ADD VALUE 'hub';
  ALTER TYPE "public"."enum__articles_v_version_design" ADD VALUE 'hub';
  ALTER TYPE "public"."enum_contexts_design" ADD VALUE 'hub';
  CREATE TABLE "press_submissions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"article_id" integer,
  	"title" varchar,
  	"firm_id" integer,
  	"submitted_by_id" integer,
  	"message" varchar,
  	"state" "enum_press_submissions_state" DEFAULT 'submitted' NOT NULL,
  	"note" varchar,
  	"decided_at" timestamp(3) with time zone,
  	"decided_by_id" integer,
  	"open_key" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "news_links" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"line" varchar,
  	"url" varchar NOT NULL,
  	"firm_id" integer,
  	"submitted_by_id" integer,
  	"state" "enum_news_links_state" DEFAULT 'submitted' NOT NULL,
  	"note" varchar,
  	"published_at" timestamp(3) with time zone,
  	"decided_at" timestamp(3) with time zone,
  	"decided_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "press_licences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"motto" varchar,
  	"outlet" "enum_press_licences_outlet" DEFAULT 'azeegle' NOT NULL,
  	"website" varchar,
  	"covers" varchar NOT NULL,
  	"publisher" varchar,
  	"home" varchar NOT NULL,
  	"people" varchar NOT NULL,
  	"state" "enum_press_licences_state" DEFAULT 'applied' NOT NULL,
  	"reason" varchar,
  	"despite_sanctions" boolean DEFAULT false,
  	"holder_id" integer,
  	"staff_note" varchar,
  	"year" numeric,
  	"number" numeric,
  	"context_id" integer,
  	"granted_at" timestamp(3) with time zone,
  	"decided_at" timestamp(3) with time zone,
  	"decided_by_id" integer,
  	"open_key" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "press_licences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  ALTER TABLE "articles" ADD COLUMN "licence_id" integer;
  ALTER TABLE "_articles_v" ADD COLUMN "version_licence_id" integer;
  ALTER TABLE "contexts" ADD COLUMN "open_to_guests" boolean DEFAULT false;
  ALTER TABLE "media" ADD COLUMN "held" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "press_submissions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "news_links_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "press_licences_id" integer;
  ALTER TABLE "press_submissions" ADD CONSTRAINT "press_submissions_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "press_submissions" ADD CONSTRAINT "press_submissions_firm_id_press_licences_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."press_licences"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "press_submissions" ADD CONSTRAINT "press_submissions_submitted_by_id_users_id_fk" FOREIGN KEY ("submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "press_submissions" ADD CONSTRAINT "press_submissions_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "news_links" ADD CONSTRAINT "news_links_firm_id_press_licences_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."press_licences"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "news_links" ADD CONSTRAINT "news_links_submitted_by_id_users_id_fk" FOREIGN KEY ("submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "news_links" ADD CONSTRAINT "news_links_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "press_licences" ADD CONSTRAINT "press_licences_holder_id_users_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "press_licences" ADD CONSTRAINT "press_licences_context_id_contexts_id_fk" FOREIGN KEY ("context_id") REFERENCES "public"."contexts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "press_licences" ADD CONSTRAINT "press_licences_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "press_licences_rels" ADD CONSTRAINT "press_licences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."press_licences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "press_licences_rels" ADD CONSTRAINT "press_licences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "press_submissions_article_idx" ON "press_submissions" USING btree ("article_id");
  CREATE INDEX "press_submissions_firm_idx" ON "press_submissions" USING btree ("firm_id");
  CREATE INDEX "press_submissions_submitted_by_idx" ON "press_submissions" USING btree ("submitted_by_id");
  CREATE INDEX "press_submissions_decided_by_idx" ON "press_submissions" USING btree ("decided_by_id");
  CREATE UNIQUE INDEX "press_submissions_open_key_idx" ON "press_submissions" USING btree ("open_key");
  CREATE INDEX "press_submissions_updated_at_idx" ON "press_submissions" USING btree ("updated_at");
  CREATE INDEX "press_submissions_created_at_idx" ON "press_submissions" USING btree ("created_at");
  CREATE INDEX "news_links_url_idx" ON "news_links" USING btree ("url");
  CREATE INDEX "news_links_firm_idx" ON "news_links" USING btree ("firm_id");
  CREATE INDEX "news_links_submitted_by_idx" ON "news_links" USING btree ("submitted_by_id");
  CREATE INDEX "news_links_published_at_idx" ON "news_links" USING btree ("published_at");
  CREATE INDEX "news_links_decided_by_idx" ON "news_links" USING btree ("decided_by_id");
  CREATE INDEX "news_links_updated_at_idx" ON "news_links" USING btree ("updated_at");
  CREATE INDEX "news_links_created_at_idx" ON "news_links" USING btree ("created_at");
  CREATE INDEX "press_licences_holder_idx" ON "press_licences" USING btree ("holder_id");
  CREATE INDEX "press_licences_context_idx" ON "press_licences" USING btree ("context_id");
  CREATE INDEX "press_licences_decided_by_idx" ON "press_licences" USING btree ("decided_by_id");
  CREATE UNIQUE INDEX "press_licences_open_key_idx" ON "press_licences" USING btree ("open_key");
  CREATE INDEX "press_licences_updated_at_idx" ON "press_licences" USING btree ("updated_at");
  CREATE INDEX "press_licences_created_at_idx" ON "press_licences" USING btree ("created_at");
  CREATE UNIQUE INDEX "year_number_idx" ON "press_licences" USING btree ("year","number");
  CREATE INDEX "press_licences_rels_order_idx" ON "press_licences_rels" USING btree ("order");
  CREATE INDEX "press_licences_rels_parent_idx" ON "press_licences_rels" USING btree ("parent_id");
  CREATE INDEX "press_licences_rels_path_idx" ON "press_licences_rels" USING btree ("path");
  CREATE INDEX "press_licences_rels_users_id_idx" ON "press_licences_rels" USING btree ("users_id");
  ALTER TABLE "articles" ADD CONSTRAINT "articles_licence_id_press_licences_id_fk" FOREIGN KEY ("licence_id") REFERENCES "public"."press_licences"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_articles_v" ADD CONSTRAINT "_articles_v_version_licence_id_press_licences_id_fk" FOREIGN KEY ("version_licence_id") REFERENCES "public"."press_licences"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_press_submissions_fk" FOREIGN KEY ("press_submissions_id") REFERENCES "public"."press_submissions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_news_links_fk" FOREIGN KEY ("news_links_id") REFERENCES "public"."news_links"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_press_licences_fk" FOREIGN KEY ("press_licences_id") REFERENCES "public"."press_licences"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "articles_licence_idx" ON "articles" USING btree ("licence_id");
  CREATE INDEX "_articles_v_version_version_licence_idx" ON "_articles_v" USING btree ("version_licence_id");
  CREATE INDEX "payload_locked_documents_rels_press_submissions_id_idx" ON "payload_locked_documents_rels" USING btree ("press_submissions_id");
  CREATE INDEX "payload_locked_documents_rels_news_links_id_idx" ON "payload_locked_documents_rels" USING btree ("news_links_id");
  CREATE INDEX "payload_locked_documents_rels_press_licences_id_idx" ON "payload_locked_documents_rels" USING btree ("press_licences_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "press_submissions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "news_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "press_licences" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "press_licences_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "press_submissions" CASCADE;
  DROP TABLE "news_links" CASCADE;
  DROP TABLE "press_licences" CASCADE;
  DROP TABLE "press_licences_rels" CASCADE;
  ALTER TABLE "articles" DROP CONSTRAINT IF EXISTS "articles_licence_id_press_licences_id_fk";
  
  ALTER TABLE "_articles_v" DROP CONSTRAINT IF EXISTS "_articles_v_version_licence_id_press_licences_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_press_submissions_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_news_links_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_press_licences_fk";
  
  ALTER TABLE "articles" ALTER COLUMN "design" SET DATA TYPE text;
  DROP TYPE "public"."enum_articles_design";
  CREATE TYPE "public"."enum_articles_design" AS ENUM('gazette', 'times', 'international', 'underground');
  ALTER TABLE "articles" ALTER COLUMN "design" SET DATA TYPE "public"."enum_articles_design" USING "design"::"public"."enum_articles_design";
  ALTER TABLE "_articles_v" ALTER COLUMN "version_design" SET DATA TYPE text;
  DROP TYPE "public"."enum__articles_v_version_design";
  CREATE TYPE "public"."enum__articles_v_version_design" AS ENUM('gazette', 'times', 'international', 'underground');
  ALTER TABLE "_articles_v" ALTER COLUMN "version_design" SET DATA TYPE "public"."enum__articles_v_version_design" USING "version_design"::"public"."enum__articles_v_version_design";
  ALTER TABLE "contexts" ALTER COLUMN "design" SET DATA TYPE text;
  DROP TYPE "public"."enum_contexts_design";
  CREATE TYPE "public"."enum_contexts_design" AS ENUM('gazette', 'times', 'international', 'underground');
  ALTER TABLE "contexts" ALTER COLUMN "design" SET DATA TYPE "public"."enum_contexts_design" USING "design"::"public"."enum_contexts_design";
  DROP INDEX "articles_licence_idx";
  DROP INDEX "_articles_v_version_version_licence_idx";
  DROP INDEX "payload_locked_documents_rels_press_submissions_id_idx";
  DROP INDEX "payload_locked_documents_rels_news_links_id_idx";
  DROP INDEX "payload_locked_documents_rels_press_licences_id_idx";
  ALTER TABLE "articles" DROP COLUMN "licence_id";
  ALTER TABLE "_articles_v" DROP COLUMN "version_licence_id";
  ALTER TABLE "contexts" DROP COLUMN "open_to_guests";
  ALTER TABLE "media" DROP COLUMN "held";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "press_submissions_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "news_links_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "press_licences_id";
  DROP TYPE "public"."enum_press_submissions_state";
  DROP TYPE "public"."enum_news_links_state";
  DROP TYPE "public"."enum_press_licences_outlet";
  DROP TYPE "public"."enum_press_licences_state";`)
}
