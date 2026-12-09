import { PGlite } from '@electric-sql/pglite'
import { pgtap } from '@electric-sql/pglite-pgtap'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createDb } from './harness'

it('passes the pgTAP suite', async () => {
  const { db } = await createDb(new PGlite({ extensions: { pgtap } }))
  const results = await db.exec(readFileSync('supabase/tests/database/rls.test.sql', 'utf8'))
  const lines = results.flatMap((r) => r.rows.flatMap((row) => Object.values(row as object))).filter((v): v is string => typeof v === 'string' && /^(ok|not ok|#)/.test(v))
  expect(lines.filter((l) => !l.startsWith('ok'))).toEqual([])
  expect(lines).toHaveLength(10)
}, 60_000)
