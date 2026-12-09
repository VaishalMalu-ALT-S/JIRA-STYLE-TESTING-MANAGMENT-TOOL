import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { expect, it } from 'vitest'
import { detectColumns, groupRows, jsonToRows, validate, type Row } from '../../src/lib/importer'

const dir = 'sample-data/'
const csv = (f: string) => Papa.parse<Row>(readFileSync(dir + f, 'utf8'), { header: true }).data
const names = (f: string, col: string) => csv(f).map((r) => r[col])
const known = { titles: [], modules: names('1-folders-modules.csv', 'name'), requirements: names('2-requirements.csv', 'code') }
const check = (rows: Row[]) => validate(groupRows(rows, detectColumns([...new Set(rows.flatMap(Object.keys))])), known)

it('sample CSV and JSON files import cleanly and agree', () => {
  const fromCsv = check(csv('test-cases-all.csv'))
  expect(fromCsv.length).toBe(50)
  expect(fromCsv.filter((c) => c.errors.length)).toEqual([])
  const fromJson = check(jsonToRows(JSON.parse(readFileSync(dir + 'test-cases-all.json', 'utf8'))))
  expect(fromJson.map((c) => [c.title, c.steps.length])).toEqual(fromCsv.map((c) => [c.title, c.steps.length]))
})

it('the three part files add up to the full set with no duplicate titles', () => {
  const parts = ['1-authentication-catalogue', '2-cart-checkout', '3-payments-orders-account'].flatMap((p) => csv(`test-cases-part-${p}.csv`))
  const checked = check(parts)
  expect(checked.length).toBe(50)
  expect(checked.filter((c) => c.errors.length)).toEqual([])
})

it('the error sample has one valid case and six rejected ones', () => {
  const checked = check(csv('test-cases-with-errors.csv'))
  expect(checked.filter((c) => !c.errors.length).length).toBe(1)
  expect(checked.filter((c) => c.errors.length).length).toBe(6)
})

it('the Excel sample has the same cases as the CSV', async () => {
  const { readSheet } = await import('read-excel-file/node')
  const [head, ...body] = await readSheet(dir + 'test-cases-all.xlsx')
  const rows = body.map((r) => Object.fromEntries(head.map((h, i) => [String(h), String(r[i] ?? '')])))
  expect(check(rows).map((c) => c.title)).toEqual(check(csv('test-cases-all.csv')).map((c) => c.title))
})
