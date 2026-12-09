import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import { useParams } from 'react-router-dom'
import { must, supabase } from '../lib/supabase'
import type { Member, Project, Role } from '../lib/types'

export const SessionContext = createContext<Session | null>(null)
export const useUserId = () => useContext(SessionContext)!.user.id

export const useOrgs = () => {
  const uid = useUserId()
  return useQuery({ queryKey: ['orgs', uid], queryFn: async () =>
    must(await supabase.from('organization_members').select('org_id, role, organizations(name)').eq('user_id', uid).eq('status', 'active')) as unknown as
      { org_id: string; role: string; organizations: { name: string } }[] })
}
export const useProjects = () => useQuery({ queryKey: ['projects'], queryFn: async () => must(await supabase.from('projects').select('*').order('name')) as Project[] })

export const personName = (m?: Member) => (m ? m.profiles.full_name || m.profiles.email : '—')

/** Current project, the caller's role in it and its members. The role here only shapes the UI. */
export function useProject() {
  const { projectId = '' } = useParams()
  const uid = useUserId()
  const projects = useProjects()
  const orgs = useOrgs()
  const members = useQuery({ queryKey: ['members', projectId], enabled: !!projectId, queryFn: async () =>
    must(await supabase.from('project_members').select('*, profiles(*)').eq('project_id', projectId)) as unknown as Member[] })
  const project = projects.data?.find((p) => p.id === projectId)
  const orgAdmin = orgs.data?.some((o) => o.org_id === project?.org_id && o.role !== 'member')
  const role: Role | undefined = orgAdmin ? 'admin' : members.data?.find((m) => m.user_id === uid)?.role
  const is = (...roles: Role[]) => !!role && roles.includes(role)
  const name = (id: string | null) => personName(members.data?.find((m) => m.user_id === id))
  return { projectId, project, role, is, members: members.data ?? [], name, loading: projects.isPending || members.isPending || orgs.isPending }
}
