import { PRODUCT_GRADE_OPTIONS } from '@persianpart/contract'

/** SQL rank matching `gradeRank`: grade values are constants, unknown or NULL grades sort last. */
export function gradeRankSql(column: string): string {
  const branches = PRODUCT_GRADE_OPTIONS.map(({ value }, index) => `WHEN '${value}' THEN ${index}`).join(' ')
  return `CASE ${column}::text ${branches} ELSE ${PRODUCT_GRADE_OPTIONS.length} END`
}
