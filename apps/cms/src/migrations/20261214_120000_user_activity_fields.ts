import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

// Customer last login and last activity, reported by the API.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "last_login_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "last_seen_at" timestamp(3) with time zone;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "users"
      DROP COLUMN IF EXISTS "last_login_at",
      DROP COLUMN IF EXISTS "last_seen_at";
  `)
}
