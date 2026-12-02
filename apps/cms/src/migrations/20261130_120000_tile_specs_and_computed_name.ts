import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import { PRODUCT_COLOR_VALUES, PRODUCT_GLAZE_VALUES } from '@persianpart/contract'
import {
  assertValidNormalizedColors,
  normalizeExistingProductRow,
  type ExistingProductBackfillRow,
} from '../migration-support/20261130-tile-specs-backfill'

function toSqlEnumList(values: readonly string[]): string {
  return values.map((value) => `'${value.replace(/'/g, "''")}'`).join(', ')
}

type LegacyProductRow = Pick<ExistingProductBackfillRow, 'id' | 'name' | 'product_type' | 'color' | 'dimension_name'>

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Payload runs the migration in one transaction. Take the rewrite lock before reading
  // legacy values so concurrent product writes cannot slip between backup and conversion.
  await db.execute(sql`LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE`)
  const { rows: [state] } = await db.execute(
    sql`SELECT to_regclass('public.product_tile_specs_20261130_rollback') IS NOT NULL AS applied`,
  )
  if (state?.applied === true) return

  const { rows } = await db.execute<LegacyProductRow>(sql`
    SELECT p.id, p.name, p.product_type, p.color, d.name AS dimension_name
    FROM "products" p
    LEFT JOIN "dimensions" d ON d.id = p.dimension_id
    ORDER BY p.id
  `)
  assertValidNormalizedColors(rows)
  const backfill = rows.map((original) => ({ original, migrated: normalizeExistingProductRow(original) }))

  await db.execute(sql.raw(`
    CREATE TYPE "public"."enum_products_color" AS ENUM(${toSqlEnumList(PRODUCT_COLOR_VALUES)});
    CREATE TYPE "public"."enum_products_glaze" AS ENUM(${toSqlEnumList(PRODUCT_GLAZE_VALUES)});

    CREATE TABLE "public"."product_tile_specs_20261130_rollback" (
      "product_id" integer PRIMARY KEY REFERENCES "products" ("id") ON DELETE CASCADE,
      "original_name" varchar NOT NULL,
      "original_color" varchar,
      "migrated_name" varchar NOT NULL,
      "migrated_color" varchar
    );
  `))

  for (const { original, migrated } of backfill) {
    if (original.name === migrated.name && original.color === migrated.color) continue
    await db.execute(sql`
      INSERT INTO "public"."product_tile_specs_20261130_rollback"
        ("product_id", "original_name", "original_color", "migrated_name", "migrated_color")
      VALUES (${original.id}, ${original.name}, ${original.color}, ${migrated.name}, ${migrated.color})
    `)
  }

  await db.execute(sql`
    UPDATE "products" p
    SET "color" = saved."migrated_color"
    FROM "public"."product_tile_specs_20261130_rollback" saved
    WHERE p."id" = saved."product_id" AND p."color" IS DISTINCT FROM saved."migrated_color";

    ALTER TABLE "products"
      ALTER COLUMN "color" TYPE "public"."enum_products_color"
        USING "color"::text::"public"."enum_products_color",
      ADD COLUMN "glaze" "public"."enum_products_glaze",
      ADD COLUMN "thickness_mm" numeric,
      ADD COLUMN "full_name" varchar;
  `)

  for (const { migrated } of backfill) {
    await db.execute(sql`
      UPDATE "products"
      SET "name" = ${migrated.name}, "glaze" = ${migrated.glaze},
          "thickness_mm" = ${migrated.thicknessMm}, "full_name" = ${migrated.fullName}
      WHERE "id" = ${migrated.id}
    `)
  }

  await db.execute(sql`
    ALTER TABLE "products" ALTER COLUMN "full_name" SET NOT NULL;
    CREATE INDEX "products_full_name_idx" ON "products" USING btree ("full_name");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "products" ALTER COLUMN "color" TYPE varchar USING "color"::text::varchar;

    UPDATE "products" p
    SET "name" = CASE WHEN p."name" = saved."migrated_name"
                      THEN saved."original_name" ELSE p."name" END,
        "color" = CASE WHEN p."color" IS NOT DISTINCT FROM saved."migrated_color"
                       THEN saved."original_color" ELSE p."color" END
    FROM "public"."product_tile_specs_20261130_rollback" saved
    WHERE p."id" = saved."product_id"
      AND ((p."name" = saved."migrated_name" AND p."name" <> saved."original_name")
        OR (p."color" IS NOT DISTINCT FROM saved."migrated_color"
            AND p."color" IS DISTINCT FROM saved."original_color"));

    ALTER TABLE "products"
      DROP COLUMN "full_name",
      DROP COLUMN "thickness_mm",
      DROP COLUMN "glaze";

    DROP TABLE "public"."product_tile_specs_20261130_rollback";
    DROP TYPE "public"."enum_products_glaze";
    DROP TYPE "public"."enum_products_color";
  `)
}
