import { beforeAll, describe, expect, it } from 'vitest'
import { createDb } from './harness'

let h: Awaited<ReturnType<typeof createDb>>
const u: Record<string, string> = {}
let org = '', project = '', other = '', caseId = '', schedule = '', defect = ''

const one = async <T = string>(uid: string, sql: string, p: unknown[] = []) => (await h.as<{ v: T }>(uid, sql, p))[0]?.v
const count = async (uid: string, table: string) => (await h.as(uid, `select * from ${table}`)).length
const steps = [{ action: 'Open page', expected: 'Page loads' }, { action: 'Submit', expected: 'Signed in' }]
const soon = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()

beforeAll(async () => {
  h = await createDb()
  for (const n of ['owner', 'pm', 'qa', 'tester', 'tester2', 'dev', 'client', 'outsider']) u[n] = await h.user(`${n}@example.test`)
  org = await one(u.owner, "select public.create_organization('Acme') v")
  for (const n of ['pm', 'qa', 'tester', 'tester2', 'dev', 'client']) {
    await h.as(u.owner, 'insert into invitations(org_id, email) values ($1, $2)', [org, `${n}@example.test`])
    await h.as(u[n], 'select public.accept_invitations()')
  }
  project = await one(u.owner, "insert into projects(org_id, key, name) values ($1, 'WEB', 'Website') returning id v", [org])
  other = await one(u.owner, "insert into projects(org_id, key, name) values ($1, 'APP', 'Mobile') returning id v", [org])
  for (const [n, r] of [['pm', 'pm'], ['qa', 'qa_lead'], ['tester', 'tester'], ['tester2', 'tester'], ['dev', 'developer'], ['client', 'viewer']])
    await h.as(u.owner, 'insert into project_members(project_id, user_id, role) values ($1,$2,$3)', [project, u[n], r])
  await h.as(u.pm, "insert into modules(project_id, name) values ($1, 'Login')", [project])
  await h.as(u.outsider, "select public.create_organization('Other Co')")
}, 60_000)

describe('isolation and permissions', () => {
  it('has RLS enabled on every public table', async () => {
    const r = await h.db.query("select tablename from pg_tables where schemaname='public' and not rowsecurity")
    expect(r.rows).toEqual([])
  })
  it('hides everything from another organization', async () => {
    for (const t of ['projects', 'modules', 'project_members', 'audit_logs']) {
      const rows = await h.as<{ id?: string; project_id?: string; org_id?: string }>(u.outsider, `select * from ${t}`)
      expect(rows.filter((r) => r.id === project || r.project_id === project || r.org_id === org)).toEqual([])
    }
    await expect(h.as(u.outsider, "insert into modules(project_id, name) values ($1,'x')", [project])).rejects.toThrow()
  })
  it('isolates projects within an organization', async () => {
    expect(await h.as(u.pm, 'select id from projects where id = $1', [other])).toEqual([])
    await expect(h.as(u.pm, "insert into modules(project_id, name) values ($1,'x')", [other])).rejects.toThrow()
  })
  it('blocks self-promotion', async () => {
    await h.as(u.pm, "update project_members set role = 'admin' where user_id = $1", [u.pm])
    expect(await one(u.pm, 'select role v from project_members where user_id = $1', [u.pm])).toBe('pm')
    await expect(h.as(u.dev, "select public.set_org_member($1,$2,'admin','active')", [org, u.dev])).rejects.toThrow()
    await expect(h.as(u.dev, "update organization_members set role='owner'")).rejects.toThrow(/permission/)
  })
  it('blocks direct calls to internal functions', async () => {
    await expect(h.as(u.tester, 'select app.detect_missed()')).rejects.toThrow(/permission/)
    await expect(h.as(u.tester, "select app.notify($1,$2,'x','x','x')", [u.pm, project])).rejects.toThrow(/permission/)
  })
  it('keeps clients read-only', async () => {
    await expect(h.as(u.client, "insert into modules(project_id, name) values ($1,'x')", [project])).rejects.toThrow()
    await expect(h.as(u.client, "insert into work_items(project_id, type, summary) values ($1,'task','x')", [project])).rejects.toThrow()
  })
  it('denies anonymous access', async () => {
    await h.db.exec('set role anon')
    try {
      await expect(h.db.query('select * from projects')).rejects.toThrow(/permission/)
      await expect(h.db.query("select public.create_organization('x')")).rejects.toThrow(/permission/)
    } finally {
      await h.db.exec('reset role')
    }
  })
})

describe('import and test repository', () => {
  it('imports valid cases and reports each invalid one', async () => {
    const cases = [
      { row: 2, title: 'Valid login', module: 'Login', priority: 'high', steps },
      { row: 4, title: 'Bad module', module: 'Nope', steps },
      { row: 6, title: 'Bad priority', priority: 'urgent', steps },
      { row: 8, title: 'valid LOGIN', steps },
      { row: 9, title: '', steps },
    ]
    const batch = await one(u.qa, "select public.import_test_cases($1,'a.csv',$2,'skip') v", [project, JSON.stringify(cases)])
    const [b] = await h.as(u.qa, 'select created, skipped, failed from import_batches where id=$1', [batch])
    expect(b).toEqual({ created: 1, skipped: 1, failed: 3 })
    expect(await count(u.qa, 'import_errors')).toBe(4)
    caseId = await one(u.qa, 'select id v from test_cases')
    expect(await count(u.qa, 'test_steps')).toBe(2)
  })
  it('versions on update-existing', async () => {
    await h.as(u.qa, "select public.import_test_cases($1,'b.csv',$2,'update')", [project, JSON.stringify([{ title: 'Valid login', module: 'Login', steps }])])
    expect(await one<number>(u.qa, 'select version v from test_cases')).toBe(2)
    expect(await count(u.qa, 'test_case_versions')).toBe(2)
  })
  it('rejects stale edits and unauthorized imports', async () => {
    await expect(h.as(u.qa, 'select public.save_test_case($1,$2,$3,1)', [project, caseId, JSON.stringify({ title: 'x', steps })])).rejects.toThrow(/changed by someone/)
    await expect(h.as(u.tester, "select public.import_test_cases($1,'c.csv','[]','skip')", [project])).rejects.toThrow()
  })
})

describe('schedule, execute, defect, retest', () => {
  const item = (who: string, from: string, to: string) => JSON.stringify([{ test_case_id: caseId, assignee_id: u[who], starts_at: from, ends_at: to }])

  it('requires PM approval and prevents conflicts', async () => {
    await h.as(u.qa, 'select public.propose_schedules($1,$2)', [project, item('tester', soon(1), soon(2))])
    schedule = await one(u.qa, 'select id v from schedules')
    await expect(h.as(u.qa, 'select public.decide_schedules($1,true)', [[schedule]])).rejects.toThrow(/PM/)
    await h.as(u.pm, 'select public.decide_schedules($1,true)', [[schedule]])
    await h.as(u.pm, 'select public.propose_schedules($1,$2)', [project, item('tester', soon(1.5), soon(2.5))])
    const clash = await one(u.pm, "select id v from schedules where status='proposed'")
    await expect(h.as(u.pm, 'select public.decide_schedules($1,true)', [[clash]])).rejects.toThrow(/conflict/)
    await h.as(u.pm, 'select public.decide_schedules($1,false)', [[clash]])
  })

  it('only lets the assigned tester execute, then creates a defect on failure', async () => {
    await expect(h.as(u.tester2, 'select public.start_execution($1,$2,$3)', [project, caseId, schedule])).rejects.toThrow(/another tester/)
    const ex = await one(u.tester, 'select public.start_execution($1,$2,$3) v', [project, caseId, schedule])
    await expect(h.as(u.tester, "select public.complete_execution($1,'fail','','','[]')", [ex])).rejects.toThrow(/Actual result/)
    defect = await one(u.tester, "select public.complete_execution($1,'fail','500 error','',$2) v", [ex, JSON.stringify([{ position: 2, result: 'fail', actual: '500' }])])
    expect(defect).toBeTruthy()
    await expect(h.as(u.tester, "select public.complete_execution($1,'pass','','','[]')", [ex])).rejects.toThrow(/cannot be changed/)
    await expect(h.as(u.tester, "update executions set result='pass'")).rejects.toThrow(/permission/)
    expect(await one(u.pm, 'select status v from schedules where id=$1', [schedule])).toBe('completed')
  })

  it('enforces the defect workflow and verifies only through a retest', async () => {
    const move = (who: string, s: string) => h.as(u[who], 'update work_items set status=$1 where id=$2', [s, defect])
    await expect(move('dev', 'closed')).rejects.toThrow(/not allowed/)
    for (const s of ['analysis', 'fix_in_progress', 'ready_for_retest']) await move('dev', s)
    await expect(move('dev', 'verified')).rejects.toThrow(/retest/)
    const retest = async (build: string, result: string) => {
      const id = await one(u.tester, 'select public.start_execution($1,$2,null,null,$3,$4) v', [project, caseId, build, defect])
      await h.as(u.tester, "select public.complete_execution($1,$2,'observed','','[]')", [id, result])
    }
    await retest('b2', 'fail')
    expect(await one(u.pm, 'select status v from work_items where id=$1', [defect])).toBe('reopened')
    for (const s of ['fix_in_progress', 'ready_for_retest']) await move('dev', s)
    await retest('b3', 'pass')
    expect(await one(u.pm, 'select status v from work_items where id=$1', [defect])).toBe('verified')
    await expect(move('dev', 'closed')).rejects.toThrow(/close/)
    await move('pm', 'closed')
    const runs = await h.as<{ result: string; retest_of: string | null }>(u.pm, 'select result, retest_of from executions order by started_at')
    expect(runs.map((r) => r.result)).toEqual(['fail', 'fail', 'pass'])
    expect(runs[2].retest_of).toBeTruthy()
  })

  it('detects missed schedules once and preserves history on reschedule', async () => {
    await h.as(u.pm, 'select public.propose_schedules($1,$2)', [project, item('tester', soon(-3), soon(-2))])
    const sid = await one(u.pm, "select id v from schedules where status='proposed'")
    await h.as(u.pm, 'select public.decide_schedules($1,true)', [[sid]])
    const run = async () => (await h.db.query<{ n: number }>('select app.detect_missed() n')).rows[0].n
    expect(await run()).toBe(1)
    expect(await run()).toBe(0)
    expect(await one(u.pm, 'select status v from schedules where id=$1', [sid])).toBe('missed')
    expect((await h.as(u.pm, "select 1 from notifications where kind='missed'")).length).toBe(1)
    await expect(h.as(u.pm, 'select public.reschedule($1,$2,$3,$4,$5)', [sid, soon(5), soon(6), u.tester, ''])).rejects.toThrow(/reason/)
    await h.as(u.pm, 'select public.reschedule($1,$2,$3,$4,$5)', [sid, soon(5), soon(6), u.tester, 'Environment down'])
    expect(await one(u.pm, 'select status v from schedules where id=$1', [sid])).toBe('missed')
    expect(await one<number>(u.pm, 'select revision v from schedules where previous_id=$1', [sid])).toBe(2)
  })
})

describe('reporting, audit, notifications, storage, finance', () => {
  type Stats = { test_cases: number; open_defects: number | null; workload: unknown[] }
  it('computes dashboard numbers from rows and limits what clients see', async () => {
    const s = await one<Stats>(u.pm, 'select public.dashboard_stats($1) v', [project])
    expect(s).toMatchObject({ test_cases: 1, scripts: 2, results: { pass: 1, fail: 2 }, open_defects: 0 })
    const c = await one<Stats>(u.client, 'select public.dashboard_stats($1) v', [project])
    expect(c.open_defects).toBeNull()
    expect(c.workload).toEqual([])
    expect(await count(u.client, 'executions')).toBe(0)
    expect(await count(u.client, 'work_items')).toBe(0)
    expect((await one<Stats>(u.outsider, 'select public.dashboard_stats($1) v', [project])).test_cases).toBe(0)
  })
  it('protects audit history and notification ownership', async () => {
    expect(await count(u.pm, 'audit_logs')).toBeGreaterThan(0)
    await expect(h.as(u.owner, 'delete from audit_logs')).rejects.toThrow(/permission/)
    const mine = await h.as<{ user_id: string }>(u.tester, 'select user_id from notifications')
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.every((n) => n.user_id === u.tester)).toBe(true)
  })
  it('keeps evidence private to project staff', async () => {
    const add = (who: string) => h.as(u[who], "insert into storage.objects(bucket_id,name) values ('evidence',$1)", [`${project}/a.png`])
    await add('tester')
    await expect(add('client')).rejects.toThrow()
    await expect(add('outsider')).rejects.toThrow()
    expect(await count(u.outsider, 'storage.objects')).toBe(0)
    expect(await count(u.client, 'storage.objects')).toBe(0)
  })
  it('calculates a month and locks it after approval', async () => {
    await h.as(u.pm, "insert into billing_rules(project_id, activity, rate) values ($1,'execution',100)", [project])
    const id = await one(u.pm, 'select public.calculate_month($1, current_date) v', [project])
    expect(Number(await one(u.pm, 'select amount v from monthly_calculations where id=$1', [id]))).toBe(300)
    expect(await count(u.client, 'monthly_calculations')).toBe(0)
    await h.as(u.pm, "select public.set_month_status($1,'approved')", [id])
    await expect(h.as(u.pm, 'select public.calculate_month($1, current_date)', [project])).rejects.toThrow(/approved/)
    await expect(h.as(u.tester, 'select public.calculate_month($1, current_date)', [project])).rejects.toThrow()
  })
  it('removes access when an account is disabled', async () => {
    await h.as(u.owner, "select public.set_org_member($1,$2,'member','disabled')", [org, u.tester2])
    expect(await count(u.tester2, 'projects')).toBe(0)
  })
})
