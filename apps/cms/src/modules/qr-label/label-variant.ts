import { renderLabel } from './render-label'
import { renderCompactLabel } from './render-compact-label'

export const LABEL_VARIANTS = ['premium', 'compact'] as const
export type LabelVariant = (typeof LABEL_VARIANTS)[number]

export function parseLabelVariant(value: unknown): LabelVariant | null {
  if (value === undefined || value === null || value === '') return 'premium'
  return LABEL_VARIANTS.find((variant) => variant === value) ?? null
}

export async function renderLabelVariant(url: string, variant: LabelVariant): Promise<Buffer> {
  return (variant === 'compact' ? await renderCompactLabel(url) : await renderLabel(url)).png
}
