import { useQuery } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Crud, FormModal } from '../components/Crud'
import { Badge, Button, ExportButtons, fmtDateTime, label, Page, QueryState, Table, useAction } from '../components/ui'
import { check, must, supabase } from '../lib/supabase'
import { personName, useProject } from './context'
import { PROJECT_FIELDS } from './org'
import { useLookup } from './tests'

export function SettingsPage() {
  const { projectId, project, is, role, members } = useProject()
  const manage = is('admin', 'pm')
  const lead = is('admin', 'pm', 'qa_lead')
  const [editing, setEditing] = useState(false)
  const modules = useLookup<{ id: string; name: string }>('modules', projectId)
  const orgPeople = useQuery({ queryKey: ['orgPeople', project?.org_id], enabled: !!project && manage, queryFn: async () =>
    must(await supabase.from('organization_members').select('user_id, profiles(full_name, email)').eq('org_id', project!.org_id).eq('status', 'active')) as unknown as
      { user_id: string; profiles: { full_name: string; email: string } }[] })
  const scope = { project_id: projectId }
  const people = (orgPeople.data ?? members).map((m) => ({ value: m.user_id, label: m.profiles.full_name || m.profiles.email }))
  const roles = (is('admin') ? ['admin'] : []).concat('pm', 'qa_lead', 'tester', 'developer', 'viewer').map((v) => ({ value: v, label: v === 'viewer' ? 'Client / viewer' : label(v) }))
  if (!project) return null
  return (
    <Page title="Project settings" actions={manage && <Button variant="primary" onClick={() => setEditing(true)}><Pencil className="size-4" />Edit project</Button>}>
      <div className="card grid gap-2 p-4 sm:grid-cols-2">
        <p><strong>Status:</strong> <Badge value={project.status} /></p>
        <p><strong>Dates:</strong> {project.start_date ?? '—'} to {project.end_date ?? '—'}</p>
        <p><strong>Working hours:</strong> {project.day_start.slice(0, 5)}–{project.day_end.slice(0, 5)}</p>
        <p><strong>Clients see defects:</strong> {project.client_sees_defects ? 'Yes' : 'No'}</p>
        <p className="sm:col-span-2"><strong>Scope:</strong> {project.scope || '—'}</p>
      </div>
      <Crud title="Members" table="project_members" scope={scope} keys={['user_id']} canEdit={manage} order="role" fields={[
        { name: 'user_id', label: 'Person', type: 'select', required: true, options: people },
        { name: 'role', label: 'Role', type: 'select', required: true, options: roles }, { name: 'skills', label: 'Skills', type: 'tags' },
      ]} />
      <Crud title="Modules" table="modules" scope={scope} canEdit={lead} order="name" fields={[{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description' }]} />
      <Crud title="Requirements" table="requirements" scope={scope} canEdit={lead} order="code" fields={[
        { name: 'code', label: 'Code', required: true }, { name: 'title', label: 'Title', required: true },
        { name: 'module_id', label: 'Module', type: 'select', options: (modules.data ?? []).map((m) => ({ value: m.id, label: m.name })) },
        { name: 'description', label: 'Description', type: 'textarea' },
      ]} />
      <Crud title="Environments" table="environments" scope={scope} canEdit={lead} order="name" fields={[{ name: 'name', label: 'Name', required: true }, { name: 'url', label: 'URL' }]} />
      <Crud title="Holidays" table="project_holidays" scope={scope} canEdit={manage} order="day" fields={[{ name: 'day', label: 'Date', type: 'date', required: true }, { name: 'name', label: 'Name', required: true }]} />
      {role !== 'viewer' && <Crud title="Tester leave" table="leaves" scope={scope} canEdit={lead} order="start_date" fields={[
        { name: 'user_id', label: 'Person', type: 'select', required: true, options: members.map((m) => ({ value: m.user_id, label: personName(m) })) },
        { name: 'start_date', label: 'From', type: 'date', required: true }, { name: 'end_date', label: 'To', type: 'date', required: true }, { name: 'note', label: 'Note' },
      ]} />}
      <Crud title="Workflow transitions" table="workflow_transitions" scope={scope} canEdit={manage} order="item_class" fields={[
        { name: 'item_class', label: 'Applies to', type: 'select', required: true, options: [{ value: 'work', label: 'Work items' }, { value: 'defect', label: 'Defects' }] },
        ...(['from_status', 'to_status'] as const).map((n) => ({ name: n, label: n === 'from_status' ? 'From' : 'To', type: 'select' as const, required: true,
          options: ['todo', 'ready_for_qa', 'in_testing', 'bug_found', 'done', 'in_progress', 'open', 'analysis', 'fix_in_progress', 'ready_for_retest', 'verified', 'reopened', 'closed'].map((v) => ({ value: v, label: label(v) })) })),
      ]} />
      {editing && <FormModal title="Edit project" fields={PROJECT_FIELDS} initial={project as unknown as Record<string, unknown>} onClose={() => setEditing(false)}
        submit={async (v) => check(await supabase.from('projects').update(v).eq('id', projectId))} />}
    </Page>
  )
}

interface Calc { id: string; month: string; metrics: Record<string, number>; amount: number | null; status: string }

export function BillingPage() {
  const { projectId, is } = useProject()
  const manage = is('admin', 'pm')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const q = useQuery({ queryKey: ['calcs', projectId], queryFn: async () => must(await supabase.from('monthly_calculations').select('*').eq('project_id', projectId).order('month', { ascending: false })) as Calc[] })
  const imports = useQuery({ queryKey: ['imports', projectId], enabled: manage, queryFn: async () => must(await supabase.from('import_batches').select('*').eq('project_id', projectId)) })
  const calculate = useAction(async () => check(await supabase.rpc('calculate_month', { p: projectId, m: `${month}-01` })), 'Calculated')
  const status = useAction(async (v: { id: string; s: string }) => check(await supabase.rpc('set_month_status', { cid: v.id, new_status: v.s })), 'Status updated')
  const sum = (k: string) => (imports.data ?? []).reduce((n, b) => n + (b[k] as number), 0)
  return (
    <Page title="Billing and monthly calculations" actions={<ExportButtons name="monthly-calculations" rows={(q.data ?? []).map((c) => ({ month: c.month.slice(0, 7), ...c.metrics, amount: c.amount ?? '', status: c.status }))} />}>
      {manage && <>
        <Crud title="Billing rules (amount = activity count × rate)" table="billing_rules" scope={{ project_id: projectId }} canEdit order="activity" fields={[
          { name: 'activity', label: 'Activity', type: 'select', required: true, options: ['execution', 'failure', 'retest', 'effort_hour', 'billable_execution'].map((v) => ({ value: v, label: label(v) })) },
          { name: 'rate', label: 'Rate', type: 'number', required: true }, { name: 'currency', label: 'Currency', required: true },
        ]} />
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Month" type="month" className="input w-44" value={month} onChange={(e) => setMonth(e.target.value)} />
          <Button variant="primary" disabled={!month || calculate.isPending} onClick={() => calculate.mutate()}>Calculate month</Button>
          <span className="text-slate-500">Without rules, activity is counted and the amount stays empty. Confirm the formula with the business before use.</span>
        </div>
      </>}
      <QueryState q={q}>
        <Table rows={q.data ?? []} rowKey={(c) => c.id} empty={manage ? 'No months calculated yet.' : 'No approved reports yet.'} columns={[
          { head: 'Month', cell: (c) => c.month.slice(0, 7) }, { head: 'Executions', cell: (c) => c.metrics.execution }, { head: 'Failures', cell: (c) => c.metrics.failure },
          { head: 'Retests', cell: (c) => c.metrics.retest }, { head: 'Billable', cell: (c) => c.metrics.billable_execution }, { head: 'Effort (h)', cell: (c) => c.metrics.effort_hour },
          { head: 'Amount', cell: (c) => c.amount ?? '—' }, { head: 'Status', cell: (c) => <Badge value={c.status} /> },
          { head: 'Actions', cell: (c) => manage && c.status !== 'paid' && <Button onClick={() => status.mutate({ id: c.id, s: c.status === 'draft' ? 'approved' : 'paid' })}>{c.status === 'draft' ? 'Approve' : 'Mark paid'}</Button> },
        ]} />
      </QueryState>
      {manage && !!imports.data?.length && <div className="card p-4">
        <h2 className="font-semibold">Import efficiency</h2>
        <p>{imports.data.length} imports processed {sum('total')} test cases in {(sum('duration_ms') / 1000).toFixed(1)} s: {sum('created')} created, {sum('updated')} updated, {sum('skipped')} skipped, {sum('failed')} failed
          {sum('total') > 0 && ` (${Math.round(((sum('created') + sum('updated')) / sum('total')) * 100)}% success)`}.</p>
      </div>}
    </Page>
  )
}

export function ActivityPage() {
  const { projectId, name } = useProject()
  const q = useQuery({ queryKey: ['audit', projectId], queryFn: async () => must(await supabase.from('audit_logs').select('*').eq('project_id', projectId).order('id', { ascending: false }).limit(500)) })
  return (
    <Page title="Activity and audit log" actions={<ExportButtons name="audit-log" rows={(q.data ?? []).map((a) => ({ time: a.created_at, actor: name(a.actor_id), action: a.action, entity: a.entity, id: a.entity_id, old: a.old_values, new: a.new_values }))} />}>
      <p className="text-slate-500">Latest 500 entries. The log cannot be edited.</p>
      <QueryState q={q}>
        <Table rows={q.data ?? []} rowKey={(a) => String(a.id)} search={(a) => `${a.entity} ${a.action} ${name(a.actor_id)}`} columns={[
          { head: 'When', cell: (a) => fmtDateTime(a.created_at) }, { head: 'Actor', cell: (a) => (a.actor_id ? name(a.actor_id) : 'System') },
          { head: 'Action', cell: (a) => label(a.action) }, { head: 'Entity', cell: (a) => label(a.entity) },
          { head: 'Values', cell: (a) => <details><summary className="cursor-pointer text-primary">View</summary><pre className="max-w-xl overflow-auto text-xs">{JSON.stringify({ before: a.old_values, after: a.new_values }, null, 2)}</pre></details> },
        ]} />
      </QueryState>
    </Page>
  )
}
