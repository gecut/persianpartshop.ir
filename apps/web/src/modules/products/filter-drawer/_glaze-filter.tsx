import { Dropdown, Button, Label } from "@heroui/react"
import { PRODUCT_GLAZE_OPTIONS } from "@persianpart/contract"
import type { useProducts } from "@/modules/catalog/product-store"
import { ChevronDownIcon, SparklesIcon } from "@/components/ui/icons"
import { cn } from "@/lib/utils"

type ProductsHook = ReturnType<typeof useProducts>;

interface GlazeFilterProps {
  filters: ProductsHook["filters"];
  dispatchFilter: ProductsHook["dispatchFilter"];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function GlazeFilter({
  filters,
  dispatchFilter,
  isOpen,
  onOpenChange,
}: GlazeFilterProps) {
  const selectedText =
    PRODUCT_GLAZE_OPTIONS.filter((option) =>
      filters.selectedGlazes.includes(option.value)
    )
      .map((option) => option.label)
      .join("، ") || "همه انواع لعاب";

  return (
    <div className="space-y-1 text-start">
      <div className="flex items-center gap-1.5">
        <SparklesIcon aria-hidden="true" size={16} className="text-primary" />
        <span className="text-xs font-bold text-foreground block">
          نوع لعاب
        </span>
      </div>

      <Dropdown isOpen={isOpen} onOpenChange={onOpenChange}>
        <Button
          type="button"
          variant="secondary"
          aria-label="نوع لعاب"
          className="w-full justify-between h-14 px-3.5 rounded-2xl bg-muted/5 text-foreground font-semibold text-xs flex items-center cursor-pointer hover:bg-muted/10 transition-colors"
        >
          <span className="truncate text-start">{selectedText}</span>
          <ChevronDownIcon
            aria-hidden="true"
            size={16}
            className={cn(
              "text-muted shrink-0 transition-transform duration-200",
              isOpen && "rotate-180"
            )}
          />
        </Button>

        <Dropdown.Popover
          dir="rtl"
          placement="bottom"
          shouldFlip={false}
          className="w-[var(--trigger-width)] text-start max-h-56 overflow-y-auto scrollbar-none rounded-2xl p-1.5 bg-surface z-60 border border-border/20"
        >
          <Dropdown.Menu
            dir="rtl"
            aria-label="نوع لعاب"
            className="text-start"
            selectionMode="multiple"
            selectedKeys={new Set(filters.selectedGlazes)}
            onSelectionChange={(keys) => {
              if (keys === "all") return;
              dispatchFilter({
                type: "selectedGlazes",
                glazes: Array.from(keys, String),
              });
            }}
          >
            {PRODUCT_GLAZE_OPTIONS.map(({ value, label }) => {
              const isSelected = filters.selectedGlazes.includes(value);

              return (
                <Dropdown.Item
                  key={value}
                  id={value}
                  dir="rtl"
                  textValue={label}
                  className={cn(
                    "rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer transition-colors flex items-center justify-between text-start w-full",
                    isSelected
                      ? "bg-primary/15 text-primary"
                      : "hover:bg-default/20"
                  )}
                >
                  <Label className="cursor-pointer text-start w-full">
                    {label}
                  </Label>
                  <Dropdown.ItemIndicator />
                </Dropdown.Item>
              );
            })}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
    </div>
  );
}
