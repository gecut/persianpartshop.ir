import type { Product, SupplyWarehouse } from "./product-types"
import { PRODUCT_GRADE_OPTIONS, ProductGlazeSchema, type CatalogRecord } from "@persianpart/contract"
import { catalogProductImages } from "@/lib/media-url"
import { toPersianDigits } from "@/lib/utils/currency"
import { match, P } from "ts-pattern"

export function formatGrade(rawGrade?: string | null): string {
  if (!rawGrade) return "";
  const gradeStr = String(rawGrade).trim();
  const option = PRODUCT_GRADE_OPTIONS.find(({ value }) => value === gradeStr);
  if (option) return option.label;
  const mapping: Record<string, string> = {
    grade: "درجه ۱",
    "1": "درجه ۱",
    "2": "درجه ۲",
    "3": "درجه ۳",
    "4": "درجه ۴",
    "درجه 1": "درجه ۱",
    "درجه 2": "درجه ۲",
    "درجه 3": "درجه ۳",
    "درجه 4": "درجه ۴",
    "اصلی (Genuine)": "درجه ۱",
    "درجه ۱ (اصلی)": "درجه ۱",
  };
  if (mapping[gradeStr]) return mapping[gradeStr];
  if (gradeStr.startsWith("grade_")) {
    const num = gradeStr.replace("grade_", "");
    return `درجه ${toPersianDigits(num)}`;
  }
  return gradeStr;
}

export { formatUnit } from "@/lib/utils/unit";

function getDescriptionText(value: unknown): string | undefined {
  return match(value)
    .with(P.string, (str) => str || undefined)
    .with(
      P.not(P.nullish).and(P.when((v): v is Record<string, unknown> => typeof v === "object")),
      (node) => {
        const parts = [
          typeof node.text === "string" ? node.text : "",
          getDescriptionText(node.root),
        ];
        if (Array.isArray(node.children)) {
          parts.push(...node.children.map(getDescriptionText));
        }
        return parts.filter(Boolean).join(" ") || undefined;
      }
    )
    .otherwise(() => undefined);
}

function mapSupplyWarehouses(rawWarehouses: CatalogRecord["supplyWarehouses"]): SupplyWarehouse[] {
  if (!Array.isArray(rawWarehouses)) return [];
  const seenIds = new Set<number>();
  const result: SupplyWarehouse[] = [];
  for (const warehouse of rawWarehouses) {
    if (!warehouse || typeof warehouse !== "object") continue;
    const id = Number(warehouse.id);
    const name = typeof warehouse.name === "string" ? warehouse.name.trim() : "";
    const code = typeof warehouse.code === "string" ? warehouse.code.trim() : "";
    if (!Number.isSafeInteger(id) || id <= 0 || !name || seenIds.has(id)) continue;
    seenIds.add(id);
    result.push({ id, code, name });
  }
  return result;
}

type CatalogProductInput = Omit<CatalogRecord, "createdAt"> & {
  brandName?: string;
  categoryName?: string;
  categoryId?: string | number | null;
  secondaryUnit?: string | null;
  inStock?: boolean;
};

export function mapCatalogProduct(item: CatalogProductInput): Product {
  const isOther = item.productType === "other";
  const dimObj = typeof item.dimension === "object" ? item.dimension : null;
  const width = isOther ? 0 : Number(dimObj?.width || item.width || 60);
  const height = isOther ? 0 : Number(dimObj?.height || item.height || 120);
  const dimStr = isOther
    ? item.weight
      ? `${item.weight} کیلوگرم`
      : ""
    : dimObj?.name || `${width}×${height}`;

  const brandName =
    typeof item.brand === "object" && item.brand !== null
      ? item.brand.name
      : item.brandName || "پرشین پارت";
  const categoryName =
    typeof item.category === "object" && item.category !== null
      ? item.category.name
      : item.categoryName || "عمومی";
  const basePrice = Number(item.finalCustomerPricePerSqm ?? 0);
  const { gallery, galleryMediaIds, galleryMediaDetails, images, thumbnailUrl, blurCSS } = catalogProductImages(item);

  const finalPrice = basePrice;
  const discountPercent: number | undefined = undefined;
  const originalPricePerSqm: number | undefined = undefined;
  const discountPlanTitle: string | undefined = undefined;

  const invSqm = Number(item.inventorySqm || 0);
  const isOutOfStock = item.availability === "out_of_stock" || invSqm <= 0;
  const isLowStock = item.availability === "limited" || invSqm < 50;
  const stockStatus = match([isOutOfStock, Boolean(item.hideExactStock), isLowStock] as const)
    .with([true, P._, P._], () => "out_of_stock" as const)
    .with([false, true, P._], () => "in_stock" as const)
    .with([false, false, true], () => "low_stock" as const)
    .with([false, false, false], () => "in_stock" as const)
    .exhaustive();

  const rawName = typeof item.name === "string" ? item.name.trim() : "";
  const fullName = typeof item.fullName === "string" && item.fullName.trim() ? item.fullName.trim() : null;
  const baseName = typeof item.baseName === "string" && item.baseName.trim() ? item.baseName.trim() : (rawName || null);
  const displayName = fullName || rawName || item.name;

  const parsedGlaze = typeof item.glaze === "string" ? ProductGlazeSchema.safeParse(item.glaze.trim()) : null;
  const glaze = parsedGlaze?.success ? parsedGlaze.data : null;

  const rawThickness = typeof item.thicknessMm === "number" ? item.thicknessMm : Number.NaN;
  const thicknessMm = Number.isFinite(rawThickness) && rawThickness > 0 && rawThickness <= 200 ? rawThickness : null;

  const supplyWarehouses = mapSupplyWarehouses(item.supplyWarehouses);

  return {
    id: String(item.id),
    slug: item.slug || `product-${item.id}`,
    name: displayName,
    baseName,
    fullName,
    sku: item.sku,
    productType: item.productType || (isOther ? "other" : "tile"),
    dimensions: { width, height },
    dimension: dimStr,
    brand: brandName,
    color: item.color || "استاندارد",
    glaze,
    grade: item.grade ? formatGrade(item.grade) : undefined,
    category: categoryName,
    categoryId:
      typeof item.category === "object" && item.category !== null
        ? item.category.id
        : item.categoryId ?? item.category,
    unit: item.unit || (isOther ? "bag" : "m2"),
    secondary_unit: item.secondary_unit || item.secondaryUnit || undefined,
    secondaryUnit: item.secondary_unit || item.secondaryUnit || undefined,
    weight: item.weight != null ? Number(item.weight) : undefined,
    itemsPerPack:
      item.itemsPerPack != null ? Number(item.itemsPerPack) : undefined,
    approxCoverage: item.approxCoverage || undefined,
    finalCustomerPricePerSqm: finalPrice,
    pricePerM2: finalPrice,
    originalPricePerSqm,
    discountPercent,
    discountPlanTitle,
    sqmPerCarton: isOther ? 1 : item.sqmPerCarton || 1.44,
    cartonsPerPallet: isOther ? null : item.cartonsPerPallet ?? null,
    hasSupplySource: Boolean(item.hasSupplySource) || supplyWarehouses.length > 0,
    supplyWarehouses,
    areaPerCarton: isOther ? 1 : item.sqmPerCarton || 1.44,
    piecesPerCarton: item.piecesPerCarton || 1,
    tilesPerCarton: item.piecesPerCarton || 1,
    cartonWeightKg: item.weight != null ? Number(item.weight) : 28,
    thicknessMm,
    hideExactStock: Boolean(item.hideExactStock),
    inventorySqm:
      item.availability === "out_of_stock" ? 0 : Number(item.inventorySqm || 0),
    stockCartons:
      item.availability === "out_of_stock" ? 0 : Number(item.stockCartons || 0),
    inStock:
      item.availability !== "out_of_stock" &&
      (item.hideExactStock
        ? Boolean(
            Number(item.stockCartons || 0) > 0 ||
              Number(item.inventorySqm || 0) > 0 ||
              item.inStock
          )
        : Number(item.inventorySqm || 0) > 0),
    stockStatus,
    description: getDescriptionText(item.richDescription),
    applications: ["خودرو سواری", "سفارش عمده"],
    tags: Array.isArray(item.tags)
      ? item.tags.flatMap((t) =>
          typeof t === "object" ? [t.name] : typeof t === "string" ? [t] : []
        )
      : [],
    images,
    thumbnailUrl,
    blurCSS,
    gallery,
    galleryMediaIds,
    galleryMediaDetails,
  };
}
