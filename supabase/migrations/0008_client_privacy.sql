-- Clients (and members with no project role yet) cannot list the team.
create function app.can_see_team(o uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_org_member(o) and (
    exists (select 1 from public.organization_members where org_id = o and user_id = auth.uid() and role in ('owner','admin'))
    or exists (select 1 from public.project_members pm join public.projects p on p.id = pm.project_id
               where p.org_id = o and pm.user_id = auth.uid() and pm.role <> 'viewer')) $$;
revoke execute on function app.can_see_team(uuid) from public;
grant execute on function app.can_see_team(uuid) to authenticated;

alter policy read on public.profiles using (
  id = (select auth.uid()) or exists (select 1 from public.organization_members m where m.user_id = profiles.id and app.can_see_team(m.org_id)));
alter policy read on public.organization_members using (user_id = (select auth.uid()) or app.can_see_team(org_id));
alter policy read on public.project_members using (user_id = (select auth.uid()) or app.is_staff(project_id));
