'use client'
import { Button, cn } from '@heroui/react'
import { CheckIcon, StarsIcon } from '@solar-icons/react/linear'
import { setCatalogSearch } from '@/lib/catalog-search'
import { catalogGlazeGroups } from '@/lib/catalog-sort'
import { formatGlaze } from '@/lib/format'

type GlazeChipsProps = {
  facetGlazes: readonly string[]
  selected: readonly string[]
}
export function GlazeChips({ facetGlazes, selected }: GlazeChipsProps) {
  const groups = catalogGlazeGroups(facetGlazes)
  const setGlazes = (glazes: readonly string[]) =>
    setCatalogSearch('glazes', glazes.join(','))
  if (!groups.length) return null
  return (
    <div className="space-y-2 text-start">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <StarsIcon aria-hidden="true" size={16} className="text-primary" />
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
        {groups.map((group) => (
          <div
            key={group.label}
            role="group"
            aria-label={`لعاب ${group.label}`}
            className="space-y-1.5"
          >
            <span className="block text-xs font-semibold text-muted">
              {group.label}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {group.values.map((value) => {
                const isSelected = selected.includes(value)
                return (
                  <Button
                    key={value}
                    type="button"
                    variant={isSelected ? 'primary' : 'secondary'}
                    aria-pressed={isSelected}
                    onPress={() =>
                      setGlazes(
                        isSelected
                          ? selected.filter((item) => item !== value)
                          : [...selected, value],
                      )
                    }
                    className={cn(
                      'h-9 min-w-0 gap-1 rounded-xl px-3 text-xs font-semibold',
                      !isSelected && 'bg-surface',
                    )}
                  >
                    {isSelected && <CheckIcon aria-hidden="true" size={14} />}
                    {formatGlaze(value)}
                  </Button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
