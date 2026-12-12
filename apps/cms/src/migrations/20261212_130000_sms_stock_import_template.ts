import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

// Superadmins get an SMS when a stock or price file is applied.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TYPE "public"."enum_sms_queue_template" ADD VALUE IF NOT EXISTS 'admin-stock-import';`)
}

// PostgreSQL cannot drop an enum value, so the type is rebuilt without it.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DELETE FROM sms_queue WHERE template = 'admin-stock-import';
    ALTER TYPE "public"."enum_sms_queue_template" RENAME TO "enum_sms_queue_template_old";
    CREATE TYPE "public"."enum_sms_queue_template" AS ENUM('otp', 'order-registered', 'order-approved', 'order-cancelled', 'admin-new-order', 'admin-order-cancelled', 'supply-result', 'admin-new-supply-request', 'plan-assigned');
    ALTER TABLE sms_queue ALTER COLUMN template TYPE "public"."enum_sms_queue_template" USING template::text::"public"."enum_sms_queue_template";
    DROP TYPE "public"."enum_sms_queue_template_old";
  `)
}
