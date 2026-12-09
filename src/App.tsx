import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Empty, ErrorBox, Loading } from './components/ui'
import { AuthPage, AuthShell, ResetPassword } from './features/auth'
import { SessionContext, useOrgs, useProjects } from './features/context'
import { configured, must, supabase } from './lib/supabase'
import { Onboarding, Organization, ProfilePage, Projects, SearchPage } from './features/org'

// heavy screens (charts, calendar, spreadsheet parsing) load on demand
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, key: K) => lazy(async () => ({ default: (await load())[key] }))
const Dashboard = page(() => import('./features/dashboard'), 'Dashboard')
const ProjectDashboard = page(() => import('./features/overview'), 'ProjectDashboard')
const TestCases = page(() => import('./features/tests'), 'TestCases')
const TestCaseDetail = page(() => import('./features/tests'), 'TestCaseDetail')
const ImportPage = page(() => import('./features/import'), 'ImportPage')
const SchedulePage = page(() => import('./features/schedule'), 'SchedulePage')
const ExecuteList = page(() => import('./features/execute'), 'ExecuteList')
const ExecutionDetail = page(() => import('./features/execute'), 'ExecutionDetail')
const ItemsPage = page(() => import('./features/items'), 'ItemsPage')
const ItemDetail = page(() => import('./features/items'), 'ItemDetail')
const SettingsPage = page(() => import('./features/admin'), 'SettingsPage')
const BillingPage = page(() => import('./features/admin'), 'BillingPage')
const ActivityPage = page(() => import('./features/admin'), 'ActivityPage')
const Traceability = page(() => import('./features/traceability'), 'Traceability')

function Workspace() {
  // join any organizations this verified email was invited to, before reading memberships
  const invites = useQuery({ queryKey: ['acceptInvites'], staleTime: Infinity, queryFn: async () => must(await supabase.rpc('accept_invitations')) as number })
  const orgs = useOrgs()
  const projects = useProjects()
  const error = invites.error ?? orgs.error ?? projects.error
  if (error) return <ErrorBox error={error} />
  if (invites.isPending || orgs.isPending || projects.isPending) return <Loading />
  if (!orgs.data?.length) return <Onboarding />
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout projects={projects.data ?? []} />}>
          <Route index element={<Dashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route path="organization" element={<Organization />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="p/:projectId">
            <Route index element={<ProjectDashboard />} />
            <Route path="analytics" element={<Dashboard />} />
            <Route path="tests" element={<TestCases />} />
            <Route path="tests/:caseId" element={<TestCaseDetail />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="schedule" element={<SchedulePage />} />
            <Route path="execute" element={<ExecuteList />} />
            <Route path="execute/:executionId" element={<ExecutionDetail />} />
            <Route path="items" element={<ItemsPage />} />
            <Route path="items/:itemId" element={<ItemDetail />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="traceability" element={<Traceability />} />
            <Route path="reports" element={<BillingPage />} />
            <Route path="activity" element={<ActivityPage />} />
          </Route>
          <Route path="*" element={<Empty>Page not found. <Link className="text-primary" to="/">Go home</Link></Empty>} />
        </Route>
      </Routes>
    </Suspense>
  )
}

export function App() {
  const [session, setSession] = useState<Session | null>()
  const [recovery, setRecovery] = useState(window.location.pathname === '/reset-password')
  const qc = useQueryClient()
  const navigate = useNavigate()

  useEffect(() => {
    if (!configured) return
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') { qc.clear(); navigate('/') }
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [qc, navigate])

  if (!configured) return (
    <AuthShell title="Supabase is not configured">
      <p>Copy <code>.env.example</code> to <code>.env.local</code>, add your project URL and publishable key, then restart the dev server. See <code>docs/DEPLOYMENT.md</code>.</p>
    </AuthShell>
  )
  if (session === undefined) return <Loading />
  if (!session) return <AuthPage />
  if (recovery) return <ResetPassword done={() => { setRecovery(false); navigate('/') }} />
  return <SessionContext.Provider value={session}><Workspace /></SessionContext.Provider>
}
