
import { useNavigate, Link } from "@tanstack/react-router"
import { selectionStore, type useProductSelection } from "@/modules/catalog/selection-store"
import type { SupplyWarehouse } from "@/modules/catalog/product-types"
import { toPersianDigits } from "@/lib/utils/currency"
import { ArrowLeftIcon } from "@/components/ui/icons"
import { formatInquiryCtaLabel } from "./_inquiry-cta-label"

interface ProductOrderCtaProps {
  activeFlow: "supply" | "order";
  supplyId: number | undefined;
  supplyWarehouses?: readonly Pick<SupplyWarehouse, "name">[];
  selectedCount: number;
  busy: boolean;
  warehouse: ReturnType<typeof useProductSelection>["warehouse"];
}

export function ProductOrderCta({
  activeFlow,
  supplyId,
  supplyWarehouses,
  selectedCount,
  busy,
  warehouse,
}: ProductOrderCtaProps) {
  const navigate = useNavigate();
  const inquiryLabel = formatInquiryCtaLabel(supplyWarehouses, 1);

  return (
    <div className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom,0px))] start-1/2 translate-x-1/2 z-40 flex flex-col items-center gap-2 max-w-[calc(100%-2rem)]">
      <Link
        to={
          activeFlow === "supply" ? "/product/supply/$id" : "/product/new"
        }
        params={{ id: String(supplyId ?? "") }}
        onClick={(event) => {
          if (activeFlow !== "order") return;
          event.preventDefault();
          if (busy) return;
          void selectionStore.revalidate().then(() => {
            const current = selectionStore.getSnapshot();
            if (
              !current.error &&
              current.warehouse &&
              current.quotes.length === current.selectedIds.length &&
              current.selectedIds.length
            )
              void navigate({ to: "/product/new" });
          });
        }}
        className="max-w-full control-height-12 px-5 bg-control-emphasis text-background flex items-center gap-3 whitespace-nowrap active:scale-95 transition-transform hover:bg-control-emphasis-hover"
      >
        {activeFlow === "supply" ? (
          <span className="text-sm font-bold min-w-0 truncate" title={inquiryLabel}>
            {inquiryLabel}
          </span>
        ) : (
          <>
            <span className="min-w-6 h-6 px-1.5 rounded-lg bg-success/15 text-success font-bold text-xs flex items-center justify-center shrink-0">
              {toPersianDigits(selectedCount)}
            </span>
            <span className="text-sm font-bold min-w-0 truncate">
              {busy
                ? "در حال بررسی…"
                : warehouse
                ? `ثبت سفارش · ${warehouse.name}`
                : "ثبت سفارش"}
            </span>
          </>
        )}
        <ArrowLeftIcon size={16} className="shrink-0" />
      </Link>
    </div>
  );
}
