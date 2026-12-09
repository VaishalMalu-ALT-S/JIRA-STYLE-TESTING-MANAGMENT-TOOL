import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Doodle, type DoodleName } from '../components/doodles'
import { CountUp, Ring, Tally } from '../components/motion'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Empty, ExportButtons, Field, fmtDateTime, Page, QueryState, Table } from '../components/ui'
import { isoDay } from '../lib/scheduler'
import { must, supabase } from '../lib/supabase'
import type { Schedule } from '../lib/types'
import { latestResults } from '../lib/coverage'
import { useProject, useUserId } from './context'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }

const violet = '#8b5cf6', green = '#10b981', red = '#e11d48', amber = '#f59e0b', blue = '#2f6bff'
const ICONS: Record<string, DoodleName> = { Projects: 'folder', 'Test cases': 'flask', 'Test steps': 'steps', Scheduled: 'calendar', Missed: 'hourglass', Passed: 'tick', Failed: 'cross', Blocked: 'hand', 'Open defects': 'bug', 'Pending retests': 'again' }
const TILES: Record<string, [string, string]> = {
  Projects: [violet, ''], 'Test cases': [blue, 'tests'], 'Test steps': [violet, 'tests'], Scheduled: [blue, 'schedule'], Missed: [amber, 'schedule'],
  Passed: [green, 'execute'], Failed: [red, 'execute'], Blocked: [amber, 'execute'], 'Open defects': [red, 'items?view=defect'], 'Pending retests': [violet, 'execute'],
}

interface Stats {
  projects: number; test_cases: number; scripts: number; scheduled: number; missed: number; executed_cases: number
  results: { pass: number; fail: number; blocked: number; skipped: number }; open_defects: number | null; pending_retests: number | null
  trend: { day: string; pass: number; fail: number; blocked: number }[]; defect_trend: { day: string; opened: number }[]
  coverage: { module: string; cases: number; executed: number }[]; workload: { name: string; hours: number }[]
}

function Chart({ title, data, x, bars }: { title: string; data: object[]; x: string; bars: [string, string, string][] }) {
  const trend = x === 'day'
  const axes = <><CartesianGrid stroke="#8b5cf6" strokeOpacity={0.12} vertical={false} /><XAxis dataKey={x} fontSize={11} tickLine={false} axisLine={false} />
    <YAxis allowDecimals={false} fontSize={11} width={28} tickLine={false} axisLine={false} /><Tooltip contentStyle={{ borderRadius: 12, border: 'none', background: '#171336', color: '#fff' }} itemStyle={{ color: '#fff' }} cursor={{ fill: 'rgb(139 92 246 / 0.08)' }} />
    {bars.length > 1 && <Legend iconType="circle" />}</>
  return (
    <section className="card lift p-5">
      <h2 className="mb-3 text-base font-bold">{title}</h2>
      {!data.length ? <Empty>No data yet</Empty> : (
        <ResponsiveContainer width="100%" height={220}>
          {trend ? (
            <AreaChart data={data}>{axes}
              {bars.map(([key, name, color]) => <Area key={key} type="monotone" dataKey={key} name={name} stroke={color} strokeWidth={3} fill={color} fillOpacity={0.15} dot={{ r: 4 }} activeDot={{ r: 7 }} />)}
            </AreaChart>
          ) : (
            <BarChart data={data}>{axes}
              {bars.map(([key, name, color]) => <Bar key={key} dataKey={key} name={name} fill={color} radius={[10, 10, 4, 4]} maxBarSize={36} />)}
            </BarChart>
          )}
        </ResponsiveContainer>
      )}
    </section>
  )
}

function Donut({ title, data }: { title: string; data: { name: string; value: number; color: string }[] }) {
  return (
    <section className="card lift p-5">
      <h2 className="mb-1 text-base font-bold">{title}</h2>
      {!data.some((d) => d.value) ? <Empty>Nothing to chart yet</Empty> : (
        <ResponsiveContainer width="100%" height={220}>
          <PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={80} isAnimationActive={false}>{data.map((d) => <Cell key={d.name} fill={d.color} />)}</Pie><Tooltip /><Legend /></PieChart>
        </ResponsiveContainer>
      )}
    </section>
  )
}

/** Health of one project: latest result per active test case, critical bugs, and passed cases over time. */
function ProjectHealth({ projectId }: { projectId: string }) {
  const q = useQuery({ queryKey: ['health', projectId], queryFn: async () => {
    const [cases, runs, bugs] = await Promise.all([
      supabase.from('test_cases').select('id').eq('project_id', projectId).eq('status', 'active'),
      supabase.from('executions').select('test_case_id, result, completed_at').eq('project_id', projectId).not('completed_at', 'is', null).order('completed_at').limit(1000),
      supabase.from('work_items').select('severity').eq('project_id', projectId).eq('type', 'bug').not('status', 'in', '(verified,closed)'),
    ])
    return { cases: must(cases), runs: must(runs), bugs: must(bugs) }
  } })
  if (!q.data) return <QueryState q={q}>{null}</QueryState>
  const { cases, runs, bugs } = q.data
  const active = new Set(cases.map((c) => c.id))
  const results = [...latestResults(runs.filter((r) => active.has(r.test_case_id))).values()]
  const count = (r: string) => results.filter((x) => x === r).length
  const passed = count('pass'), total = cases.length
  const seen = new Set<string>()
  const burn = new Map<string, number>()
  for (const r of runs) {
    if (r.result === 'pass' && active.has(r.test_case_id)) seen.add(r.test_case_id)
    burn.set(String(r.completed_at).slice(0, 10), seen.size)
  }
  const critical = bugs.filter((b) => b.severity === 'critical' || b.severity === 'blocker').length
  const cards: [string, string | number, string][] = [
    ['Execution pass rate', results.length ? `${Math.round((passed / results.length) * 100)}%` : '—', 'of cases that have been run'],
    ['Open critical bugs', critical, 'critical or blocker severity'],
    ['Sprint readiness', total ? `${Math.round((passed / total) * 100)}%` : '—', critical ? 'Hold: critical bugs are open' : 'of active cases are passing'],
  ]
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">{cards.map(([k, v, hint]) => <div key={k} className="card lift p-5"><div className="text-slate-500">{k}</div><div className="my-1 text-3xl font-extrabold tracking-tight"><CountUp value={v} /></div><div className="text-xs text-slate-500">{hint}</div></div>)}</div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Donut title="Latest result per test case" data={[{ name: 'Passed', value: passed, color: '#00875a' }, { name: 'Failed', value: count('fail'), color: '#de350b' },
          { name: 'Blocked', value: count('blocked'), color: '#ff991f' }, { name: 'Not run', value: total - passed - count('fail') - count('blocked'), color: '#a8a29e' }]} />
        <section className="card lift p-5">
          <h2 className="mb-3 text-base font-bold">Sprint burn-up</h2>
          {!burn.size ? <Empty>Run a few tests to start the line</Empty> : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={[...burn].map(([day, n]) => ({ day, passed: n, total }))}>
                <CartesianGrid stroke="#dfe1e6" vertical={false} /><XAxis dataKey="day" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} width={28} /><Tooltip /><Legend />
                <Area dataKey="total" name="Scope" stroke="#0052cc" fill="none" isAnimationActive={false} dot />
                <Area dataKey="passed" name="Passed" stroke="#00875a" fill="#00875a" fillOpacity={0.25} dot isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </section>
      </div>
    </div>
  )
}

/** The caller's next assignments across projects. RLS returns nothing for non-staff. */
function MyWork() {
  const uid = useUserId()
  const q = useQuery({ queryKey: ['myWork', uid], queryFn: async () =>
    must(await supabase.from('schedules').select('*, test_cases(key, title)').eq('assignee_id', uid).eq('status', 'confirmed').order('ends_at').limit(10)) as unknown as
      (Schedule & { test_cases: { key: string; title: string } })[] })
  if (!q.data?.length) return null
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">My upcoming tests</h2>
      <Table rows={q.data} rowKey={(s) => s.id} columns={[
        { head: 'Test', cell: (s) => <Link className="text-primary" to={`/p/${s.project_id}/execute`}>{s.test_cases.key} {s.test_cases.title}</Link> },
        { head: 'Due', cell: (s) => fmtDateTime(s.ends_at) }, { head: 'Status', cell: (s) => <Badge value={s.status} /> },
      ]} />
    </section>
  )
}

export function Dashboard() {
  const { projectId, project, role } = useProject()
  const [from, setFrom] = useState(isoDay(new Date(Date.now() - 29 * 86_400_000)))
  const [to, setTo] = useState(isoDay(new Date()))
  const q = useQuery({ queryKey: ['stats', projectId, from, to], queryFn: async () =>
    must(await supabase.rpc('dashboard_stats', { p: projectId || null, from_date: from || null, to_date: to || null })) as Stats })
  const s = q.data
  const executed = s ? s.results.pass + s.results.fail + s.results.blocked + s.results.skipped : 0
  const cards: [string, number | string | null][] = !s ? [] : [
    ...(projectId ? [] : [['Projects', s.projects] as [string, number]]),
    ['Test cases', s.test_cases], ['Test steps', s.scripts], ['Progress', s.test_cases ? `${Math.round((s.executed_cases / s.test_cases) * 100)}%` : '—'],
    ['Scheduled', s.scheduled], ['Missed', s.missed], ['Passed', s.results.pass], ['Failed', s.results.fail], ['Blocked', s.results.blocked],
    ['Open defects', s.open_defects], ['Pending retests', s.pending_retests],
  ]
  return (
    <Page title={project ? `${project.name} reports` : `${greeting()}. Here is where testing stands.`} actions={s && <ExportButtons name="report-summary" rows={cards.map(([metric, value]) => ({ metric, value: value ?? 'not shared' }))} />}>
      <div className="flex flex-wrap items-end gap-3 [&>label]:max-sm:w-full">
        <div className="card flex gap-1 p-1" role="group" aria-label="Date range">
          {[7, 30, 90].map((days) => {
            const start = isoDay(new Date(Date.now() - (days - 1) * 86_400_000))
            const on = from === start && to === isoDay(new Date())
            return <button key={days} type="button" aria-pressed={on} onClick={() => { setFrom(start); setTo(isoDay(new Date())) }}
              className={`rounded-xl px-3 py-1.5 font-semibold ${on ? 'bg-primary text-white' : 'text-slate-500'}`}>{days} days</button>
          })}
        </div>
        <Field label="From"><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      <QueryState q={q}>
        {s && <>
          <section className="card hero flex flex-wrap items-center gap-6 p-6">
            <div className="relative grid place-items-center">
              <Ring percent={s.test_cases ? (s.executed_cases / s.test_cases) * 100 : 0} className="size-32" />
              <span className="absolute text-2xl font-extrabold"><CountUp value={s.test_cases ? `${Math.round((s.executed_cases / s.test_cases) * 100)}%` : '—'} /></span>
            </div>
            <div className="min-w-48 flex-1">
              <p className="text-2xl font-extrabold">{s.results.fail ? `${s.results.fail} failed ${s.results.fail === 1 ? 'run' : 'runs'} to look at` : executed ? 'No failures in this period' : 'Ready when you are'}</p>
              <p className="mt-1 text-white/70">{s.executed_cases} of {s.test_cases} test cases have been run. {executed} runs finished in the selected dates.</p>
              <Link to={projectId ? `/p/${projectId}/traceability` : '/projects'} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lime-400 px-4 py-2 font-bold text-slate-900 transition-transform hover:scale-105">
                {projectId ? 'See what is covered' : 'Open a project'} →
              </Link>
            </div>
          </section>
          <div className="stagger grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            {cards.filter(([k, v]) => v !== null && k !== 'Progress').map(([k, v]) => {
              const [color, path] = TILES[k]
              const body = <><div className="flex items-start justify-between gap-2 text-slate-500">{k}<Doodle name={ICONS[k]} tint={color} className="size-9 text-navy" /></div>
                <div className="text-5xl font-extrabold tracking-tighter"><CountUp value={v!} /></div><Tally value={Number(v)} color={color} /></>
              const to = projectId ? path && `/p/${projectId}/${path}` : '/projects'
              return to ? <Link key={k} to={to} className="card lift p-4">{body}</Link> : <div key={k} className="card lift p-4">{body}</div>
            })}
          </div>
          <p className="text-slate-500">Pass, fail and blocked count runs in the selected dates. Other figures are current.</p>
          {projectId && role && role !== 'viewer' && <ProjectHealth projectId={projectId} />}
          <div className="grid gap-3 lg:grid-cols-2">
            <Chart title="Execution trend" data={s.trend} x="day" bars={[['pass', 'Pass', '#00875a'], ['fail', 'Fail', '#de350b'], ['blocked', 'Blocked', '#ff991f']]} />
            <Chart title="New defects" data={s.defect_trend} x="day" bars={[['opened', 'Opened', '#8b5cf6']]} />
            <Chart title="Module coverage" data={s.coverage} x="module" bars={[['cases', 'Test cases', '#0052cc'], ['executed', 'Executed', '#00875a']]} />
            <Chart title="Tester workload (confirmed hours)" data={s.workload} x="name" bars={[['hours', 'Hours', '#0052cc']]} />
          </div>
        </>}
      </QueryState>
      <MyWork />
    </Page>
  )
}
