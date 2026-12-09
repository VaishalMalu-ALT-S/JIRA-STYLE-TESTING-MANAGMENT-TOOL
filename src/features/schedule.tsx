import dayGridPlugin from '@fullcalendar/daygrid'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import { useQuery } from '@tanstack/react-query'
import { Wand2 } from 'lucide-react'
import { useState } from 'react'
import { FormModal } from '../components/Crud'
import { Badge, Button, Field, fmtDateTime, label, Modal, Page, QueryState, Table, useAction, useToast } from '../components/ui'
import { isoDay, nextDueDate, propose, type Plan } from '../lib/scheduler'
import { check, must, supabase } from '../lib/supabase'
import type { Schedule, WorkItem } from '../lib/types'
import { personName, useProject } from './context'
import { useCases, useLookup } from './tests'

export const useSchedules = (projectId: string) => useQuery({ queryKey: ['schedules', projectId], queryFn: async () =>
  must(await supabase.from('schedules').select('*').eq('project_id', projectId).order('starts_at', { ascending: false }).limit(1000)) as Schedule[] })

const COLORS: Record<string, string> = { proposed: '#d99a32', confirmed: '#2f6fb2', completed: '#16a34a', missed: '#dc2626' }
const local = (d: Date) => `${isoDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

function Generator({ schedules, onClose }: { schedules: Schedule[]; onClose: () => void }) {
  const { projectId, project, members } = useProject()
  const toast = useToast()
  const cases = useCases(projectId)
  const holidays = useLookup<{ id: string; day: string }>('project_holidays', projectId)
  const leaves = useLookup<{ id: string; user_id: string; start_date: string; end_date: string }>('leaves', projectId)
  const sets = useLookup<{ id: string; name: string }>('test_sets', projectId)
  const setCases = useQuery({ queryKey: ['allSetCases', projectId], queryFn: async () => must(await supabase.from('test_set_cases').select('*').eq('project_id', projectId)) })
  const retests = useQuery({ queryKey: ['retests', projectId], queryFn: async () =>
    must(await supabase.from('work_items').select('*').eq('project_id', projectId).eq('type', 'bug').eq('status', 'ready_for_retest')) as WorkItem[] })
  const [from, setFrom] = useState(isoDay(new Date(Date.now() + 86_400_000)))
  const [until, setUntil] = useState(project?.end_date ?? isoDay(new Date(Date.now() + 15 * 86_400_000)))
  const [source, setSource] = useState('unscheduled')
  const [plan, setPlan] = useState<Plan>()
  const caseById = new Map((cases.data ?? []).map((c) => [c.id, c]))
  const testers = members.filter((m) => m.role === 'tester' || m.role === 'qa_lead')
  const ready = ![cases, holidays, leaves, setCases, retests, sets].some((q) => q.isPending)

  function generate() {
    const open = new Set(schedules.filter((s) => s.status === 'proposed' || s.status === 'confirmed').map((s) => s.test_case_id))
    const active = (cases.data ?? []).filter((c) => c.status === 'active')
    const chosen = source === 'retests'
      ? (retests.data ?? []).flatMap((d) => { const c = d.test_case_id ? caseById.get(d.test_case_id) : undefined; return c ? [{ c, defectId: d.id }] : [] })
      : active.filter((c) => source === 'unscheduled' ? !schedules.some((s) => s.test_case_id === c.id && ['proposed', 'confirmed', 'completed'].includes(s.status))
          : setCases.data?.some((x) => x.test_set_id === source && x.test_case_id === c.id)).map((c) => ({ c, defectId: null }))
    const jobs = chosen.filter(({ c }) => !open.has(c.id)).map(({ c, defectId }) => ({
      caseId: c.id, minutes: c.est_minutes, priority: c.priority, skill: c.required_skill || undefined, dependsOn: c.depends_on, defectId }))
    if (!jobs.length) return toast('Nothing to schedule: every matching test already has a plan.', true)
    const start = new Date(Math.max(new Date(`${from}T00:00`).getTime(), Date.now()))
    const projectEnd = project?.end_date && project.end_date < until ? project.end_date : until
    setPlan(propose(jobs,
      testers.map((m) => ({ id: m.user_id, skills: m.skills, leaves: (leaves.data ?? []).filter((l) => l.user_id === m.user_id).map((l) => ({ start: l.start_date, end: l.end_date })) })),
      schedules.filter((s) => s.status === 'confirmed' || s.status === 'proposed').map((s) => ({ assigneeId: s.assignee_id, start: new Date(s.starts_at), end: new Date(s.ends_at) })),
      { from: start, until: new Date(`${projectEnd}T23:59`), workDays: project!.work_days, dayStart: project!.day_start.slice(0, 5), dayEnd: project!.day_end.slice(0, 5), holidays: (holidays.data ?? []).map((h) => h.day) }))
  }
  const save = useAction(async () => check(await supabase.rpc('propose_schedules', { p: projectId, items: plan!.slots.map((s) => ({
    test_case_id: s.caseId, assignee_id: s.assigneeId, starts_at: s.start.toISOString(), ends_at: s.end.toISOString(), defect_id: s.defectId })) })), 'Proposal saved for PM approval', onClose)
  const title = (id: string) => `${caseById.get(id)?.key ?? ''} ${caseById.get(id)?.title ?? ''}`

  return (
    <Modal wide title="Generate schedule proposal" onClose={onClose}>
      {!testers.length && <p role="alert" className="text-failure">Add a tester or QA lead to the project first.</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="From"><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Deadline"><input type="date" className="input" value={until} onChange={(e) => setUntil(e.target.value)} /></Field>
        <Field label="Tests"><select className="input" value={source} onChange={(e) => { setSource(e.target.value); setPlan(undefined) }}>
          <option value="unscheduled">Active, not yet planned or done</option><option value="retests">Defects awaiting retest</option>
          {sets.data?.map((s) => <option key={s.id} value={s.id}>Set: {s.name}</option>)}
        </select></Field>
      </div>
      <Button variant="primary" disabled={!ready || !testers.length} onClick={generate}>Generate</Button>
      {plan && <>
        <p>{testers.map((t) => `${personName(t)} ${plan.utilization[t.user_id] ?? 0}%`).join(' · ')} <span className="text-slate-500">(capacity used)</span></p>
        <Table rows={plan.slots} rowKey={(s) => s.caseId} pageSize={8} columns={[
          { head: 'Test', cell: (s) => title(s.caseId) }, { head: 'Tester', cell: (s) => personName(testers.find((t) => t.user_id === s.assigneeId)) },
          { head: 'Start', cell: (s) => fmtDateTime(s.start.toISOString()) }, { head: 'End', cell: (s) => fmtDateTime(s.end.toISOString()) },
        ]} />
        {plan.unplaced.length > 0 && <ul role="alert" className="list-disc pl-5 text-failure">{plan.unplaced.map((u) => <li key={u.caseId}>{title(u.caseId)}: {u.reason}</li>)}</ul>}
        <Button variant="primary" disabled={!plan.slots.length || save.isPending} onClick={() => save.mutate()}>Save proposal</Button>
      </>}
    </Modal>
  )
}

export function SchedulePage() {
  const { projectId, project, is, name, members } = useProject()
  const q = useSchedules(projectId)
  const cases = useCases(projectId)
  const holidays = useLookup<{ id: string; day: string }>('project_holidays', projectId)
  const [view, setView] = useState<'list' | 'calendar'>('calendar')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState(new Set<string>())
  const [generating, setGenerating] = useState(false)
  const [rescheduling, setRescheduling] = useState<Schedule>()
  const [excusing, setExcusing] = useState<Schedule>()
  const [recurring, setRecurring] = useState(false)
  const all = q.data ?? []
  const rows = all.filter((s) => !status || s.status === status)
  const caseName = (id: string) => { const c = cases.data?.find((x) => x.id === id); return c ? `${c.key} ${c.title}` : '' }
  const decide = useAction(async (approve: boolean) => check(await supabase.rpc('decide_schedules', { ids: [...selected], approve })), 'Schedules updated', () => setSelected(new Set()))
  const assigneeOptions = members.filter((m) => m.role === 'tester' || m.role === 'qa_lead').map((m) => ({ value: m.user_id, label: personName(m) }))
  const replaced = new Set(all.map((s) => s.previous_id))

  return (
    <Page title="Schedule" actions={<>
      <Button onClick={() => setView(view === 'list' ? 'calendar' : 'list')}>{view === 'list' ? 'Calendar view' : 'List view'}</Button>
      {is('admin', 'pm', 'qa_lead') && <Button onClick={() => setRecurring(true)}>Next due date</Button>}
      {is('admin', 'pm', 'qa_lead') && <Button variant="primary" disabled={!q.data} onClick={() => setGenerating(true)}><Wand2 className="size-4" />Generate proposal</Button>}
    </>}>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Status" className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>{['proposed', 'confirmed', 'completed', 'missed', 'excused', 'cancelled', 'superseded'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        {is('admin', 'pm') && selected.size > 0 && <>
          <Button variant="primary" disabled={decide.isPending} onClick={() => decide.mutate(true)}>Approve proposed ({selected.size})</Button>
          <Button disabled={decide.isPending} onClick={() => decide.mutate(false)}>Reject</Button>
        </>}
      </div>
      <QueryState q={q}>
        {view === 'calendar' ? (
          <div className="card overflow-x-auto p-3">
            <FullCalendar plugins={[dayGridPlugin, timeGridPlugin]} initialView={window.innerWidth < 640 ? 'timeGridDay' : 'timeGridWeek'} height="auto" slotMinTime="06:00:00" slotMaxTime="22:00:00" expandRows firstDay={1} nowIndicator allDaySlot={false}
              headerToolbar={{ left: 'prev,next today', center: 'title', right: 'timeGridDay,timeGridWeek,dayGridMonth' }}
              events={rows.filter((s) => COLORS[s.status]).map((s) => ({ id: s.id, title: `${caseName(s.test_case_id)} · ${name(s.assignee_id)} (${s.status})`, start: s.starts_at, end: s.ends_at, color: COLORS[s.status] }))} />
          </div>
        ) : (
          <Table rows={rows} rowKey={(s) => s.id} search={(s) => `${caseName(s.test_case_id)} ${name(s.assignee_id)}`} selected={selected} onSelect={is('admin', 'pm') ? setSelected : undefined}
            empty="No schedules. Generate a proposal to get started."
            columns={[
              { head: 'Test', cell: (s) => <>{caseName(s.test_case_id)}{s.defect_id && <span className="ml-1 text-xs text-indigo">retest</span>}</> },
              { head: 'Tester', cell: (s) => name(s.assignee_id), sort: (s) => name(s.assignee_id) },
              { head: 'Start', cell: (s) => fmtDateTime(s.starts_at), sort: (s) => s.starts_at },
              { head: 'End', cell: (s) => fmtDateTime(s.ends_at), sort: (s) => s.ends_at },
              { head: 'Status', cell: (s) => <Badge value={s.status} /> },
              { head: 'Rev', cell: (s) => <span title={s.reason}>{s.revision}{s.reason && ' *'}</span> },
              { head: 'Actions', cell: (s) => is('admin', 'pm') && ['proposed', 'confirmed', 'missed'].includes(s.status) && !replaced.has(s.id) && <div className="flex gap-1">
                <Button onClick={() => setRescheduling(s)}>Reschedule</Button>{s.status !== 'proposed' && <Button onClick={() => setExcusing(s)}>Excuse</Button>}</div> },
            ]} />
        )}
      </QueryState>
      {generating && <Generator schedules={all} onClose={() => setGenerating(false)} />}
      {rescheduling && <FormModal title="Reschedule" onClose={() => setRescheduling(undefined)} success="Rescheduled"
        initial={{ start: local(new Date(rescheduling.starts_at)), end: local(new Date(rescheduling.ends_at)), assignee: rescheduling.assignee_id }}
        fields={[
          { name: 'start', label: 'Start', type: 'datetime-local', required: true }, { name: 'end', label: 'End', type: 'datetime-local', required: true },
          { name: 'assignee', label: 'Tester', type: 'select', required: true, options: assigneeOptions },
          { name: 'why', label: 'Reason', type: 'textarea', required: true }, { name: 'override', label: 'Override conflict and leave checks', type: 'checkbox' },
        ]}
        submit={async (v) => {
          const start = new Date(String(v.start)), end = new Date(String(v.end))
          if (Number.isNaN(+start) || Number.isNaN(+end)) throw new Error('Choose a start and end time')
          check(await supabase.rpc('reschedule', { sid: rescheduling.id, new_start: start.toISOString(), new_end: end.toISOString(), new_assignee: v.assignee, why: v.why, override: v.override }))
        }} />}
      {excusing && <FormModal title="Approve an exception" onClose={() => setExcusing(undefined)} fields={[{ name: 'why', label: 'Reason', type: 'textarea', required: true }]}
        submit={async (v) => check(await supabase.rpc('excuse_schedule', { sid: excusing.id, why: v.why }))} />}
      {recurring && <NextDue workDays={project?.work_days ?? []} holidays={(holidays.data ?? []).map((h) => h.day)} onClose={() => setRecurring(false)} />}
    </Page>
  )
}

function NextDue({ workDays, holidays, onClose }: { workDays: number[]; holidays: string[]; onClose: () => void }) {
  const [last, setLast] = useState(isoDay(new Date()))
  const [every, setEvery] = useState(30)
  const due = last && every > 0 ? nextDueDate(new Date(`${last}T00:00`), every, workDays, holidays) : null
  return (
    <Modal title="Next due date" onClose={onClose}>
      <Field label="Last run"><input type="date" className="input" value={last} onChange={(e) => setLast(e.target.value)} /></Field>
      <Field label="Repeat every (days)"><input type="number" min={1} className="input" value={every} onChange={(e) => setEvery(Number(e.target.value))} /></Field>
      <p>Next due: <strong>{due?.toDateString() ?? '—'}</strong> (skips non-working days and holidays)</p>
    </Modal>
  )
}
