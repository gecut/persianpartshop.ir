import type { SupplyWarehouse } from "@/modules/catalog/product-types"
import { toPersianDigits } from "@/lib/utils/currency"

export function formatInquiryCtaLabel(
  supplyWarehouses: readonly Pick<SupplyWarehouse, "name">[] | undefined,
  count = 1,
): string {
  const countText = toPersianDigits(Math.max(1, count));
  const names = (supplyWarehouses ?? [])
    .map((warehouse) => warehouse.name.trim())
    .filter((name, index, list) => name.length > 0 && list.indexOf(name) === index);

  if (names.length === 1) {
    return `${countText} مورد قابل استعلام از ${names[0]}`;
  }
  if (names.length > 1) {
    return `${countText} مورد قابل استعلام (${names.join(" / ")})`;
  }
  return `${countText} مورد قابل استعلام`;
}
