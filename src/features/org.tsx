import { useQuery } from '@tanstack/react-query'
import { Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FormModal, type FieldDef } from '../components/Crud'
import { Badge, Button, Empty, label, Page, QueryState, Table, useAction } from '../components/ui'
import { check, must, supabase } from '../lib/supabase'
import { AuthShell } from './auth'
import { useOrgs, useProjects, useUserId } from './context'
import { loadSampleProject } from './sample'

export const PROJECT_FIELDS: FieldDef[] = [
  { name: 'name', label: 'Name', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'scope', label: 'Scope', type: 'textarea' },
  { name: 'status', label: 'Status', type: 'select', required: true, options: ['active', 'on_hold', 'completed', 'archived'].map((v) => ({ value: v, label: label(v) })) },
  { name: 'start_date', label: 'Start date', type: 'date' },
  { name: 'end_date', label: 'End date', type: 'date' },
  { name: 'work_days', label: 'Working days', type: 'weekdays' },
  { name: 'day_start', label: 'Day starts', type: 'time', required: true },
  { name: 'day_end', label: 'Day ends', type: 'time', required: true },
  { name: 'client_sees_defects', label: 'Clients may view defects', type: 'checkbox' },
]

export function Onboarding() {
  const [creating, setCreating] = useState(false)
  return (
    <AuthShell title="Set up your workspace">
      <p>Create an organization to become its owner. If you were invited, ask your administrator to confirm they used this account's email address, then reload.</p>
      <Button variant="primary" className="w-full" onClick={() => setCreating(true)}>Create organization</Button>
      <Button variant="ghost" className="w-full" onClick={() => supabase.auth.signOut()}>Sign out</Button>
      {creating && <FormModal title="Create organization" fields={[{ name: 'name', label: 'Organization name', required: true }]} onClose={() => setCreating(false)}
        submit={async (v) => check(await supabase.rpc('create_organization', { org_name: v.name }))} />}
    </AuthShell>
  )
}

export function Projects() {
  const projects = useProjects()
  const orgs = useOrgs()
  const admin = orgs.data?.filter((o) => o.role !== 'member') ?? []
  const [creating, setCreating] = useState(false)
  const uid = useUserId()
  const sample = useAction(() => loadSampleProject(admin[0].org_id, uid), 'Sample project ready. Explore away!')
  return (
    <Page title="Projects" actions={admin.length > 0 && <>
      <Button disabled={sample.isPending} onClick={() => sample.mutate()}><Sparkles className="size-4" />{sample.isPending ? 'Setting up…' : 'Load sample project'}</Button>
      <Button variant="primary" onClick={() => setCreating(true)}><Plus className="size-4" />New project</Button></>}>
      <QueryState q={projects}>
        <Table rows={projects.data ?? []} rowKey={(p) => p.id} search={(p) => `${p.key} ${p.name}`}
          empty="No projects yet. An administrator can create one or add you to one."
          columns={[
            { head: 'Key', cell: (p) => p.key, sort: (p) => p.key },
            { head: 'Name', cell: (p) => <Link className="font-medium text-primary" to={`/p/${p.id}`}>{p.name}</Link>, sort: (p) => p.name },
            { head: 'Status', cell: (p) => <Badge value={p.status} /> },
            { head: 'Start', cell: (p) => p.start_date ?? '—', sort: (p) => p.start_date ?? '' },
            { head: 'End', cell: (p) => p.end_date ?? '—', sort: (p) => p.end_date ?? '' },
          ]} />
      </QueryState>
      {creating && <FormModal title="New project" onClose={() => setCreating(false)}
        initial={{ status: 'active', day_start: '09:00', day_end: '17:00', org_id: admin[0]?.org_id }}
        fields={[
          { name: 'org_id', label: 'Organization', type: 'select', required: true, options: admin.map((o) => ({ value: o.org_id, label: o.organizations.name })) },
          { name: 'key', label: 'Key (2-10 capitals or digits)', required: true }, ...PROJECT_FIELDS,
        ]}
        submit={async (v) => check(await supabase.from('projects').insert({ ...v, key: String(v.key).toUpperCase() }))} />}
    </Page>
  )
}

export function Organization() {
  const orgs = useOrgs()
  const uid = useUserId()
  const [selected, setSelected] = useState('')
  const org = orgs.data?.find((o) => o.org_id === selected) ?? orgs.data?.[0]
  const isAdmin = !!org && org.role !== 'member'
  const [inviting, setInviting] = useState(false)
  const members = useQuery({ queryKey: ['orgMembers', org?.org_id], enabled: !!org, queryFn: async () =>
    must(await supabase.from('organization_members').select('*, profiles(full_name, email)').eq('org_id', org!.org_id)) as unknown as
      { user_id: string; role: string; status: string; profiles: { full_name: string; email: string } }[] })
  const invites = useQuery({ queryKey: ['invites', org?.org_id], enabled: isAdmin, queryFn: async () =>
    must(await supabase.from('invitations').select('*').eq('org_id', org!.org_id).is('accepted_at', null)) })
  const setMember = useAction(async (v: { user: string; role: string; status: string }) =>
    check(await supabase.rpc('set_org_member', { o: org!.org_id, member: v.user, new_role: v.role, new_status: v.status })), 'Membership updated')
  const revoke = useAction(async (id: string) => check(await supabase.from('invitations').delete().eq('id', id)), 'Invitation removed')

  return (
    <Page title="Organization" actions={<>
      {(orgs.data?.length ?? 0) > 1 && <select aria-label="Organization" className="input w-52" value={org?.org_id} onChange={(e) => setSelected(e.target.value)}>
        {orgs.data?.map((o) => <option key={o.org_id} value={o.org_id}>{o.organizations.name}</option>)}</select>}
      {isAdmin && <Button variant="primary" onClick={() => setInviting(true)}><Plus className="size-4" />Invite person</Button>}
    </>}>
      <QueryState q={members}>
        <Table rows={members.data ?? []} rowKey={(m) => m.user_id} search={(m) => `${m.profiles.full_name} ${m.profiles.email}`}
          columns={[
            { head: 'Name', cell: (m) => m.profiles.full_name || '—' },
            { head: 'Email', cell: (m) => m.profiles.email },
            { head: 'Organization role', cell: (m) => isAdmin && m.role !== 'owner' && m.user_id !== uid
              ? <select aria-label="Role" className="input w-32" value={m.role} onChange={(e) => setMember.mutate({ user: m.user_id, role: e.target.value, status: m.status })}><option value="member">Member</option><option value="admin">Admin</option></select>
              : label(m.role) },
            { head: 'Account', cell: (m) => isAdmin && m.role !== 'owner' && m.user_id !== uid
              ? <Button onClick={() => setMember.mutate({ user: m.user_id, role: m.role, status: m.status === 'active' ? 'disabled' : 'active' })}>{m.status === 'active' ? 'Disable' : 'Enable'}</Button>
              : <Badge value={m.status} /> },
          ]} />
      </QueryState>
      {isAdmin && <section className="space-y-2">
        <h2 className="font-semibold">Pending invitations</h2>
        <p className="text-slate-500">No email is sent automatically. Ask the person to register with the invited address; they join after confirming it.</p>
        {!invites.data?.length ? <div className="card"><Empty>No pending invitations</Empty></div> :
          <Table rows={invites.data} rowKey={(i) => i.id} columns={[
            { head: 'Email', cell: (i) => i.email }, { head: 'Role', cell: (i) => label(i.role) },
            { head: 'Actions', cell: (i) => <Button onClick={() => revoke.mutate(i.id)}>Revoke</Button> },
          ]} />}
      </section>}
      {inviting && <FormModal title="Invite person" initial={{ role: 'member' }} onClose={() => setInviting(false)}
        fields={[{ name: 'email', label: 'Email', required: true }, { name: 'role', label: 'Role', type: 'select', required: true, options: [{ value: 'member', label: 'Member' }, { value: 'admin', label: 'Admin' }] }]}
        submit={async (v) => check(await supabase.from('invitations').insert({ org_id: org!.org_id, email: String(v.email).trim().toLowerCase(), role: v.role }))} />}
    </Page>
  )
}

export function ProfilePage() {
  const uid = useUserId()
  const q = useQuery({ queryKey: ['profile', uid], queryFn: async () => must(await supabase.from('profiles').select('*').eq('id', uid).single()) })
  const [editing, setEditing] = useState(false)
  return (
    <Page title="Profile" actions={<Button onClick={() => setEditing(true)} disabled={!q.data}>Edit name</Button>}>
      <QueryState q={q}><dl className="card grid max-w-md grid-cols-[8rem_1fr] gap-2 p-4"><dt className="text-slate-500">Name</dt><dd>{q.data?.full_name || '—'}</dd><dt className="text-slate-500">Email</dt><dd>{q.data?.email}</dd></dl></QueryState>
      {editing && <FormModal title="Edit profile" initial={q.data} fields={[{ name: 'full_name', label: 'Full name', required: true }]} onClose={() => setEditing(false)}
        submit={async (v) => check(await supabase.from('profiles').update(v).eq('id', uid))} />}
    </Page>
  )
}

export function SearchPage() {
  const [params] = useSearchParams()
  const term = params.get('q') ?? ''
  // characters with meaning in PostgREST filter syntax are removed
  const safe = term.replace(/[,()%\\*]/g, ' ').trim()
  const q = useQuery({ queryKey: ['search', safe], enabled: !!safe, queryFn: async () => {
    const [cases, items] = await Promise.all([
      supabase.from('test_cases').select('id, project_id, key, title').or(`title.ilike.%${safe}%,key.ilike.%${safe}%`).limit(50),
      supabase.from('work_items').select('id, project_id, key, summary').or(`summary.ilike.%${safe}%,key.ilike.%${safe}%`).limit(50),
    ])
    return [
      ...must(cases).map((c) => ({ id: c.id, key: c.key, text: c.title, kind: 'Test case', to: `/p/${c.project_id}/tests/${c.id}` })),
      ...must(items).map((i) => ({ id: i.id, key: i.key, text: i.summary, kind: 'Work item', to: `/p/${i.project_id}/items/${i.id}` })),
    ]
  } })
  if (!safe) return <Empty>Type something in the search box.</Empty>
  return (
    <Page title={`Results for "${term}"`}>
      <QueryState q={q}><Table rows={q.data ?? []} rowKey={(r) => r.id} empty="No matches." columns={[
        { head: 'Key', cell: (r) => <Link className="text-primary" to={r.to}>{r.key}</Link> }, { head: 'Title', cell: (r) => r.text }, { head: 'Kind', cell: (r) => r.kind },
      ]} /></QueryState>
    </Page>
  )
}
