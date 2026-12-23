import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "press_licences" ADD COLUMN "company_id" integer;
  ALTER TABLE "press_licences" ADD CONSTRAINT "press_licences_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "press_licences_company_idx" ON "press_licences" USING btree ("company_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "press_licences" DROP CONSTRAINT "press_licences_company_id_companies_id_fk";
  
  DROP INDEX "press_licences_company_idx";
  ALTER TABLE "press_licences" DROP COLUMN "company_id";`)
}
