'use client'
import { Radio, RadioGroup, cn } from '@heroui/react'
import { CheckIcon } from '@solar-icons/react/linear'
import {
  visibleCatalogSorts,
  type CatalogSort,
  type CatalogSortVisibility,
} from '@persianpart/contract'
import { setCatalogSearch } from '@/lib/catalog-search'
import { selectedCatalogSort } from '@/lib/catalog-sort'
import { SORT_ICONS } from './_sort-icons'

type SortOptionsProps = {
  sort: CatalogSort
  visibility: CatalogSortVisibility
}
export function SortOptions({ sort, visibility }: SortOptionsProps) {
  const options = visibleCatalogSorts(visibility)
  const selected = selectedCatalogSort(sort, visibility)
  return (
    <div className="space-y-1.5">
      <span
        id="catalog-sort-label"
        className="text-xs font-bold text-foreground block"
      >
        مرتب‌سازی بر اساس
      </span>
      <RadioGroup
        name="catalog-sort"
        aria-labelledby="catalog-sort-label"
        value={selected}
        onChange={(value) => setCatalogSearch('sort', value === 'default' ? '' : value)}
        className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
      >
        {options.map(({ value, label, hint }) => {
          const Icon = SORT_ICONS[value]
          const isSelected = value === selected
          return (
            <Radio key={value} value={value} className="mt-0! w-full">
              <Radio.Content
                className={cn(
                  'flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-muted/5 px-3 py-2.5 transition-colors hover:bg-muted/10',
                  isSelected &&
                    'bg-primary/10 ring-1 ring-primary hover:bg-primary/10',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary',
                    isSelected && 'bg-primary text-primary-foreground',
                  )}
                >
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1 text-start">
                  <span className="block text-xs font-bold text-foreground">
                    {label}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {hint}
                  </span>
                </span>
                <CheckIcon
                  aria-hidden="true"
                  size={16}
                  className={cn(
                    'shrink-0 text-primary',
                    !isSelected && 'invisible',
                  )}
                />
              </Radio.Content>
            </Radio>
          )
        })}
      </RadioGroup>
    </div>
  )
}
