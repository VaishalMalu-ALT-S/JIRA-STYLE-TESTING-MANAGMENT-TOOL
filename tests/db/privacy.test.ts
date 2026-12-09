import { expect, it } from 'vitest'
import { createDb } from './harness'

it('hides the team from clients but not from staff', async () => {
  const { db, user, as } = await createDb()
  const owner = await user('owner@example.test')
  const tester = await user('tester@example.test')
  const client = await user('client@example.test')
  const [{ o }] = await as<{ o: string }>(owner, "select public.create_organization('Acme') o")
  const [{ id: p }] = await as<{ id: string }>(owner, "insert into projects(org_id,key,name) values ($1,'WEB','Web') returning id", [o])
  await db.query("insert into organization_members(org_id,user_id,role) select $1, id, 'member' from profiles where email <> 'owner@example.test'", [o])
  await db.query("insert into project_members(project_id,user_id,role) select $1, id, case when email like 'client%' then 'viewer' else 'tester' end from profiles where email <> 'owner@example.test'", [p])
  const counts = async (who: typeof client) => (await as(who, `select (select count(*) from profiles)::int profiles,
    (select count(*) from organization_members)::int org, (select count(*) from project_members)::int project`))[0]
  expect(await counts(client)).toEqual({ profiles: 1, org: 1, project: 1 })
  expect(await counts(tester)).toEqual({ profiles: 3, org: 3, project: 2 })
}, 60_000)
