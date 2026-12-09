import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Menu, Search } from 'lucide-react'
import { useContext, useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { SessionContext, useProject, useUserId } from '../features/context'
import { check, must, supabase } from '../lib/supabase'
import type { Role } from '../lib/types'
import { Doodle, type DoodleName } from './doodles'
import { CommandPalette, ThemeToggle } from './extras'
import { PRODUCT } from '../lib/brand'
import { Mark, useSpotlight } from './motion'
import { Empty, fmtDateTime, label, useAction } from './ui'

const STAFF: Role[] = ['admin', 'pm', 'qa_lead', 'tester', 'developer']
const PROJECT_NAV: { to: string; text: string; icon: DoodleName; roles?: Role[] }[] = [
  { to: '', text: 'Dashboard', icon: 'home' },
  { to: 'tests', text: 'Test Repository', icon: 'flask', roles: STAFF },
  { to: 'execute', text: 'Test Execution', icon: 'play', roles: ['admin', 'pm', 'qa_lead', 'tester'] },
  { to: 'items', text: 'Kanban Board', icon: 'board' },
  { to: 'items?view=defect', text: 'Defects', icon: 'bug' },
  { to: 'traceability', text: 'Traceability', icon: 'thread', roles: STAFF },
  { to: 'analytics', text: 'Reports', icon: 'chart' },
  { to: 'schedule', text: 'Schedule', icon: 'calendar', roles: STAFF },
  { to: 'import', text: 'Bulk Upload', icon: 'upload', roles: ['admin', 'pm', 'qa_lead'] },
  { to: 'reports', text: 'Billing', icon: 'receipt', roles: ['admin', 'pm', 'viewer'] },
  { to: 'activity', text: 'Activity', icon: 'clock', roles: ['admin', 'pm'] },
  { to: 'settings', text: 'Settings', icon: 'gear' },
]

const GROUPS: Record<string, string> = { '': 'Testing', tests: 'Testing', execute: 'Testing', items: 'Testing', traceability: 'Testing', analytics: 'Testing', schedule: 'Planning', import: 'Planning', reports: 'Admin', activity: 'Admin', settings: 'Admin' }

function Notifications() {
  const uid = useUserId()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const q = useQuery({ queryKey: ['notifications', uid], refetchInterval: 60_000, queryFn: async () =>
    must(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30)) })
  useEffect(() => {
    const channel = supabase.channel(`notifications-${crypto.randomUUID()}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
      () => qc.invalidateQueries({ queryKey: ['notifications'] })).subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [uid, qc])
  const unread = q.data?.filter((n) => !n.read_at).length ?? 0
  const markAll = useAction(async () => check(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)))
  return (
    <div className="relative">
      <button type="button" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen(!open)} className="chip relative">
        Alerts
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 rounded-full bg-failure px-1 text-[10px] font-semibold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 z-20 mt-1 max-h-96 w-80 overflow-y-auto max-sm:fixed max-sm:inset-x-2 max-sm:top-full max-sm:w-auto">
          <div className="flex justify-between border-b border-line px-3 py-2"><strong>Notifications</strong>
            <button type="button" className="text-primary disabled:text-slate-400" disabled={!unread} onClick={() => markAll.mutate()}>Mark all read</button></div>
          {q.error ? <p className="p-3 text-failure">{q.error.message}</p> : !q.data?.length ? <Empty>No notifications</Empty> : q.data.map((n) => (
            <Link key={n.id} to={n.link || '/'} onClick={() => setOpen(false)} className={`block border-b border-line px-3 py-2 hover:bg-slate-50 ${n.read_at ? 'text-slate-500' : 'font-medium'}`}>
              {n.message}<span className="block text-xs font-normal text-slate-400">{fmtDateTime(n.created_at)}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export function Layout({ projects }: { projects: { id: string; name: string; key: string }[] }) {
  const { projectId, project, role, is } = useProject()
  const email = useContext(SessionContext)?.user.email ?? ''
  const navigate = useNavigate()
  const { pathname, search: query } = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  useSpotlight()
  const section = pathname.split('/')[3] ?? ''

  const search = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('q')).trim()
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`)
  }
  const link = (to: string, text: string, icon: DoodleName, end = true) => {
    const defects = query.includes('view=defect')
    return (
      <NavLink key={to} to={to} end={end} title={text} onClick={() => setMobile(false)}
        className={({ isActive }) => `flex items-center gap-2.5 rounded-xl px-3 py-2 font-medium transition-all hover:translate-x-1 ${isActive && (!to.includes('/items') || to.includes('view=defect') === defects) ? 'bg-linear-to-r from-primary to-rani text-white shadow-lg shadow-primary/30' : 'text-slate-600 hover:bg-slate-100'}`}>
        <Doodle name={icon} />{!collapsed && <span>{text}</span>}
      </NavLink>
    )
  }

  return (
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 z-30 flex shrink-0 flex-col gap-1 overflow-y-auto border-r border-line glass p-3 lg:sticky lg:top-0 lg:h-screen ${collapsed ? 'w-14' : 'w-56'} ${mobile ? '' : 'max-lg:hidden'}`}>
        <div className="flex items-center gap-2 px-2.5 py-2"><Mark />{!collapsed && <span className="leading-tight"><strong className="block text-base">ALT-S</strong><span className="text-xs text-slate-500">{PRODUCT.replace('ALT-S ', '')}</span></span>}</div>
        {!collapsed && <select aria-label="Project" className="input my-1 shrink-0 font-semibold" value={project?.id ?? ''} onChange={(e) => { setMobile(false); navigate(e.target.value ? `/p/${e.target.value}` : '/') }}>
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.key} · {p.name.length > 26 ? `${p.name.slice(0, 25)}…` : p.name}</option>)}
        </select>}
        {link('/', 'Overview', 'home')}
        {link('/projects', 'Projects', 'folder')}
        {link('/organization', 'Organization', 'people')}
        {project && <>
          <div className="mt-1" />
          {PROJECT_NAV.filter((n) => (!n.roles || (role && is(...n.roles))) && !(n.to.startsWith('items') && role === 'viewer' && !project?.client_sees_defects)).map((n, i, all) => {
            const group = GROUPS[n.to.split('?')[0]] ?? 'Project'
            const first = i === 0 || (GROUPS[all[i - 1].to.split('?')[0]] ?? 'Project') !== group
            return <div key={n.to} className="contents">{first && (collapsed ? <hr className="my-2 border-line" /> : <p className="nav-caption">{group}</p>)}{link(`/p/${projectId}${n.to && `/${n.to}`}`, n.text, n.icon, !n.to.startsWith('items'))}</div>
          })}
        </>}
        <button type="button" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar" className="mt-auto flex items-center gap-2.5 px-2.5 py-2 text-slate-500 max-lg:hidden">
          {collapsed ? '»' : '« Collapse'}
        </button>
      </aside>
      {mobile && <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 bg-night/40 lg:hidden" onClick={() => setMobile(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line glass px-4 py-2">
          <button type="button" className="lg:hidden" aria-label="Open menu" onClick={() => setMobile(true)}><Menu className="size-5" /></button>
          <form onSubmit={search} role="search" className="relative max-w-sm flex-1 max-sm:hidden">
            <Search className="absolute top-2 left-2.5 size-4 text-slate-400" /><input name="q" aria-label="Search" className="input pl-8" placeholder="Search test cases and work items" />
          </form>
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <button type="button" className="p-1.5 sm:hidden" aria-label="Open search" onClick={() => window.dispatchEvent(new Event('open-palette'))}><Search className="size-5" /></button>
            <button type="button" className="chip hide-lg text-slate-500" onClick={() => window.dispatchEvent(new Event('open-palette'))}>Ctrl K</button>
            <ThemeToggle />
            <Notifications />
            <details className="relative">
              <summary className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full bg-indigo font-semibold text-white" aria-label="User menu">{email.slice(0, 1).toUpperCase()}</summary>
              <div className="card absolute right-0 z-20 mt-1 w-44 p-1">
                <Link to="/profile" className="block rounded px-3 py-1.5 hover:bg-slate-50">Profile</Link>
                <button type="button" className="block w-full rounded px-3 py-1.5 text-left hover:bg-slate-50" onClick={() => supabase.auth.signOut()}>Sign out</button>
              </div>
            </details>
          </div>
        </header>
        <nav aria-label="Breadcrumb" className="flex gap-1.5 mx-auto w-full max-w-[1500px] px-4 pt-4 text-xs text-slate-500 sm:px-6">
          <Link to="/">Home</Link>
          {project ? <><span>/</span><Link to={`/p/${project.id}`}>{project.name}</Link>{section && <><span>/</span><Link to={`/p/${project.id}/${section}`}>{label(section)}</Link></>}</>
            : pathname !== '/' && <><span>/</span><span>{label(pathname.slice(1))}</span></>}
        </nav>
        <main className="mx-auto w-full min-w-0 max-w-[1500px] p-4 sm:p-6"><Outlet /></main>
        <CommandPalette projectId={project?.id ?? ''} />
      </div>
    </div>
  )
}
