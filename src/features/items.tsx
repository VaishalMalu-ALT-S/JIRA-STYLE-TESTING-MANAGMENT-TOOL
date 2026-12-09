import { useQuery } from '@tanstack/react-query'
import { LayoutList, Pencil, Plus, SquareKanban } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { FormModal, type FieldDef } from '../components/Crud'
import { Badge, Button, ExportButtons, fmtDateTime, label, Page, QueryState, Table, useAction } from '../components/ui'
import { check, must, supabase } from '../lib/supabase'
import type { Execution, WorkItem } from '../lib/types'
import { Avatar } from '../components/extras'
import { Attachments } from './attachments'
import { personName, useProject } from './context'
import { PRIORITIES, useCases } from './tests'

const TYPES = ['epic', 'task', 'bug', 'test', 'improvement', 'subtask']
const FLOW = { work: ['todo', 'ready_for_qa', 'in_testing', 'bug_found', 'done'], defect: ['open', 'analysis', 'fix_in_progress', 'ready_for_retest', 'reopened', 'verified', 'closed'] }
const opts = (xs: string[]) => xs.map((v) => ({ value: v, label: label(v) }))
const classOf = (i: { type: string }) => (i.type === 'bug' ? 'defect' : 'work')

const useItems = (projectId: string) => useQuery({ queryKey: ['items', projectId], queryFn: async () =>
  must(await supabase.from('work_items').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(1000)) as WorkItem[] })

function useItemFields(items: WorkItem[], self?: WorkItem): FieldDef[] {
  const { members, projectId, is } = useProject()
  const cases = useCases(projectId)
  const bug: FieldDef[] = [
    { name: 'severity', label: 'Severity', type: 'select', required: true, options: opts(['minor', 'major', 'critical', 'blocker']) },
    { name: 'steps_to_reproduce', label: 'Steps to reproduce', type: 'textarea' }, { name: 'expected_result', label: 'Expected result', type: 'textarea' },
    { name: 'actual_result', label: 'Actual result', type: 'textarea' },
    ...(self ? [{ name: 'root_cause', label: 'Root cause', type: 'textarea' as const }, { name: 'corrective_action', label: 'Corrective action', type: 'textarea' as const }] : []),
  ]
  return [
    ...(!self ? [{ name: 'type', label: 'Type', type: 'select' as const, required: true, options: opts(TYPES) }] : []),
    { name: 'summary', label: 'Summary', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'priority', label: 'Priority', type: 'select', required: true, options: opts(PRIORITIES) },
    { name: 'assignee_id', label: 'Assignee', type: 'select', options: members.filter((m) => m.role !== 'viewer').map((m) => ({ value: m.user_id, label: personName(m) })) },
    { name: 'due_date', label: 'Due date', type: 'date' }, { name: 'labels', label: 'Labels (comma separated)', type: 'tags' },
    { name: 'parent_id', label: 'Parent', type: 'select', options: items.filter((i) => i.id !== self?.id).map((i) => ({ value: i.id, label: `${i.key} ${i.summary}` })) },
    { name: 'test_case_id', label: 'Linked test case', type: 'select', options: (cases.data ?? []).map((c) => ({ value: c.id, label: `${c.key} ${c.title}` })) },
    ...(!self || self.type === 'bug' ? bug.filter((f) => f.name !== 'severity' || !self || is('admin', 'pm', 'qa_lead')) : []),
  ]
}

type Filters = { text: string; type: string; priority: string; assignee: string; label: string }
const NONE: Filters = { text: '', type: '', priority: '', assignee: '', label: '' }

export function ItemsPage() {
  const { projectId, is, role, name, members } = useProject()
  const q = useItems(projectId)
  const [view, setView] = useState<'board' | 'list'>('board')
  const [params, setParams] = useSearchParams()
  const board: 'work' | 'defect' = params.get('view') === 'defect' ? 'defect' : 'work'
  const setBoard = (b: 'work' | 'defect') => setParams(b === 'defect' ? { view: b } : {}, { replace: true })
  const [filters, setFilters] = useState(NONE)
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState(new Set<string>())
  const all = q.data ?? []
  const fields = useItemFields(all)
  const staff = !!role && role !== 'viewer'
  const rows = all.filter((i) => (!filters.text || `${i.key} ${i.summary}`.toLowerCase().includes(filters.text.toLowerCase()))
    && (!filters.type || i.type === filters.type) && (!filters.priority || i.priority === filters.priority)
    && (!filters.assignee || i.assignee_id === filters.assignee) && (!filters.label || i.labels.includes(filters.label)))
  const saved = useQuery({ queryKey: ['filters', projectId], queryFn: async () => must(await supabase.from('saved_filters').select('*').eq('project_id', projectId).order('name')) })
  const [savingFilter, setSavingFilter] = useState(false)
  const [quick, setQuick] = useState<WorkItem>()
  const cases = useCases(projectId)
  const flow = useQuery({ queryKey: ['transitions', projectId], queryFn: async () => must(await supabase.from('workflow_transitions').select('*').eq('project_id', projectId)) })
  const move = useAction(async (v: { id: string; status: string }) => check(await supabase.from('work_items').update({ status: v.status }).eq('id', v.id)))
  const bulk = useAction(async (patch: Partial<WorkItem>) => check(await supabase.from('work_items').update(patch).in('id', [...selected])), 'Items updated', () => setSelected(new Set()))
  const select = (value: string, set: (v: string) => void, all_: string, options: { value: string; label: string }[]) => (
    <select aria-label={all_} className="input w-36" value={value} onChange={(e) => set(e.target.value)}><option value="">{all_}</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
  )
  const people = members.map((m) => ({ value: m.user_id, label: personName(m) }))

  return (
    <Page title={board === 'defect' ? 'Defects' : 'QA board'} actions={<>
      <Button onClick={() => setView(view === 'board' ? 'list' : 'board')}>{view === 'board' ? <><LayoutList className="size-4" />List</> : <><SquareKanban className="size-4" />Board</>}</Button>
      <ExportButtons name="work-items" rows={rows.map((i) => ({ key: i.key, type: i.type, summary: i.summary, status: i.status, priority: i.priority, severity: i.type === 'bug' ? i.severity : '', assignee: name(i.assignee_id), due: i.due_date ?? '', labels: i.labels.join(' ') }))} />
      {staff && <Button variant="primary" onClick={() => setCreating(true)}><Plus className="size-4" />Create</Button>}
    </>}>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Filter text" className="input w-44" placeholder="Filter…" value={filters.text} onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
        {select(filters.type, (type) => setFilters({ ...filters, type }), 'All types', opts(TYPES))}
        {select(filters.priority, (priority) => setFilters({ ...filters, priority }), 'All priorities', opts(PRIORITIES))}
        {staff && select(filters.assignee, (assignee) => setFilters({ ...filters, assignee }), 'Anyone', people)}
        {select(filters.label, (l) => setFilters({ ...filters, label: l }), 'All labels', [...new Set(all.flatMap((i) => i.labels))].map((v) => ({ value: v, label: v })))}
        {!!saved.data?.length && select('', (id) => setFilters({ ...NONE, ...saved.data!.find((f) => f.id === id)?.query }), 'Saved filters', saved.data.map((f) => ({ value: f.id, label: f.name })))}
        <Button variant="ghost" onClick={() => setFilters(NONE)}>Clear</Button>
        <Button variant="ghost" onClick={() => setSavingFilter(true)}>Save filter</Button>
      </div>
      <QueryState q={q}>
        {view === 'board' ? <>
          <div className="flex gap-1">{(['work', 'defect'] as const).map((b) => <Button key={b} variant={board === b ? 'primary' : 'secondary'} onClick={() => setBoard(b)}>{b === 'defect' ? 'Bugs' : 'QA board'}</Button>)}</div>
          <div className="flex snap-x gap-3 overflow-x-auto pb-2">
            {FLOW[board].map((status) => {
              const column = rows.filter((i) => classOf(i) === board && i.status === status)
              return (
                <section key={status} aria-label={label(status)} className="board-col w-[80vw] shrink-0 snap-start rounded-2xl p-2.5 sm:w-64 xl:min-w-56 xl:flex-1"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { const id = e.dataTransfer.getData('text/plain'); if (id && !column.some((i) => i.id === id)) move.mutate({ id, status }) }}>
                  <h2 className="mb-2.5 px-1 text-xs font-bold tracking-wide text-slate-600 uppercase">{label(status)} · {column.length}</h2>
                  <div className="space-y-2">
                    {column.map((i) => (
                      <article key={i.id} draggable={staff} onDragStart={(e) => e.dataTransfer.setData('text/plain', i.id)} className="card lift p-3">
                        <Link to={i.id} className="block font-medium hover:text-primary">{i.summary}</Link>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">{i.key}<Badge value={i.type === 'bug' ? i.severity : i.priority} />
                          {i.test_case_id && <Link to={`/p/${projectId}/tests/${i.test_case_id}`} className="text-primary">{cases.data?.find((c) => c.id === i.test_case_id)?.key}</Link>}
                          <span className="ml-auto flex items-center gap-1">{staff && <button type="button" aria-label={`Quick edit ${i.key}`} onClick={() => setQuick(i)}><Pencil className="size-3.5" /></button>}<Avatar name={name(i.assignee_id)} /></span></div>
                        {staff && <select aria-label={`Move ${i.key}`} className="input move-menu mt-2 text-xs" value="" onChange={(e) => e.target.value && move.mutate({ id: i.id, status: e.target.value })}>
                          <option value="">Move to…</option>
                          {flow.data?.filter((t) => t.item_class === board && t.from_status === status && !(board === 'defect' && (status === 'ready_for_retest' || t.to_status === 'verified')))
                            .map((t) => <option key={t.id} value={t.to_status}>{label(t.to_status)}</option>)}
                        </select>}
                      </article>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        </> : <>
          {staff && selected.size > 0 && <div className="flex flex-wrap items-center gap-2">
            <strong>{selected.size} selected</strong>
            {select('', (v) => v && bulk.mutate({ assignee_id: v }), 'Assign to…', people)}
            {select('', (v) => v && bulk.mutate({ priority: v }), 'Set priority…', opts(PRIORITIES))}
          </div>}
          <Table rows={rows} rowKey={(i) => i.id} selected={selected} onSelect={staff ? setSelected : undefined} columns={[
            { head: 'Key', cell: (i) => <Link className="text-primary whitespace-nowrap" to={i.id}>{i.key}</Link>, sort: (i) => i.key },
            { head: 'Type', cell: (i) => label(i.type), sort: (i) => i.type }, { head: 'Summary', cell: (i) => i.summary, sort: (i) => i.summary },
            { head: 'Status', cell: (i) => <Badge value={i.status} /> }, { head: 'Priority', cell: (i) => <Badge value={i.priority} />, sort: (i) => PRIORITIES.indexOf(i.priority) },
            { head: 'Assignee', cell: (i) => name(i.assignee_id) }, { head: 'Due', cell: (i) => i.due_date ?? '—', sort: (i) => i.due_date ?? '' },
          ]} />
        </>}
      </QueryState>
      {creating && <FormModal title="Create work item" fields={fields} initial={{ type: is('tester') ? 'bug' : 'task', priority: 'medium', severity: 'major' }} onClose={() => setCreating(false)}
        submit={async (v) => check(await supabase.from('work_items').insert({ ...v, severity: v.severity || 'major', project_id: projectId }))} />}
      {quick && <FormModal title={`Quick edit ${quick.key}`} initial={quick as unknown as Record<string, unknown>} onClose={() => setQuick(undefined)}
        fields={fields.filter((f) => ['summary', 'priority', 'assignee_id', 'due_date'].includes(f.name))}
        submit={async (v) => check(await supabase.from('work_items').update(v).eq('id', quick.id))} />}
      {savingFilter && <FormModal title="Save current filter" fields={[{ name: 'name', label: 'Name', required: true }]} onClose={() => setSavingFilter(false)}
        submit={async (v) => check(await supabase.from('saved_filters').insert({ project_id: projectId, name: v.name, query: filters }))} />}
    </Page>
  )
}

export function ItemDetail() {
  const { itemId = '' } = useParams()
  const { projectId, role, name } = useProject()
  const items = useItems(projectId)
  const item = items.data?.find((i) => i.id === itemId)
  const fields = useItemFields(items.data ?? [], item)
  const staff = !!role && role !== 'viewer'
  const [editing, setEditing] = useState(false)
  const q = useQuery({ queryKey: ['itemDetail', itemId], enabled: staff, queryFn: async () => {
    const [comments, runs, links, transitions, history] = await Promise.all([
      supabase.from('comments').select('*').eq('work_item_id', itemId).order('created_at'),
      supabase.from('executions').select('*').eq('defect_id', itemId).order('started_at'),
      supabase.from('work_item_links').select('*').or(`source_id.eq.${itemId},target_id.eq.${itemId}`),
      supabase.from('workflow_transitions').select('*').eq('project_id', projectId),
      supabase.from('audit_logs').select('*').eq('entity', 'work_items').eq('entity_id', itemId).order('id'),
    ])
    return { comments: must(comments), runs: must(runs) as Execution[], links: must(links), transitions: must(transitions), history: must(history) }
  } })
  const move = useAction(async (status: string) => check(await supabase.from('work_items').update({ status }).eq('id', itemId)), 'Status updated')
  const comment = useAction(async (body: string) => check(await supabase.from('comments').insert({ project_id: projectId, work_item_id: itemId, body })))
  const linkTo = useAction(async (target: string) => check(await supabase.from('work_item_links').insert({ project_id: projectId, source_id: itemId, target_id: target })), 'Linked')
  const addComment = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const body = String(new FormData(form).get('body')).trim()
    if (body) comment.mutate(body, { onSuccess: () => form.reset() })
  }
  if (items.isPending || !item) return <QueryState q={items}><p>Work item not found, or you do not have access to it.</p></QueryState>
  const next = q.data?.transitions.filter((t) => t.item_class === classOf(item) && t.from_status === item.status
    && !(item.type === 'bug' && (item.status === 'ready_for_retest' || t.to_status === 'verified'))) ?? []
  const related = [...items.data!.filter((i) => i.parent_id === item.id || i.id === item.parent_id || q.data?.links.some((l) => (l.source_id === i.id || l.target_id === i.id) && i.id !== item.id))]
  const sections: [string, string][] = [['Description', item.description], ['Steps to reproduce', item.steps_to_reproduce], ['Expected result', item.expected_result],
    ['Actual result', item.actual_result], ['Root cause', item.root_cause], ['Corrective action', item.corrective_action]]

  return (
    <Page title={`${item.key} · ${item.summary}`} actions={staff && <Button variant="primary" onClick={() => setEditing(true)}><Pencil className="size-4" />Edit</Button>}>
      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0 space-y-4">
          <div className="card space-y-3 p-4">
            {sections.filter(([, v]) => v).map(([h, v]) => <div key={h}><h3 className="font-semibold">{h}</h3><p className="whitespace-pre-wrap">{v}</p></div>)}
            {sections.every(([, v]) => !v) && <p className="text-slate-500">No description.</p>}
          </div>
          {staff && <QueryState q={q}>
            <div className="card p-4"><Attachments projectId={projectId} workItemId={item.id} canAdd /></div>
            {item.type === 'bug' && <>
              <h3 className="font-semibold">Execution history (original and retests)</h3>
              <Table rows={q.data?.runs ?? []} rowKey={(r) => r.id} empty="No linked executions." columns={[
                { head: 'Run', cell: (r) => <Link className="text-primary" to={`/p/${projectId}/execute/${r.id}`}>{fmtDateTime(r.started_at)}</Link> },
                { head: 'Kind', cell: (r) => (r.retest_of ? 'Retest' : 'Original') }, { head: 'Result', cell: (r) => <Badge value={r.result} /> },
                { head: 'Actual result', cell: (r) => r.actual_result || '—' }, { head: 'Tester', cell: (r) => name(r.tester_id) },
              ]} />
            </>}
            <div className="card space-y-3 p-4">
              <h3 className="font-semibold">Comments</h3>
              {q.data?.comments.map((c) => <div key={c.id}><p className="text-xs text-slate-500">{name(c.author_id)} · {fmtDateTime(c.created_at)}</p><p className="whitespace-pre-wrap">{c.body}</p></div>)}
              <form onSubmit={addComment} className="space-y-2"><textarea name="body" aria-label="New comment" className="input" rows={2} maxLength={5000} required />
                <Button type="submit" disabled={comment.isPending}>Add comment</Button></form>
            </div>
            {!!q.data?.history.length && <div className="card p-4"><h3 className="font-semibold">Activity</h3>
              <ul className="space-y-1">{q.data.history.map((a) => {
                const changed = a.old_values ? Object.keys(a.new_values ?? {}).filter((k) => k !== 'updated_at' && JSON.stringify(a.new_values[k]) !== JSON.stringify(a.old_values[k])) : []
                return <li key={a.id} className="text-slate-600">{fmtDateTime(a.created_at)} · {name(a.actor_id)} {a.action === 'insert' ? 'created this item' : `changed ${changed.map((k) => k === 'status' ? `status to ${label(a.new_values.status)}` : label(k).toLowerCase()).join(', ')}`}</li>
              })}</ul></div>}
          </QueryState>}
        </div>
        <aside className="card h-fit space-y-3 p-4">
          <div><Badge value={item.status} /></div>
          {next.length > 0 && <div className="flex flex-wrap gap-1">{next.map((t) => <Button key={t.id} disabled={move.isPending} onClick={() => move.mutate(t.to_status)}>Move to {label(t.to_status)}</Button>)}</div>}
          {item.type === 'bug' && item.status === 'ready_for_retest' && <p className="text-slate-500">Verify by running a retest from <Link className="text-primary" to={`/p/${projectId}/execute`}>Test Execution</Link>.</p>}
          <dl className="grid grid-cols-[6rem_1fr] gap-1.5">
            {([['Type', label(item.type)], ['Priority', label(item.priority)], ...(item.type === 'bug' ? [['Severity', label(item.severity)]] : []),
              ['Assignee', name(item.assignee_id)], ['Reporter', name(item.reporter_id)], ['Due', item.due_date ?? '—'], ['Labels', item.labels.join(', ') || '—']] as [string, string][])
              .map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {staff && item.test_case_id && <Link className="block text-primary" to={`/p/${projectId}/tests/${item.test_case_id}`}>Linked test case</Link>}
          {staff && <div className="space-y-1"><h3 className="font-semibold">Related items</h3>
            {related.map((i) => <Link key={i.id} className="block text-primary" to={`/p/${projectId}/items/${i.id}`}>{i.key} {i.summary}</Link>)}
            <select aria-label="Link another item" className="input" value="" onChange={(e) => e.target.value && linkTo.mutate(e.target.value)}>
              <option value="">Link another item…</option>{items.data!.filter((i) => i.id !== item.id && !related.includes(i)).map((i) => <option key={i.id} value={i.id}>{i.key} {i.summary}</option>)}
            </select></div>}
        </aside>
      </div>
      {editing && <FormModal title={`Edit ${item.key}`} fields={fields} initial={item as unknown as Record<string, unknown>} onClose={() => setEditing(false)}
        submit={async (v) => {
          // optimistic concurrency: refuse to overwrite someone else's newer change
          const updated = must(await supabase.from('work_items').update(v).eq('id', item.id).eq('updated_at', item.updated_at).select('id'))
          if (!updated.length) throw new Error('This item was changed by someone else. Close, reload and try again.')
        }} />}
    </Page>
  )
}
