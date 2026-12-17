import { Button } from "@heroui/react"
import { PRODUCT_GLAZE_GROUPS, PRODUCT_GLAZE_OPTIONS } from "@persianpart/contract"
import type { useProducts } from "@/modules/catalog/product-store"
import { CheckIcon, SparklesIcon } from "@/components/ui/icons"
import { cn } from "@/lib/utils"

type ProductsHook = ReturnType<typeof useProducts>;

interface GlazeChipsProps {
  filters: ProductsHook["filters"];
  dispatchFilter: ProductsHook["dispatchFilter"];
}

const glazeLabels = new Map<string, string>(PRODUCT_GLAZE_OPTIONS.map(({ value, label }) => [value, label]));

export function GlazeChips({ filters, dispatchFilter }: GlazeChipsProps) {
  const selected = filters.selectedGlazes;
  const setGlazes = (glazes: string[]) => dispatchFilter({ type: "selectedGlazes", glazes });

  return (
    <div className="space-y-2 text-start">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <SparklesIcon aria-hidden="true" size={16} className="text-primary" />
          <span className="text-xs font-bold text-foreground">نوع لعاب</span>
        </div>
        {selected.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            onPress={() => setGlazes([])}
            className="h-7 min-w-0 rounded-lg px-2 text-xs font-semibold text-muted"
          >
            پاک کردن
          </Button>
        )}
      </div>

      <div className="space-y-2.5 rounded-2xl bg-muted/5 p-3">
        {PRODUCT_GLAZE_GROUPS.map((group) => (
          <div key={group.label} role="group" aria-label={`لعاب ${group.label}`} className="space-y-1.5">
            <span className="block text-xs font-semibold text-muted">{group.label}</span>
            <div className="flex flex-wrap gap-1.5">
              {group.values.map((value) => {
                const isSelected = selected.includes(value);

                return (
                  <Button
                    key={value}
                    type="button"
                    variant={isSelected ? "primary" : "secondary"}
                    aria-pressed={isSelected}
                    onPress={() =>
                      setGlazes(isSelected ? selected.filter((item) => item !== value) : [...selected, value])
                    }
                    className={cn(
                      "h-9 min-w-0 gap-1 rounded-xl px-3 text-xs font-semibold",
                      !isSelected && "bg-surface",
                    )}
                  >
                    {isSelected && <CheckIcon aria-hidden="true" size={14} />}
                    {glazeLabels.get(value)}
                  </Button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
