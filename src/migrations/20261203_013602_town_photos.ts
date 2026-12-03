import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "towns_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );
  
  CREATE TABLE "azania_maps_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );
  
  ALTER TABLE "towns_rels" ADD CONSTRAINT "towns_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."towns"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "towns_rels" ADD CONSTRAINT "towns_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "azania_maps_rels" ADD CONSTRAINT "azania_maps_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."azania_maps"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "azania_maps_rels" ADD CONSTRAINT "azania_maps_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "towns_rels_order_idx" ON "towns_rels" USING btree ("order");
  CREATE INDEX "towns_rels_parent_idx" ON "towns_rels" USING btree ("parent_id");
  CREATE INDEX "towns_rels_path_idx" ON "towns_rels" USING btree ("path");
  CREATE INDEX "towns_rels_media_id_idx" ON "towns_rels" USING btree ("media_id");
  CREATE INDEX "azania_maps_rels_order_idx" ON "azania_maps_rels" USING btree ("order");
  CREATE INDEX "azania_maps_rels_parent_idx" ON "azania_maps_rels" USING btree ("parent_id");
  CREATE INDEX "azania_maps_rels_path_idx" ON "azania_maps_rels" USING btree ("path");
  CREATE INDEX "azania_maps_rels_media_id_idx" ON "azania_maps_rels" USING btree ("media_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "towns_rels" CASCADE;
  DROP TABLE "azania_maps_rels" CASCADE;`)
}
