import { expect, it } from 'vitest'
import { createDb } from './harness'

it('nests folders without cycles, tags cases without a new version, and moves board cards', async () => {
  const { user, as } = await createDb()
  const owner = await user('owner@example.test')
  const stranger = await user('other@example.test')
  const [{ o }] = await as<{ o: string }>(owner, "select public.create_organization('Acme') o")
  const [{ id: p }] = await as<{ id: string }>(owner, "insert into projects(org_id,key,name) values ($1,'WEB','Web') returning id", [o])
  const folder = async (name: string, parent: string | null) =>
    (await as<{ id: string }>(owner, 'insert into modules(project_id,name,parent_id) values ($1,$2,$3) returning id', [p, name, parent]))[0].id
  const a = await folder('Checkout', null)
  const b = await folder('Payments', a)
  await expect(as(owner, 'update modules set parent_id=$1 where id=$2', [b, a])).rejects.toThrow(/inside itself/)

  const [{ c }] = await as<{ c: string }>(owner, "select public.save_test_case($1,null,$2) c", [p, JSON.stringify({ title: 'Pay', steps: [{ action: 'x' }] })])
  await as(owner, "select public.organize_case($1,$2,array['smoke'])", [c, b])
  expect(await as(owner, 'select version, tags, module_id from test_cases')).toEqual([{ version: 1, tags: ['smoke'], module_id: b }])
  await expect(as(stranger, "select public.organize_case($1,null,'{}')", [c])).rejects.toThrow(/cannot organise/)

  const [{ id: item }] = await as<{ id: string }>(owner, "insert into work_items(project_id,type,summary) values ($1,'task','Story') returning id", [p])
  for (const s of ['ready_for_qa', 'in_testing', 'bug_found', 'done']) await as(owner, 'update work_items set status=$1 where id=$2', [s, item])
  expect(await as(owner, 'select status from work_items where id=$1', [item])).toEqual([{ status: 'done' }])
}, 60_000)
