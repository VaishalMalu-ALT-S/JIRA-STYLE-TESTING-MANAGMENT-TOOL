import { useQuery } from '@tanstack/react-query'
import { Play, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '../components/extras'
import { CountUp } from '../components/motion'
import { fmtDateTime, label, Page, QueryState, Table } from '../components/ui'
import { latestResults } from '../lib/coverage'
import { must, supabase } from '../lib/supabase'
import { useProject } from './context'
import { Dashboard } from './dashboard'
import { useCases, useLookup } from './tests'

const PILL: Record<string, [string, string]> = {
  pass: ['Passed', 'bg-success/15 text-green-700'], fail: ['Failed', 'bg-failure/10 text-red-700'], in_progress: ['In progress', 'bg-warning/15 text-amber-800'],
  blocked: ['Blocked', 'bg-warning/15 text-amber-800'], skipped: ['Skipped', 'bg-slate-100 text-slate-600'], not_run: ['Not run', 'bg-slate-100 text-slate-600'],
}

const Kpi = ({ name, value, extra, hint }: { name: string; value: number | string; extra?: ReactNode; hint: ReactNode }) => (
  <section className="card lift p-5">
    <h2 className="text-slate-500">{name}</h2>
    <div className="my-1 flex min-h-11 items-center justify-between gap-2"><span className="text-4xl font-extrabold tracking-tight"><CountUp value={value} /></span>{extra}</div>
    <div className="text-xs text-slate-500">{hint}</div>
  </section>
)

/** Staff see the execution dashboard; clients keep the summary report, since they cannot read individual tests. */
export function ProjectDashboard() {
  const { role, is } = useProject()
  if (!role) return null
  return is('viewer') ? <Dashboard /> : <ExecutionDashboard />
}

function ExecutionDashboard() {
  const { projectId, project, is, members } = useProjectWithMembers()
  const cases = useCases(projectId)
  const folders = useLookup<{ id: string; name: string }>('modules', projectId)
  const stories = useLookup<{ id: string }>('requirements', projectId)
  const q = useQuery({ queryKey: ['overview', projectId], refetchInterval: 60_000, queryFn: async () => {
    const [runs, bugs, cycles, inCycle] = await Promise.all([
      supabase.from('executions').select('id, test_case_id, tester_id, result, started_at, completed_at').eq('project_id', projectId).order('started_at').limit(1000),
      supabase.from('work_items').select('id, key, severity, test_case_id').eq('project_id', projectId).eq('type', 'bug').not('status', 'in', '(verified,closed)'),
      supabase.from('test_sets').select('id, name').eq('project_id', projectId).order('name'),
      supabase.from('test_set_cases').select('test_set_id, test_case_id').eq('project_id', projectId),
    ])
    return { runs: must(runs), bugs: must(bugs), cycles: must(cycles), inCycle: must(inCycle) }
  } })
  const [cycle, setCycle] = useState('')
  const [tab, setTab] = useState('')

  const { runs = [], bugs = [], cycles = [], inCycle = [] } = q.data ?? {}
  const active = (cases.data ?? []).filter((c) => c.status === 'active')
  // an unfinished run counts as "in progress"; runs are oldest first so the newest wins
  const latest = new Map(runs.map((r) => [r.test_case_id, r]))
  const status = latestResults(runs.map((r) => ({ test_case_id: r.test_case_id, result: r.completed_at ? r.result : 'in_progress' })))
  const statusOf = (id: string) => status.get(id) ?? 'not_run'
  const passed = active.filter((c) => statusOf(c.id) === 'pass').length
  const executed = active.filter((c) => !['not_run', 'in_progress'].includes(statusOf(c.id))).length
  const rate = executed ? Math.round((passed / executed) * 1000) / 10 : 0
  const covered = (stories.data ?? []).filter((s) => active.some((c) => c.requirement_id === s.id)).length
  const coverage = stories.data?.length ? Math.round((covered / stories.data.length) * 100) : 0

  const scope = cycle ? active.filter((c) => inCycle.some((m) => m.test_set_id === cycle && m.test_case_id === c.id)) : active
  const rows = scope.filter((c) => !tab || statusOf(c.id) === tab)
  const tabs = [['', 'All tests'], ['fail', 'Failed'], ['in_progress', 'In progress'], ['pass', 'Passed'], ['blocked', 'Blocked'], ['not_run', 'Not run']]

  return (
    <Page title="QA Execution Dashboard" actions={<>
      {is('admin', 'pm', 'qa_lead') && <Link className="card inline-flex items-center gap-1.5 px-3 py-1.5 font-medium" to={`/p/${projectId}/tests?new=1`}><Plus className="size-4" />New Test Case</Link>}
      {is('admin', 'pm', 'qa_lead', 'tester') && <Link className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-medium text-white" to={`/p/${projectId}/execute`}><Play className="size-4" />Run Tests</Link>}
    </>}>
      <p className="text-slate-500">{project?.name}</p>
      <QueryState q={q}>
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi name="Total Tests" value={active.length} hint="Active test cases" />
          <Kpi name="Pass Rate" value={executed ? `${rate}%` : '—'} hint={`${passed} / ${executed} run tests passed`}
            extra={<svg viewBox="0 0 36 36" className="size-11 -rotate-90" aria-hidden><circle cx="18" cy="18" r="15" fill="none" strokeWidth="5" className="stroke-line" />
              <circle cx="18" cy="18" r="15" fill="none" strokeWidth="5" pathLength="100" strokeDasharray={`${rate} 100`} className="stroke-success" /></svg>} />
          <Kpi name="Open Bugs" value={bugs.length} hint="Not yet verified or closed"
            extra={<span className="flex flex-wrap justify-end gap-1">{['blocker', 'critical', 'major', 'minor'].map((s) => {
              const n = bugs.filter((b) => b.severity === s).length
              return n ? <span key={s} className={`rounded px-1.5 py-0.5 text-xs font-semibold ${s === 'blocker' || s === 'critical' ? 'bg-failure/10 text-red-700' : 'bg-warning/15 text-amber-800'}`}>{n} {label(s)}</span> : null
            })}</span>} />
          <Kpi name="Test Coverage" value={stories.data?.length ? `${coverage}%` : '—'} hint={<>
            <div className="mb-1 h-2 rounded bg-line"><div className="h-2 rounded bg-success" style={{ width: `${coverage}%` }} /></div>
            {covered} / {stories.data?.length ?? 0} stories have a test</>} />
        </div>

        <section className="card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Active Test Run</h2>
            <select aria-label="Test cycle" className="input w-64" value={cycle} onChange={(e) => setCycle(e.target.value)}>
              <option value="">All test cases</option>{cycles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap gap-4 border-b border-line">
            {tabs.map(([key, text]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
              className={`-mb-px border-b-2 pb-2 ${tab === key ? 'border-primary font-semibold text-primary' : 'border-transparent text-slate-500'}`}>
              {text} ({scope.filter((c) => !key || statusOf(c.id) === key).length})</button>)}
          </div>
          <Table rows={rows} rowKey={(c) => c.id} search={(c) => `${c.key} ${c.title}`} empty="No tests in this view." columns={[
            { head: 'ID', cell: (c) => <Link className="whitespace-nowrap text-primary" to={`/p/${projectId}/tests/${c.id}`}>{c.key}</Link>, sort: (c) => c.key },
            { head: 'Test case name', cell: (c) => c.title, sort: (c) => c.title },
            { head: 'Module', cell: (c) => folders.data?.find((f) => f.id === c.module_id)?.name ?? '—' },
            { head: 'Status', cell: (c) => { const [text, tone] = PILL[statusOf(c.id)] ?? PILL.not_run; return <span className={`rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap uppercase ${tone}`}>{text}</span> } },
            { head: 'Priority', cell: (c) => <span className="capitalize">{c.priority}</span> },
            { head: 'Run by', cell: (c) => { const r = latest.get(c.id); return r ? <Avatar name={members(r.tester_id)} /> : '—' } },
            { head: 'Last run', cell: (c) => {
              const r = latest.get(c.id)
              const bug = bugs.find((b) => b.test_case_id === c.id)
              return <span className="whitespace-nowrap">{r ? fmtDateTime(r.completed_at ?? r.started_at) : '—'}{bug && <Link className="ml-1 text-primary" to={`/p/${projectId}/items/${bug.id}`}>({bug.key})</Link>}</span>
            } },
          ]} />
        </section>
      </QueryState>
    </Page>
  )
}

function useProjectWithMembers() {
  const ctx = useProject()
  const q = useQuery({ queryKey: ['memberNames', ctx.projectId], queryFn: async () =>
    must(await supabase.from('project_members').select('user_id, profiles(full_name, email)').eq('project_id', ctx.projectId)) as unknown as { user_id: string; profiles: { full_name: string; email: string } | null }[] })
  const members = (id: string) => { const p = q.data?.find((m) => m.user_id === id)?.profiles; return p?.full_name || p?.email || '—' }
  return { ...ctx, members }
}
