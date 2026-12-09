import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Confetti } from '../components/extras'
import { Badge, Button, Field, fmtDateTime, label, Modal, Page, QueryState, Table, useAction } from '../components/ui'
import { check, must, supabase } from '../lib/supabase'
import type { Execution, Step, WorkItem } from '../lib/types'
import { latestResults } from '../lib/coverage'
import { Attachments } from './attachments'
import { useProject, useUserId } from './context'
import { useSchedules } from './schedule'
import { useCases, useLookup } from './tests'

const RESULTS = ['pass', 'fail', 'blocked', 'skipped']

export function ExecuteList() {
  const { projectId, name, is } = useProject()
  const uid = useUserId()
  const navigate = useNavigate()
  const schedules = useSchedules(projectId)
  const cases = useCases(projectId)
  const envs = useLookup<{ id: string; name: string }>('environments', projectId)
  const [env, setEnv] = useState('')
  const [build, setBuild] = useState('')
  const retests = useQuery({ queryKey: ['retests', projectId], queryFn: async () =>
    must(await supabase.from('work_items').select('*').eq('project_id', projectId).eq('type', 'bug').eq('status', 'ready_for_retest')) as WorkItem[] })
  const history = useQuery({ queryKey: ['executions', projectId], queryFn: async () =>
    must(await supabase.from('executions').select('*').eq('project_id', projectId).order('started_at', { ascending: false }).limit(500)) as Execution[] })
  const title = (id: string) => { const c = cases.data?.find((x) => x.id === id); return c ? `${c.key} ${c.title}` : '' }
  const start = useAction(async (v: { caseId: string; sid?: string; defect?: string }) => {
    const id = must(await supabase.rpc('start_execution', { p: projectId, case_id: v.caseId, sid: v.sid ?? null, env: env || null, build_ref: build, defect: v.defect ?? null }))
    navigate(id)
  })
  const mine = (schedules.data ?? []).filter((s) => s.assignee_id === uid && (s.status === 'confirmed' || (s.status === 'missed' && !schedules.data?.some((n) => n.previous_id === s.id))))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  return (
    <Page title="Run tests">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap">
        <Field label="Environment"><select className="input w-full sm:w-52" value={env} onChange={(e) => setEnv(e.target.value)}><option value="">Not specified</option>{envs.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
        <Field label="Build version"><input className="input w-full sm:w-52" value={build} onChange={(e) => setBuild(e.target.value)} /></Field>
      </div>
      {is('admin', 'pm', 'qa_lead', 'tester') && <div className="card p-3"><Field label="Run any test now">
        <select className="input" value="" disabled={start.isPending} onChange={(e) => e.target.value && start.mutate({ caseId: e.target.value })}>
          <option value="">Pick a test case to start…</option>
          {cases.data?.filter((c) => c.status === 'active').map((c) => <option key={c.id} value={c.id}>{c.key} {c.title}</option>)}
        </select></Field></div>}
      <h2 className="font-semibold">My assigned tests</h2>
      <QueryState q={schedules}>
        <Table rows={mine} rowKey={(s) => s.id} empty="You have no pending tests." columns={[
          { head: 'Test', cell: (s) => title(s.test_case_id) }, { head: 'Due', cell: (s) => fmtDateTime(s.ends_at), sort: (s) => s.ends_at },
          { head: 'Status', cell: (s) => <Badge value={s.status} /> },
          { head: 'Actions', cell: (s) => <Button variant="primary" disabled={start.isPending} onClick={() => start.mutate({ caseId: s.test_case_id, sid: s.id })}>{s.defect_id ? 'Start retest' : 'Start'}</Button> },
        ]} />
      </QueryState>
      <h2 className="font-semibold">Retest queue</h2>
      <QueryState q={retests}>
        <Table rows={retests.data ?? []} rowKey={(d) => d.id} empty="No defects are waiting for a retest." columns={[
          { head: 'Defect', cell: (d) => <Link className="text-primary" to={`/p/${projectId}/items/${d.id}`}>{d.key} {d.summary}</Link> },
          { head: 'Severity', cell: (d) => <Badge value={d.severity} /> },
          { head: 'Actions', cell: (d) => d.test_case_id && is('admin', 'pm', 'qa_lead', 'tester')
            ? <Button disabled={start.isPending} onClick={() => start.mutate({ caseId: d.test_case_id!, defect: d.id })}>Retest now</Button>
            : <span className="text-slate-500">Link a test case on the defect first</span> },
        ]} />
      </QueryState>
      <h2 className="font-semibold">Execution history</h2>
      <QueryState q={history}>
        <Table rows={history.data ?? []} rowKey={(r) => r.id} search={(r) => `${title(r.test_case_id)} ${name(r.tester_id)} ${r.build}`} columns={[
          { head: 'Test', cell: (r) => <Link className="text-primary" to={r.id}>{title(r.test_case_id)}</Link> },
          { head: 'Tester', cell: (r) => name(r.tester_id) }, { head: 'Started', cell: (r) => fmtDateTime(r.started_at), sort: (r) => r.started_at },
          { head: 'Result', cell: (r) => <Badge value={r.result} /> }, { head: 'Kind', cell: (r) => (r.retest_of ? 'Retest' : 'Test') },
        ]} />
      </QueryState>
    </Page>
  )
}

type RunStep = Step & { result: string; actual: string }

function Runner({ run, initial }: { run: Execution; initial: RunStep[] }) {
  const { projectId } = useProject()
  const uid = useUserId()
  const [steps, setSteps] = useState(initial)
  const [actual, setActual] = useState('')
  const [note, setNote] = useState('')
  const [severity, setSeverity] = useState('major')
  const [link, setLink] = useState('')
  const editable = !run.completed_at && run.tester_id === uid
  const bugs = useQuery({ queryKey: ['openBugs', projectId], enabled: editable && !run.defect_id, queryFn: async () =>
    must(await supabase.from('work_items').select('id, key, summary').eq('project_id', projectId).eq('type', 'bug').not('status', 'in', '(verified,closed)')) })
  const [current, setCurrent] = useState(0)
  const [bug, setBug] = useState<{ summary: string; actual: string }>()
  const complete = useAction(async (v: { outcome: string; actual?: string; summary?: string }) => {
    const defect = must(await supabase.rpc('complete_execution', {
      eid: run.id, outcome: v.outcome, actual: v.actual ?? actual, note, bug_severity: severity, link_defect: link || null,
      steps: steps.map(({ position, result, actual: a }) => ({ position, result, actual: a })) })) as string | null
    if (v.summary && defect && !link && !run.defect_id) check(await supabase.from('work_items').update({ summary: v.summary }).eq('id', defect))
  }, 'Result saved', () => setBug(undefined))
  const set = (i: number, patch: Partial<RunStep>) => setSteps((all) => all.map((s, j) => (i === j ? { ...s, ...patch } : s)))
  const cases = useCases(projectId)
  const title = cases.data?.find((c) => c.id === run.test_case_id)?.title ?? 'Test'

  const mark = (result: string) => {
    const step = steps[current]
    if (!step) return
    set(current, { result })
    if (result === 'fail') setBug({ summary: `${title}: step ${step.position} failed`.slice(0, 250), actual: step.actual || actual })
    else if (current < steps.length - 1) setCurrent(current + 1)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).matches('input, textarea, select')
      const result = ({ p: 'pass', f: 'fail', b: 'blocked' } as Record<string, string>)[e.key.toLowerCase()]
      if (editable && result && !typing && !bug && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) { e.preventDefault(); mark(result) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return <>
    <div className="space-y-2">
      {editable && <div className="card flex flex-wrap items-center gap-2 border-t-4 border-t-marigold p-3">
        <strong>Step {current + 1} of {steps.length}</strong>
        <Button variant="primary" onClick={() => mark('pass')}>Pass <kbd>P</kbd></Button>
        <Button variant="danger" onClick={() => mark('fail')}>Fail <kbd>F</kbd></Button>
        <Button onClick={() => mark('blocked')}>Blocked <kbd>B</kbd></Button>
        <span className="text-slate-500">Mark each step, then record the overall result below.</span>
      </div>}
      {steps.map((s, i) => (
        <div key={s.position} onClick={() => setCurrent(i)} className={`card grid gap-3 p-3 md:grid-cols-[2fr_2fr_9rem_2fr] ${editable && i === current ? 'ring-2 ring-marigold' : ''}`}>
          <div><span className="text-xs text-slate-500">Step {s.position}</span><p>{s.action}</p></div>
          <div><span className="text-xs text-slate-500">Expected</span><p>{s.expected || '—'}</p></div>
          {editable ? <>
            <select aria-label={`Step ${s.position} result`} className="input self-start" value={s.result} onChange={(e) => set(i, { result: e.target.value })}>
              <option value="not_run">Not run</option>{RESULTS.map((r) => <option key={r} value={r}>{label(r)}</option>)}
            </select>
            <textarea aria-label={`Step ${s.position} actual result`} placeholder="Actual result" rows={2} className="input" value={s.actual} onChange={(e) => set(i, { actual: e.target.value })} />
          </> : <><div><Badge value={s.result} /></div><p>{s.actual}</p></>}
        </div>
      ))}
    </div>
    <div className="card p-3"><Attachments projectId={projectId} executionId={run.id} canAdd={editable} /></div>
    {editable ? (
      <div className="card space-y-3 p-4">
        <Field label="Actual result (required for Fail or Blocked)"><textarea rows={3} className="input" value={actual} onChange={(e) => setActual(e.target.value)} /></Field>
        <Field label="Comments"><textarea rows={2} className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {!run.defect_id && <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Defect severity if it fails"><select className="input" value={severity} onChange={(e) => setSeverity(e.target.value)}>{['minor', 'major', 'critical', 'blocker'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
          <Field label="On failure"><select className="input" value={link} onChange={(e) => setLink(e.target.value)}><option value="">Create a new defect</option>{bugs.data?.map((b) => <option key={b.id} value={b.id}>Link to {b.key} {b.summary}</option>)}</select></Field>
        </div>}
        <div className="flex flex-wrap gap-2">
          {RESULTS.map((r) => <Button key={r} variant={r === 'pass' ? 'primary' : 'secondary'} disabled={complete.isPending} onClick={() => complete.mutate({ outcome: r })}>Finish: {label(r)}</Button>)}
        </div>
        <p className="text-slate-500">A completed run is permanent. Run the test again to record a new result.</p>
      </div>
    ) : (
      <div className="card space-y-1 p-4">
        <p><strong>Actual result:</strong> {run.actual_result || '—'}</p>
        <p><strong>Comments:</strong> {run.comments || '—'}</p>
        {run.defect_id && <p><Link className="text-primary" to={`/p/${projectId}/items/${run.defect_id}`}>View linked defect</Link></p>}
        {run.retest_of && <p><Link className="text-primary" to={`/p/${projectId}/execute/${run.retest_of}`}>Compare with the original failed run</Link></p>}
      </div>
    )}
    {bug && <Modal title="Log this bug" onClose={() => setBug(undefined)}>
      <Field label="Summary"><input className="input" value={bug.summary} onChange={(e) => setBug({ ...bug, summary: e.target.value })} /></Field>
      <Field label="What actually happened?"><textarea autoFocus rows={3} className="input" value={bug.actual} onChange={(e) => setBug({ ...bug, actual: e.target.value })} /></Field>
      {!run.defect_id && <Field label="Severity"><select className="input" value={severity} onChange={(e) => setSeverity(e.target.value)}>{['minor', 'major', 'critical', 'blocker'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>}
      <p className="text-slate-500">Steps and expected results are copied into the bug for you. This also finishes the run as failed.</p>
      <div className="flex justify-end gap-2"><Button onClick={() => setBug(undefined)}>Not yet</Button>
        <Button variant="danger" disabled={!bug.actual.trim() || !bug.summary.trim() || complete.isPending} onClick={() => complete.mutate({ outcome: 'fail', actual: bug.actual, summary: bug.summary })}>{run.defect_id ? 'Record failure' : 'Log bug'}</Button></div>
    </Modal>}
  </>
}

/** Celebrates when every case in a cycle containing this one has a passing latest run. */
function CycleCelebration({ caseId }: { caseId: string }) {
  const { projectId } = useProject()
  const q = useQuery({ queryKey: ['cycleDone', projectId, caseId], queryFn: async () => {
    const members = must(await supabase.from('test_set_cases').select('test_set_id, test_case_id').eq('project_id', projectId))
    const runs = must(await supabase.from('executions').select('test_case_id, result').eq('project_id', projectId).not('completed_at', 'is', null).order('completed_at'))
    const latest = latestResults(runs)
    return members.filter((m) => m.test_case_id === caseId).some((mine) => members.filter((m) => m.test_set_id === mine.test_set_id).every((m) => latest.get(m.test_case_id) === 'pass'))
  } })
  return q.data ? <><Confetti /><p role="status" className="card border-peacock p-3 font-semibold text-green-700">Shubh! Every test in this cycle is passing.</p></> : null
}

export function ExecutionDetail() {
  const { executionId = '' } = useParams()
  const { projectId, name, is } = useProject()
  const cases = useCases(projectId)
  const q = useQuery({ queryKey: ['execution', executionId], queryFn: async () => {
    const run = must(await supabase.from('executions').select('*').eq('id', executionId).single()) as Execution
    const steps = must(await supabase.from('execution_steps').select('*').eq('execution_id', executionId).order('position')) as RunStep[]
    return { run, steps }
  } })
  const billable = useAction(async (approved: boolean) => check(await supabase.rpc('approve_billable', { eid: executionId, approved })), 'Billing flag updated')
  const run = q.data?.run
  const navigate = useNavigate()
  const again = useAction(async () => navigate(`/p/${projectId}/execute/${must(await supabase.rpc('start_execution', { p: projectId, case_id: run!.test_case_id }))}`))
  const c = cases.data?.find((x) => x.id === run?.test_case_id)
  return (
    <QueryState q={q}>
      {run && <Page title={c ? `${c.key} · ${c.title}` : 'Execution'} actions={run.completed_at && <>
        {is('admin', 'pm', 'qa_lead', 'tester') && <Button disabled={again.isPending} onClick={() => again.mutate()}>Run again</Button>}
        {is('admin', 'pm') && <Button onClick={() => billable.mutate(!run.billable_approved)}>{run.billable_approved ? 'Remove billable approval' : 'Approve as billable'}</Button>}</>}>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-slate-500"><Badge value={run.result} /> {name(run.tester_id)} · {fmtDateTime(run.started_at)} · version {run.case_version}{run.build && ` · build ${run.build}`}{run.retest_of && ' · retest'}</p>
        {run.result === 'pass' && <CycleCelebration caseId={run.test_case_id} />}
        <Runner key={`${run.id}-${run.completed_at}`} run={run} initial={q.data!.steps} />
      </Page>}
    </QueryState>
  )
}
