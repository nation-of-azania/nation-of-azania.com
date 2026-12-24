import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "places" ADD COLUMN "company_asked_id" integer;
  ALTER TABLE "places" ADD COLUMN "company_owns" boolean DEFAULT false;
  ALTER TABLE "_places_v" ADD COLUMN "version_company_asked_id" integer;
  ALTER TABLE "_places_v" ADD COLUMN "version_company_owns" boolean DEFAULT false;
  ALTER TABLE "places" ADD CONSTRAINT "places_company_asked_id_companies_id_fk" FOREIGN KEY ("company_asked_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_places_v" ADD CONSTRAINT "_places_v_version_company_asked_id_companies_id_fk" FOREIGN KEY ("version_company_asked_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "places_company_asked_idx" ON "places" USING btree ("company_asked_id");
  CREATE INDEX "_places_v_version_version_company_asked_idx" ON "_places_v" USING btree ("version_company_asked_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "places" DROP CONSTRAINT "places_company_asked_id_companies_id_fk";
  
  ALTER TABLE "_places_v" DROP CONSTRAINT "_places_v_version_company_asked_id_companies_id_fk";
  
  DROP INDEX "places_company_asked_idx";
  DROP INDEX "_places_v_version_version_company_asked_idx";
  ALTER TABLE "places" DROP COLUMN "company_asked_id";
  ALTER TABLE "places" DROP COLUMN "company_owns";
  ALTER TABLE "_places_v" DROP COLUMN "version_company_asked_id";
  ALTER TABLE "_places_v" DROP COLUMN "version_company_owns";`)
}
