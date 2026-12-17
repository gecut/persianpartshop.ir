import type { CatalogMenuSort } from '@persianpart/contract'
import {
  ArchiveDownMinimalisticIcon,
  ArchiveUpMinimalisticIcon,
  GraphDownIcon,
  GraphUpIcon,
  SortVerticalIcon,
} from '@solar-icons/react/linear'

export const SORT_ICONS: Record<CatalogMenuSort, typeof SortVerticalIcon> = {
  default: SortVerticalIcon,
  expensive: GraphUpIcon,
  cheapest: GraphDownIcon,
  most_stock: ArchiveUpMinimalisticIcon,
  least_stock: ArchiveDownMinimalisticIcon,
}
