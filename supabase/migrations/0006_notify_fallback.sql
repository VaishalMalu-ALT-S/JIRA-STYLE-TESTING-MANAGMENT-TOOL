-- If nobody on the project holds a targeted role, alert the organization's owners and admins instead of no one.
create or replace function app.notify_role(p uuid, roles text[], kind text, msg text, link text) returns void language sql security definer set search_path = '' as $$
  with members as (select user_id from public.project_members where project_id = p and role = any(roles)),
  admins as (select m.user_id from public.projects pr join public.organization_members m on m.org_id = pr.org_id
             where pr.id = p and m.role in ('owner','admin') and m.status = 'active' and not exists (select 1 from members))
  insert into public.notifications (user_id, project_id, kind, message, link)
  select user_id, p, kind, msg, link from (select user_id from members union select user_id from admins) r $$;
