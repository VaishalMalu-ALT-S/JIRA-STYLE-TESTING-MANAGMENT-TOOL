import { useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { descendants, FolderTree, type FolderRow } from './repository'
import { Crud } from '../components/Crud'
import { Badge, Button, ExportButtons, Field, fmtDateTime, label, Modal, Page, QueryState, Table, useAction } from '../components/ui'
import { check, must, supabase } from '../lib/supabase'
import type { Execution, Step, TestCase } from '../lib/types'
import { useProject } from './context'

export const PRIORITIES = ['low', 'medium', 'high', 'critical']
const TYPES = ['functional', 'regression', 'smoke', 'integration', 'performance', 'security', 'usability']

export const useCases = (projectId: string) => useQuery({ queryKey: ['cases', projectId], queryFn: async () =>
  must(await supabase.from('test_cases').select('*').eq('project_id', projectId).order('key')) as TestCase[] })
export const useLookup = <T extends { id: string }>(table: string, projectId: string) => useQuery({ queryKey: [table, { project_id: projectId }], queryFn: async () =>
  must(await supabase.from(table).select('*').eq('project_id', projectId)) as T[] })

type CaseForm = Pick<TestCase, 'title' | 'priority' | 'type' | 'est_minutes' | 'preconditions' | 'required_skill' | 'status'> &
  { module_id: string; requirement_id: string; depends_on: string; tags: string; steps: { action: string; expected: string }[] }

function CaseEditor({ existing, steps, onClose }: { existing?: TestCase; steps: Step[]; onClose: () => void }) {
  const { projectId } = useProject()
  const modules = useLookup<{ id: string; name: string }>('modules', projectId)
  const reqs = useLookup<{ id: string; code: string; title: string }>('requirements', projectId)
  const cases = useCases(projectId)
  const form = useForm<CaseForm>({ defaultValues: {
    title: existing?.title ?? '', priority: existing?.priority ?? 'medium', type: existing?.type ?? 'functional', est_minutes: existing?.est_minutes ?? 30,
    preconditions: existing?.preconditions ?? '', required_skill: existing?.required_skill ?? '', status: existing?.status ?? 'active',
    tags: existing?.tags?.join(', ') ?? '', module_id: existing?.module_id ?? '', requirement_id: existing?.requirement_id ?? '', depends_on: existing?.depends_on ?? '',
    steps: steps.length ? steps.map(({ action, expected }) => ({ action, expected })) : [{ action: '', expected: '' }],
  } })
  const rows = useFieldArray({ control: form.control, name: 'steps' })
  const save = useAction(async (v: CaseForm) => {
    const id = must(await supabase.rpc('save_test_case', { p: projectId, case_id: existing?.id ?? null, payload: v, expected_version: existing?.version ?? null }))
    check(await supabase.rpc('organize_case', { case_id: id, new_module: v.module_id || null, new_tags: v.tags.split(',').map((t) => t.trim()).filter(Boolean) }))
  }, 'Saved. Nice work.', onClose)
  // lookups must be loaded before defaults can be shown in the selects
  if (modules.isPending || reqs.isPending || cases.isPending) return null
  const select = (name: 'module_id' | 'requirement_id' | 'depends_on' | 'priority' | 'type' | 'status', text: string, options: [string, string][], blank?: boolean) => (
    <Field label={text}><select className="input" {...form.register(name)}>{blank && <option value="">None</option>}{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field>
  )
  return (
    <Modal drawer title={existing ? `Edit ${existing.key}` : 'New test case'} onClose={onClose}>
      <form className="space-y-3" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Title *" error={form.formState.errors.title?.message}><input className="input" {...form.register('title', { required: 'Title is required' })} /></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          {select('priority', 'Priority', PRIORITIES.map((p) => [p, label(p)]))}
          {select('type', 'Type', TYPES.map((p) => [p, label(p)]))}
          {select('status', 'Status', ['draft', 'active', 'archived'].map((p) => [p, label(p)]))}
          {select('module_id', 'Folder', (modules.data ?? []).map((m) => [m.id, m.name]), true)}
          {select('requirement_id', 'Requirement', (reqs.data ?? []).map((r) => [r.id, `${r.code} ${r.title}`]), true)}
          {select('depends_on', 'Depends on', (cases.data ?? []).filter((c) => c.id !== existing?.id).map((c) => [c.id, `${c.key} ${c.title}`]), true)}
          <Field label="Estimated minutes"><input type="number" min={1} max={2400} className="input" {...form.register('est_minutes', { valueAsNumber: true })} /></Field>
          <Field label="Tags (comma separated)"><input className="input" {...form.register('tags')} /></Field>
          <Field label="Required skill"><input className="input" {...form.register('required_skill')} /></Field>
        </div>
        <Field label="Preconditions"><textarea rows={2} className="input" {...form.register('preconditions')} /></Field>
        <fieldset className="space-y-2"><legend className="font-medium">Steps</legend>
          {rows.fields.map((f, i) => (
            <div key={f.id} className="flex flex-wrap gap-2 sm:flex-nowrap">
              <span className="w-5 pt-1.5 text-slate-400">{i + 1}</span>
              <textarea aria-label={`Step ${i + 1} action`} placeholder="Action" rows={2} className="input" {...form.register(`steps.${i}.action`, { required: true })} />
              <textarea aria-label={`Step ${i + 1} expected result`} placeholder="Expected result" rows={2} className="input" {...form.register(`steps.${i}.expected`)} />
              <Button variant="ghost" aria-label="Remove step" disabled={rows.fields.length === 1} onClick={() => rows.remove(i)}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          {form.formState.errors.steps && <p className="text-xs text-failure">Every step needs an action.</p>}
          <Button onClick={() => rows.append({ action: '', expected: '' })}><Plus className="size-4" />Add step</Button>
        </fieldset>
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={save.isPending}>Save</Button></div>
      </form>
    </Modal>
  )
}

export function TestCases() {
  const { projectId, is } = useProject()
  const cases = useCases(projectId)
  const modules = useLookup<FolderRow>('modules', projectId)
  const [creating, setCreating] = useState(() => window.location.search.includes('new=1'))
  const [priority, setPriority] = useState('')
  const [moduleId, setModule] = useState('')
  const [status, setStatus] = useState('active')
  const [selected, setSelected] = useState(new Set<string>())
  const canEdit = is('admin', 'pm', 'qa_lead')
  const rows = (cases.data ?? []).filter((c) => (!priority || c.priority === priority) && (!moduleId || (!!c.module_id && descendants(modules.data ?? [], moduleId).has(c.module_id))) && (!status || c.status === status))
  const moduleName = (id: string | null) => modules.data?.find((m) => m.id === id)?.name ?? '—'
  const archive = useAction(async () => {
    for (const c of rows.filter((r) => selected.has(r.id))) {
      const steps = must(await supabase.from('test_steps').select('action, expected').eq('test_case_id', c.id).order('position'))
      check(await supabase.rpc('save_test_case', { p: projectId, case_id: c.id, payload: { ...c, status: 'archived', steps }, expected_version: c.version }))
    }
  }, 'Selected test cases archived', () => setSelected(new Set()))
  const filter = (value: string, set: (v: string) => void, all: string, options: [string, string][]) => (
    <select aria-label={all} className="input w-40" value={value} onChange={(e) => set(e.target.value)}><option value="">{all}</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
  )
  return (
    <Page title="Test repository" actions={<>
      <ExportButtons name="test-cases" rows={rows.map((c) => ({ key: c.key, title: c.title, module: moduleName(c.module_id), priority: c.priority, type: c.type, minutes: c.est_minutes, status: c.status, version: c.version }))} />
      {canEdit && <Link className="card inline-flex items-center gap-1.5 px-3 py-1.5 font-medium" to={`/p/${projectId}/import`}><Upload className="size-4" />Bulk upload</Link>}
      {canEdit && <Button variant="primary" onClick={() => setCreating(true)}><Plus className="size-4" />New test case</Button>}
    </>}>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <FolderTree projectId={projectId} folders={modules.data ?? []} cases={(cases.data ?? []).filter((c) => !status || c.status === status)} selected={moduleId} onSelect={setModule} canEdit={canEdit} />
      <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap gap-2">
        {filter(priority, setPriority, 'All priorities', PRIORITIES.map((p) => [p, label(p)]))}
        {filter(status, setStatus, 'All statuses', ['draft', 'active', 'archived'].map((p) => [p, label(p)]))}
        {canEdit && selected.size > 0 && <Button variant="danger" disabled={archive.isPending} onClick={() => archive.mutate()}>Archive {selected.size} selected</Button>}
      </div>
      <QueryState q={cases}>
        <Table rows={rows} rowKey={(c) => c.id} search={(c) => `${c.key} ${c.title} ${c.tags?.join(' ') ?? ''}`} empty={canEdit ? <>No test cases here yet. Create one, <Link className="text-primary" to={`/p/${projectId}/import`}>bulk upload a file</Link>, or drag some into this folder.</> : 'No test cases here yet.'} selected={selected} onSelect={canEdit ? setSelected : undefined}
          columns={[
            { head: 'Key', cell: (c) => <Link className="text-primary whitespace-nowrap" to={c.id}>{c.key}</Link>, sort: (c) => c.key },
            { head: 'Title', cell: (c) => <div draggable={canEdit} onDragStart={(e) => e.dataTransfer.setData('text/plain', `case:${c.id}`)} className={canEdit ? 'cursor-grab' : ''}>{c.title}
              <div className="flex flex-wrap gap-1">{c.tags?.map((t) => <span key={t} className="rounded bg-rani/10 px-1.5 text-xs text-rani">{t}</span>)}</div></div>, sort: (c) => c.title },
            { head: 'Folder', cell: (c) => moduleName(c.module_id) },
            { head: 'Priority', cell: (c) => <Badge value={c.priority} />, sort: (c) => PRIORITIES.indexOf(c.priority) },
            { head: 'Minutes', cell: (c) => c.est_minutes, sort: (c) => c.est_minutes },
            { head: 'Ver', cell: (c) => c.version },
          ]} />
      </QueryState>
      </div>
      </div>
      <Crud title="Test cycles" table="test_sets" scope={{ project_id: projectId }} canEdit={canEdit} order="name"
        fields={[{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description' }]} />
      <TestSetMembers canEdit={canEdit} />
      {creating && <CaseEditor steps={[]} onClose={() => setCreating(false)} />}
    </Page>
  )
}

function TestSetMembers({ canEdit }: { canEdit: boolean }) {
  const { projectId } = useProject()
  const sets = useLookup<{ id: string; name: string }>('test_sets', projectId)
  const cases = useCases(projectId)
  const [setId, setSet] = useState('')
  if (!sets.data?.length) return null
  const active = sets.data.find((s) => s.id === setId) ?? sets.data[0]
  return (
    <div className="space-y-2">
      <select aria-label="Test set" className="input max-w-xs" value={active.id} onChange={(e) => setSet(e.target.value)}>{sets.data.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <Crud key={active.id} title={`Cases in ${active.name}`} table="test_set_cases" scope={{ project_id: projectId, test_set_id: active.id }} keys={['test_case_id']} canEdit={canEdit} order="test_case_id"
        fields={[{ name: 'test_case_id', label: 'Test case', type: 'select', required: true, options: (cases.data ?? []).map((c) => ({ value: c.id, label: `${c.key} ${c.title}` })) }]} />
    </div>
  )
}

export function TestCaseDetail() {
  const { caseId = '' } = useParams()
  const { projectId, is, name } = useProject()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const q = useQuery({ queryKey: ['case', caseId], queryFn: async () => {
    const [c, steps, versions, runs] = await Promise.all([
      supabase.from('test_cases').select('*').eq('id', caseId).single(),
      supabase.from('test_steps').select('*').eq('test_case_id', caseId).order('position'),
      supabase.from('test_case_versions').select('*').eq('test_case_id', caseId).order('version', { ascending: false }),
      supabase.from('executions').select('*').eq('test_case_id', caseId).order('started_at', { ascending: false }),
    ])
    return { c: must(c) as TestCase, steps: must(steps) as Step[], versions: must(versions), runs: must(runs) as Execution[] }
  } })
  const start = useAction(async () => {
    const id = must(await supabase.rpc('start_execution', { p: projectId, case_id: caseId }))
    navigate(`/p/${projectId}/execute/${id}`)
  })
  const d = q.data
  return (
    <QueryState q={q}>
      {d && <Page title={`${d.c.key} · ${d.c.title}`} actions={<>
        {is('admin', 'pm', 'qa_lead', 'tester') && d.c.status !== 'archived' && <Button onClick={() => start.mutate()} disabled={start.isPending}>Run now</Button>}
        {is('admin', 'pm', 'qa_lead') && <Button variant="primary" onClick={() => setEditing(true)}><Pencil className="size-4" />Edit</Button>}
      </>}>
        <div className="flex flex-wrap gap-2"><Badge value={d.c.priority} /><Badge value={d.c.type} /><Badge value={d.c.status} /><span className="text-slate-500">v{d.c.version} · {d.c.est_minutes} min</span></div>
        {d.c.preconditions && <p className="card p-3"><strong>Preconditions: </strong>{d.c.preconditions}</p>}
        <Table rows={d.steps} rowKey={(s) => String(s.position)} columns={[{ head: '#', cell: (s) => s.position }, { head: 'Action', cell: (s) => s.action }, { head: 'Expected result', cell: (s) => s.expected }]} />
        <h2 className="font-semibold">Execution history</h2>
        <Table rows={d.runs} rowKey={(r) => r.id} empty="Never executed." columns={[
          { head: 'Started', cell: (r) => <Link className="text-primary" to={`/p/${projectId}/execute/${r.id}`}>{fmtDateTime(r.started_at)}</Link> },
          { head: 'Tester', cell: (r) => name(r.tester_id) }, { head: 'Result', cell: (r) => <Badge value={r.result} /> },
          { head: 'Build', cell: (r) => r.build || '—' }, { head: 'Version', cell: (r) => r.case_version },
        ]} />
        <h2 className="font-semibold">Version history</h2>
        <Table rows={d.versions} rowKey={(v) => v.id} columns={[
          { head: 'Version', cell: (v) => v.version }, { head: 'Saved', cell: (v) => fmtDateTime(v.created_at) }, { head: 'By', cell: (v) => name(v.created_by) },
          { head: 'Content', cell: (v) => <details><summary className="cursor-pointer text-primary">View</summary><p className="font-medium">{v.snapshot.title}</p>
            <ol className="list-decimal pl-5">{(v.snapshot.steps ?? []).map((s: Step, i: number) => <li key={i}>{s.action} → {s.expected}</li>)}</ol></details> },
        ]} />
        {editing && <CaseEditor existing={d.c} steps={d.steps} onClose={() => setEditing(false)} />}
      </Page>}
    </QueryState>
  )
}
