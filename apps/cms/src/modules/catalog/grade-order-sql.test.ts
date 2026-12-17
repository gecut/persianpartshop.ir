import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradeRankSql } from './grade-order-sql'

test('gradeRankSql ranks every grade and puts unknown grades last', () => {
  const sql = gradeRankSql('p.grade')
  assert.ok(sql.startsWith('CASE p.grade::text '), sql)
  assert.ok(sql.includes("WHEN 'grade_1' THEN 0"), sql)
  assert.ok(sql.includes("WHEN 'cg3' THEN 4"), sql)
  assert.ok(sql.includes("WHEN 'grade_d' THEN 6"), sql)
  assert.ok(sql.endsWith('ELSE 99 END'), sql)
})
