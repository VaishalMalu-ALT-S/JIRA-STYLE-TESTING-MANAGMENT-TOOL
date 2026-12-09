import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createDb } from './harness'

it('gives a profile to accounts that existed before the schema', async () => {
  const { db } = await createDb(new PGlite())
  // simulate a pre-existing account: a user row whose profile is missing
  await db.exec("insert into auth.users(email) values ('early@example.test'); delete from public.profiles")
  const sql = readFileSync('supabase/migrations/0005_backfill_profiles.sql', 'utf8')
  await db.exec(sql)
  await db.exec(sql)
  expect((await db.query('select email from public.profiles')).rows).toEqual([{ email: 'early@example.test' }])
}, 60_000)
