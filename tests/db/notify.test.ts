import { expect, it } from 'vitest'
import { createDb } from './harness'

it('alerts organization admins only when the project has no PM', async () => {
  const { db, user, as } = await createDb()
  const owner = await user('owner@example.test')
  const pm = await user('pm@example.test')
  const [{ o }] = await as<{ o: string }>(owner, "select public.create_organization('Acme') o")
  const [{ id }] = await as<{ id: string }>(owner, "insert into projects(org_id,key,name) values ($1,'WEB','Web') returning id", [o])
  await db.query("insert into organization_members(org_id,user_id,role) values ($1,$2,'member')", [o, pm])
  const send = () => db.query("select app.notify_role($1, array['pm'], 'missed', 'm', '/')", [id])
  const recipients = async () => (await db.query<{ user_id: string }>('delete from notifications returning user_id')).rows.map((r) => r.user_id)
  await send()
  expect(await recipients()).toEqual([owner])
  await db.query("insert into project_members(project_id,user_id,role) values ($1,$2,'pm')", [id, pm])
  await send()
  expect(await recipients()).toEqual([pm])
}, 60_000)
