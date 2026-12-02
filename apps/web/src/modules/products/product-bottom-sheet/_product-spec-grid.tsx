import { RulerAngularIcon as SolarRulerAngularIcon } from "@solar-icons/react/linear";
import { toPersianDigits } from "@/lib/utils/currency";
import { formatUnit } from "@/lib/utils/unit";
import {
  SolarRulerIcon,
  SolarBoxIcon,
  SolarLayersIcon,
  SolarTagIcon,
  SolarShopIcon,
  SolarShieldCheckIcon,
  SolarPaletteIcon,
  SparklesIcon,
} from "@/components/ui/icons";
import type { Product } from "@/modules/catalog/product-types";
import {
  buildProductSpecEntries,
  type ProductSpecKey,
} from "./_product-spec-items";
import { ProductSpecRow } from "./_product-spec-row";
import { ProductStockValue } from "./_product-stock-value";

interface ProductSpecGridProps {
  product: Product;
}

function specIcon(key: ProductSpecKey) {
  switch (key) {
    case "unit":
    case "sqmPerCarton":
      return <SolarBoxIcon aria-hidden="true" size={14} />;
    case "weight":
    case "secondaryUnit":
    case "itemsPerPack":
    case "piecesPerCarton":
      return <SolarLayersIcon aria-hidden="true" size={14} />;
    case "approxCoverage":
    case "dimensions":
      return <SolarRulerIcon aria-hidden="true" size={14} />;
    case "thicknessMm":
      return <SolarRulerAngularIcon aria-hidden="true" size={14} />;
    case "glaze":
      return <SparklesIcon aria-hidden="true" size={14} />;
    case "color":
      return <SolarPaletteIcon aria-hidden="true" size={14} />;
    case "stock":
      return <SolarTagIcon aria-hidden="true" size={14} />;
    case "brand":
      return <SolarShopIcon aria-hidden="true" size={14} />;
    case "grade":
      return <SolarShieldCheckIcon aria-hidden="true" size={14} />;
  }
}

export function ProductSpecGrid({
  product: activeProduct,
}: ProductSpecGridProps) {
  const entries = buildProductSpecEntries(activeProduct);
  const stockUnitLabel =
    activeProduct.productType === "other"
      ? formatUnit(activeProduct.unit)
      : "متر";

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-2 text-xs">
        {entries.map((entry) => {
          if (entry.key === "stock") {
            return (
              <ProductSpecRow
                key={entry.key}
                icon={specIcon(entry.key)}
                label={entry.label}
              >
                <ProductStockValue
                  product={activeProduct}
                  unitLabel={stockUnitLabel}
                />
              </ProductSpecRow>
            );
          }

          if (
            entry.key === "dimensions" &&
            activeProduct.dimensions?.width &&
            activeProduct.dimensions?.height
          ) {
            return (
              <ProductSpecRow
                key={entry.key}
                icon={specIcon(entry.key)}
                label={entry.label}
                value={
                  <div className="flex gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity duration-200">
                    <span>{toPersianDigits(activeProduct.dimensions.height)}</span>
                    <span className="opacity-70">&times;</span>
                    <span>{toPersianDigits(activeProduct.dimensions.width)}</span>
                  </div>
                }
              />
            );
          }

          if (entry.key === "thicknessMm") {
            return (
              <ProductSpecRow
                key={entry.key}
                icon={specIcon(entry.key)}
                label={entry.label}
                value={<bdi>{entry.textValue}</bdi>}
              />
            );
          }

          return (
            <ProductSpecRow
              key={entry.key}
              icon={specIcon(entry.key)}
              label={entry.label}
              value={entry.textValue}
              valueTone={
                entry.key === "sqmPerCarton" ? "text-primary" : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
}
