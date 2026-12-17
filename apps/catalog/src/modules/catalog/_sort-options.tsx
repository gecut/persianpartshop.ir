'use client'
import { Radio, RadioGroup, cn } from '@heroui/react'
import { CheckIcon } from '@solar-icons/react/linear'
import {
  visibleCatalogSorts,
  type CatalogSort,
  type CatalogSortVisibility,
} from '@persianpart/contract'
import { setCatalogSearch } from '@/lib/catalog-search'
import { catalogSortParam, selectedCatalogSort } from '@/lib/catalog-sort'
import { SORT_ICONS } from './_sort-icons'

type SortOptionsProps = {
  sort: CatalogSort
  configSort: CatalogSort
  visibility: CatalogSortVisibility
}
export function SortOptions({ sort, configSort, visibility }: SortOptionsProps) {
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
        onChange={(value) => {
          const option = options.find((item) => item.value === value)
          if (option) setCatalogSearch('sort', catalogSortParam(option.value, configSort))
        }}
        className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
      >
        {options.map(({ value, label, hint }) => {
          const Icon = SORT_ICONS[value]
          const isSelected = value === selected
          return (
            <Radio key={value} value={value} className="mt-0! w-full">
              <Radio.Content
                className={cn(
                  'flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-muted/5 px-3 py-2.5 transition-colors hover:bg-muted/10 data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-offset-1 data-[focus-visible=true]:outline-primary',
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
