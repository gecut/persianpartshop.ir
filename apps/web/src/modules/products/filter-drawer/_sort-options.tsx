import { Radio, RadioGroup } from "@heroui/react"
import { visibleCatalogSorts, type CatalogSortVisibility } from "@persianpart/contract"
import type { useProducts } from "@/modules/catalog/product-store"
import { CheckIcon } from "@/components/ui/icons"
import { cn } from "@/lib/utils"
import { SORT_ICONS } from "./_sort-icons"
import { selectedSortFor } from "./_sort-selection"

type ProductsHook = ReturnType<typeof useProducts>;

interface SortOptionsProps {
  filters: ProductsHook["filters"];
  dispatchFilter: ProductsHook["dispatchFilter"];
  visibility: CatalogSortVisibility;
}

export function SortOptions({ filters, dispatchFilter, visibility }: SortOptionsProps) {
  const options = visibleCatalogSorts(visibility);
  const selected = selectedSortFor(filters.sortBy, visibility);

  return (
    <div className="space-y-1.5">
      <span id="sort-options-label" className="text-xs font-bold text-foreground block">
        مرتب‌سازی بر اساس
      </span>

      <RadioGroup
        name="catalog-sort"
        aria-labelledby="sort-options-label"
        value={selected}
        onChange={(value) => {
          const option = options.find((item) => item.value === value);
          if (option) dispatchFilter({ type: "sortBy", sort: option.value });
        }}
        className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
      >
        {options.map(({ value, label, hint }) => {
          const Icon = SORT_ICONS[value];
          const isSelected = value === selected;

          return (
            <Radio key={value} value={value} className="mt-0! w-full">
              <Radio.Content
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-muted/5 px-3 py-2.5 transition-colors hover:bg-muted/10 data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-offset-1 data-[focus-visible=true]:outline-primary",
                  isSelected && "bg-primary/10 ring-1 ring-primary hover:bg-primary/10",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary",
                    isSelected && "bg-primary text-primary-foreground",
                  )}
                >
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1 text-start">
                  <span className="block text-xs font-bold text-foreground">{label}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted">{hint}</span>
                </span>
                <CheckIcon
                  aria-hidden="true"
                  size={16}
                  className={cn("shrink-0 text-primary", !isSelected && "invisible")}
                />
              </Radio.Content>
            </Radio>
          );
        })}
      </RadioGroup>
    </div>
  );
}
