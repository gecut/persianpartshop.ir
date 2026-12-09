import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

// Some packaging needs three decimals, e.g. 7 skirting pieces of 13×120 make 1.092 m².
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE products DROP CONSTRAINT products_tile_factor_valid;
    ALTER TABLE products ADD CONSTRAINT products_tile_factor_valid CHECK (COALESCE(product_type, 'tile') <> 'tile' OR (sqm_per_carton IS NOT NULL AND sqm_per_carton >= 0.01 AND sqm_per_carton = round(sqm_per_carton, 3)));
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM products WHERE COALESCE(product_type, 'tile') = 'tile' AND sqm_per_carton <> round(sqm_per_carton, 2)) THEN
        RAISE EXCEPTION 'Rollback blocked: products have three-decimal carton factors; fix them before reverting.';
      END IF;
    END $$;
    ALTER TABLE products DROP CONSTRAINT products_tile_factor_valid;
    ALTER TABLE products ADD CONSTRAINT products_tile_factor_valid CHECK (COALESCE(product_type, 'tile') <> 'tile' OR (sqm_per_carton IS NOT NULL AND sqm_per_carton >= 0.01 AND sqm_per_carton = round(sqm_per_carton, 2)));
  `)
}
