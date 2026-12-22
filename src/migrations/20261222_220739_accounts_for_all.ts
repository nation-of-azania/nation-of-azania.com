import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_walks_purpose" AS ENUM('join', 'link', 'reset');
  ALTER TYPE "public"."enum_users_role" ADD VALUE 'player' BEFORE 'editor';
  CREATE TABLE "articles_towns_abroad" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar
  );
  
  CREATE TABLE "_articles_v_version_towns_abroad" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "invites" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"note" varchar NOT NULL,
  	"most" numeric DEFAULT 1 NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"closed" boolean DEFAULT false,
  	"code" varchar,
  	"used" numeric DEFAULT 0,
  	"created_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "walks" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"token" varchar NOT NULL,
  	"purpose" "enum_walks_purpose" NOT NULL,
  	"key" varchar NOT NULL,
  	"player" varchar NOT NULL,
  	"invite_id" integer,
  	"user_id" integer,
  	"spots" jsonb NOT NULL,
  	"reached" numeric DEFAULT 0 NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "media" ADD COLUMN "added_by" varchar;
  ALTER TABLE "media" ADD COLUMN "uploaded_by_id" integer;
  ALTER TABLE "users" ADD COLUMN "map_barred" boolean DEFAULT false;
  ALTER TABLE "users" ADD COLUMN "photographer" boolean DEFAULT false;
  ALTER TABLE "users" ADD COLUMN "invite_id" integer;
  ALTER TABLE "users" ADD COLUMN "walked_at" timestamp(3) with time zone;
  ALTER TABLE "places" ADD COLUMN "hours" varchar;
  ALTER TABLE "places" ADD COLUMN "owner" varchar;
  ALTER TABLE "places" ADD COLUMN "owner_asked" varchar;
  ALTER TABLE "places" ADD COLUMN "added_by" varchar;
  ALTER TABLE "places" ADD COLUMN "town_key" varchar;
  ALTER TABLE "places" ADD COLUMN "made_under" varchar;
  ALTER TABLE "places" ADD COLUMN "deleted_by_id" integer;
  ALTER TABLE "places" ADD COLUMN "keep_in_trash" boolean DEFAULT false;
  ALTER TABLE "places" ADD COLUMN "deleted_at" timestamp(3) with time zone;
  ALTER TABLE "_places_v" ADD COLUMN "version_hours" varchar;
  ALTER TABLE "_places_v" ADD COLUMN "version_owner" varchar;
  ALTER TABLE "_places_v" ADD COLUMN "version_owner_asked" varchar;
  ALTER TABLE "_places_v" ADD COLUMN "version_added_by" varchar;
  ALTER TABLE "_places_v" ADD COLUMN "version_town_key" varchar;
  ALTER TABLE "_places_v" ADD COLUMN "version_made_under" varchar;
  ALTER TABLE "_places_v" ADD COLUMN "version_deleted_by_id" integer;
  ALTER TABLE "_places_v" ADD COLUMN "version_keep_in_trash" boolean DEFAULT false;
  ALTER TABLE "_places_v" ADD COLUMN "version_deleted_at" timestamp(3) with time zone;
  ALTER TABLE "roads" ADD COLUMN "added_by" varchar;
  ALTER TABLE "roads" ADD COLUMN "town_key" varchar;
  ALTER TABLE "roads" ADD COLUMN "made_under" varchar;
  ALTER TABLE "roads" ADD COLUMN "deleted_by_id" integer;
  ALTER TABLE "roads" ADD COLUMN "keep_in_trash" boolean DEFAULT false;
  ALTER TABLE "roads" ADD COLUMN "deleted_at" timestamp(3) with time zone;
  ALTER TABLE "_roads_v" ADD COLUMN "version_added_by" varchar;
  ALTER TABLE "_roads_v" ADD COLUMN "version_town_key" varchar;
  ALTER TABLE "_roads_v" ADD COLUMN "version_made_under" varchar;
  ALTER TABLE "_roads_v" ADD COLUMN "version_deleted_by_id" integer;
  ALTER TABLE "_roads_v" ADD COLUMN "version_keep_in_trash" boolean DEFAULT false;
  ALTER TABLE "_roads_v" ADD COLUMN "version_deleted_at" timestamp(3) with time zone;
  ALTER TABLE "events" ADD COLUMN "added_by" varchar;
  ALTER TABLE "events" ADD COLUMN "town_key" varchar;
  ALTER TABLE "events" ADD COLUMN "made_under" varchar;
  ALTER TABLE "events" ADD COLUMN "deleted_by_id" integer;
  ALTER TABLE "events" ADD COLUMN "keep_in_trash" boolean DEFAULT false;
  ALTER TABLE "events" ADD COLUMN "deleted_at" timestamp(3) with time zone;
  ALTER TABLE "_events_v" ADD COLUMN "version_added_by" varchar;
  ALTER TABLE "_events_v" ADD COLUMN "version_town_key" varchar;
  ALTER TABLE "_events_v" ADD COLUMN "version_made_under" varchar;
  ALTER TABLE "_events_v" ADD COLUMN "version_deleted_by_id" integer;
  ALTER TABLE "_events_v" ADD COLUMN "version_keep_in_trash" boolean DEFAULT false;
  ALTER TABLE "_events_v" ADD COLUMN "version_deleted_at" timestamp(3) with time zone;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "invites_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "walks_id" integer;
  ALTER TABLE "articles_towns_abroad" ADD CONSTRAINT "articles_towns_abroad_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_articles_v_version_towns_abroad" ADD CONSTRAINT "_articles_v_version_towns_abroad_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_articles_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "invites" ADD CONSTRAINT "invites_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "walks" ADD CONSTRAINT "walks_invite_id_invites_id_fk" FOREIGN KEY ("invite_id") REFERENCES "public"."invites"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "walks" ADD CONSTRAINT "walks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "articles_towns_abroad_order_idx" ON "articles_towns_abroad" USING btree ("_order");
  CREATE INDEX "articles_towns_abroad_parent_id_idx" ON "articles_towns_abroad" USING btree ("_parent_id");
  CREATE INDEX "articles_towns_abroad_name_idx" ON "articles_towns_abroad" USING btree ("name");
  CREATE INDEX "_articles_v_version_towns_abroad_order_idx" ON "_articles_v_version_towns_abroad" USING btree ("_order");
  CREATE INDEX "_articles_v_version_towns_abroad_parent_id_idx" ON "_articles_v_version_towns_abroad" USING btree ("_parent_id");
  CREATE INDEX "_articles_v_version_towns_abroad_name_idx" ON "_articles_v_version_towns_abroad" USING btree ("name");
  CREATE UNIQUE INDEX "invites_code_idx" ON "invites" USING btree ("code");
  CREATE INDEX "invites_created_by_idx" ON "invites" USING btree ("created_by_id");
  CREATE INDEX "invites_updated_at_idx" ON "invites" USING btree ("updated_at");
  CREATE INDEX "invites_created_at_idx" ON "invites" USING btree ("created_at");
  CREATE UNIQUE INDEX "walks_token_idx" ON "walks" USING btree ("token");
  CREATE INDEX "walks_key_idx" ON "walks" USING btree ("key");
  CREATE INDEX "walks_invite_idx" ON "walks" USING btree ("invite_id");
  CREATE INDEX "walks_user_idx" ON "walks" USING btree ("user_id");
  CREATE INDEX "walks_expires_at_idx" ON "walks" USING btree ("expires_at");
  CREATE INDEX "walks_updated_at_idx" ON "walks" USING btree ("updated_at");
  CREATE INDEX "walks_created_at_idx" ON "walks" USING btree ("created_at");
  ALTER TABLE "media" ADD CONSTRAINT "media_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users" ADD CONSTRAINT "users_invite_id_invites_id_fk" FOREIGN KEY ("invite_id") REFERENCES "public"."invites"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "places" ADD CONSTRAINT "places_deleted_by_id_users_id_fk" FOREIGN KEY ("deleted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_places_v" ADD CONSTRAINT "_places_v_version_deleted_by_id_users_id_fk" FOREIGN KEY ("version_deleted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "roads" ADD CONSTRAINT "roads_deleted_by_id_users_id_fk" FOREIGN KEY ("deleted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_roads_v" ADD CONSTRAINT "_roads_v_version_deleted_by_id_users_id_fk" FOREIGN KEY ("version_deleted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "events" ADD CONSTRAINT "events_deleted_by_id_users_id_fk" FOREIGN KEY ("deleted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_events_v" ADD CONSTRAINT "_events_v_version_deleted_by_id_users_id_fk" FOREIGN KEY ("version_deleted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_invites_fk" FOREIGN KEY ("invites_id") REFERENCES "public"."invites"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_walks_fk" FOREIGN KEY ("walks_id") REFERENCES "public"."walks"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "media_uploaded_by_idx" ON "media" USING btree ("uploaded_by_id");
  CREATE INDEX "users_invite_idx" ON "users" USING btree ("invite_id");
  CREATE INDEX "places_town_key_idx" ON "places" USING btree ("town_key");
  CREATE INDEX "places_deleted_by_idx" ON "places" USING btree ("deleted_by_id");
  CREATE INDEX "places_deleted_at_idx" ON "places" USING btree ("deleted_at");
  CREATE INDEX "_places_v_version_version_town_key_idx" ON "_places_v" USING btree ("version_town_key");
  CREATE INDEX "_places_v_version_version_deleted_by_idx" ON "_places_v" USING btree ("version_deleted_by_id");
  CREATE INDEX "_places_v_version_version_deleted_at_idx" ON "_places_v" USING btree ("version_deleted_at");
  CREATE INDEX "roads_town_key_idx" ON "roads" USING btree ("town_key");
  CREATE INDEX "roads_deleted_by_idx" ON "roads" USING btree ("deleted_by_id");
  CREATE INDEX "roads_deleted_at_idx" ON "roads" USING btree ("deleted_at");
  CREATE INDEX "_roads_v_version_version_town_key_idx" ON "_roads_v" USING btree ("version_town_key");
  CREATE INDEX "_roads_v_version_version_deleted_by_idx" ON "_roads_v" USING btree ("version_deleted_by_id");
  CREATE INDEX "_roads_v_version_version_deleted_at_idx" ON "_roads_v" USING btree ("version_deleted_at");
  CREATE INDEX "events_town_key_idx" ON "events" USING btree ("town_key");
  CREATE INDEX "events_deleted_by_idx" ON "events" USING btree ("deleted_by_id");
  CREATE INDEX "events_deleted_at_idx" ON "events" USING btree ("deleted_at");
  CREATE INDEX "_events_v_version_version_town_key_idx" ON "_events_v" USING btree ("version_town_key");
  CREATE INDEX "_events_v_version_version_deleted_by_idx" ON "_events_v" USING btree ("version_deleted_by_id");
  CREATE INDEX "_events_v_version_version_deleted_at_idx" ON "_events_v" USING btree ("version_deleted_at");
  CREATE INDEX "payload_locked_documents_rels_invites_id_idx" ON "payload_locked_documents_rels" USING btree ("invites_id");
  CREATE INDEX "payload_locked_documents_rels_walks_id_idx" ON "payload_locked_documents_rels" USING btree ("walks_id");`)

  // What's on the map already gets its town, the mayor it has now and, where the account has one, its player's name.
  for (const table of ['places', 'roads', 'events']) {
    await db.execute(sql`
      UPDATE ${sql.identifier(table)} AS entry
      SET "town_key" = CASE WHEN towns."towny_id" LIKE 'name:%' THEN NULL ELSE towns."towny_id" END, "made_under" = towns."ruler"
      FROM "towns" AS towns WHERE towns."id" = entry."town_id"`)
    await db.execute(sql`
      UPDATE ${sql.identifier(table)} AS entry
      SET "added_by" = COALESCE(NULLIF(users."minecraft_name", ''), NULLIF(users."bedrock_name", ''))
      FROM "users" AS users WHERE users."id" = entry."created_by_id"`)
  }
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "articles_towns_abroad" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_articles_v_version_towns_abroad" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "invites" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "walks" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "articles_towns_abroad" CASCADE;
  DROP TABLE "_articles_v_version_towns_abroad" CASCADE;
  DROP TABLE "invites" CASCADE;
  DROP TABLE "walks" CASCADE;
  ALTER TABLE "media" DROP CONSTRAINT IF EXISTS "media_uploaded_by_id_users_id_fk";
  
  ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_invite_id_invites_id_fk";
  
  ALTER TABLE "places" DROP CONSTRAINT IF EXISTS "places_deleted_by_id_users_id_fk";
  
  ALTER TABLE "_places_v" DROP CONSTRAINT IF EXISTS "_places_v_version_deleted_by_id_users_id_fk";
  
  ALTER TABLE "roads" DROP CONSTRAINT IF EXISTS "roads_deleted_by_id_users_id_fk";
  
  ALTER TABLE "_roads_v" DROP CONSTRAINT IF EXISTS "_roads_v_version_deleted_by_id_users_id_fk";
  
  ALTER TABLE "events" DROP CONSTRAINT IF EXISTS "events_deleted_by_id_users_id_fk";
  
  ALTER TABLE "_events_v" DROP CONSTRAINT IF EXISTS "_events_v_version_deleted_by_id_users_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_invites_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_walks_fk";
  
  ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE text;
  ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'resident'::text;
  DROP TYPE "public"."enum_users_role";
  CREATE TYPE "public"."enum_users_role" AS ENUM('resident', 'guest', 'editor', 'admin');
  ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'resident'::"public"."enum_users_role";
  ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE "public"."enum_users_role" USING "role"::"public"."enum_users_role";
  DROP INDEX "media_uploaded_by_idx";
  DROP INDEX "users_invite_idx";
  DROP INDEX "places_town_key_idx";
  DROP INDEX "places_deleted_by_idx";
  DROP INDEX "places_deleted_at_idx";
  DROP INDEX "_places_v_version_version_town_key_idx";
  DROP INDEX "_places_v_version_version_deleted_by_idx";
  DROP INDEX "_places_v_version_version_deleted_at_idx";
  DROP INDEX "roads_town_key_idx";
  DROP INDEX "roads_deleted_by_idx";
  DROP INDEX "roads_deleted_at_idx";
  DROP INDEX "_roads_v_version_version_town_key_idx";
  DROP INDEX "_roads_v_version_version_deleted_by_idx";
  DROP INDEX "_roads_v_version_version_deleted_at_idx";
  DROP INDEX "events_town_key_idx";
  DROP INDEX "events_deleted_by_idx";
  DROP INDEX "events_deleted_at_idx";
  DROP INDEX "_events_v_version_version_town_key_idx";
  DROP INDEX "_events_v_version_version_deleted_by_idx";
  DROP INDEX "_events_v_version_version_deleted_at_idx";
  DROP INDEX "payload_locked_documents_rels_invites_id_idx";
  DROP INDEX "payload_locked_documents_rels_walks_id_idx";
  ALTER TABLE "media" DROP COLUMN "added_by";
  ALTER TABLE "media" DROP COLUMN "uploaded_by_id";
  ALTER TABLE "users" DROP COLUMN "map_barred";
  ALTER TABLE "users" DROP COLUMN "photographer";
  ALTER TABLE "users" DROP COLUMN "invite_id";
  ALTER TABLE "users" DROP COLUMN "walked_at";
  ALTER TABLE "places" DROP COLUMN "hours";
  ALTER TABLE "places" DROP COLUMN "owner";
  ALTER TABLE "places" DROP COLUMN "owner_asked";
  ALTER TABLE "places" DROP COLUMN "added_by";
  ALTER TABLE "places" DROP COLUMN "town_key";
  ALTER TABLE "places" DROP COLUMN "made_under";
  ALTER TABLE "places" DROP COLUMN "deleted_by_id";
  ALTER TABLE "places" DROP COLUMN "keep_in_trash";
  ALTER TABLE "places" DROP COLUMN "deleted_at";
  ALTER TABLE "_places_v" DROP COLUMN "version_hours";
  ALTER TABLE "_places_v" DROP COLUMN "version_owner";
  ALTER TABLE "_places_v" DROP COLUMN "version_owner_asked";
  ALTER TABLE "_places_v" DROP COLUMN "version_added_by";
  ALTER TABLE "_places_v" DROP COLUMN "version_town_key";
  ALTER TABLE "_places_v" DROP COLUMN "version_made_under";
  ALTER TABLE "_places_v" DROP COLUMN "version_deleted_by_id";
  ALTER TABLE "_places_v" DROP COLUMN "version_keep_in_trash";
  ALTER TABLE "_places_v" DROP COLUMN "version_deleted_at";
  ALTER TABLE "roads" DROP COLUMN "added_by";
  ALTER TABLE "roads" DROP COLUMN "town_key";
  ALTER TABLE "roads" DROP COLUMN "made_under";
  ALTER TABLE "roads" DROP COLUMN "deleted_by_id";
  ALTER TABLE "roads" DROP COLUMN "keep_in_trash";
  ALTER TABLE "roads" DROP COLUMN "deleted_at";
  ALTER TABLE "_roads_v" DROP COLUMN "version_added_by";
  ALTER TABLE "_roads_v" DROP COLUMN "version_town_key";
  ALTER TABLE "_roads_v" DROP COLUMN "version_made_under";
  ALTER TABLE "_roads_v" DROP COLUMN "version_deleted_by_id";
  ALTER TABLE "_roads_v" DROP COLUMN "version_keep_in_trash";
  ALTER TABLE "_roads_v" DROP COLUMN "version_deleted_at";
  ALTER TABLE "events" DROP COLUMN "added_by";
  ALTER TABLE "events" DROP COLUMN "town_key";
  ALTER TABLE "events" DROP COLUMN "made_under";
  ALTER TABLE "events" DROP COLUMN "deleted_by_id";
  ALTER TABLE "events" DROP COLUMN "keep_in_trash";
  ALTER TABLE "events" DROP COLUMN "deleted_at";
  ALTER TABLE "_events_v" DROP COLUMN "version_added_by";
  ALTER TABLE "_events_v" DROP COLUMN "version_town_key";
  ALTER TABLE "_events_v" DROP COLUMN "version_made_under";
  ALTER TABLE "_events_v" DROP COLUMN "version_deleted_by_id";
  ALTER TABLE "_events_v" DROP COLUMN "version_keep_in_trash";
  ALTER TABLE "_events_v" DROP COLUMN "version_deleted_at";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "invites_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "walks_id";
  DROP TYPE "public"."enum_walks_purpose";`)
}
