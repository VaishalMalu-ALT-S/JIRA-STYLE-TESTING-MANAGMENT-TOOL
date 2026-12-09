-- Authorization helpers live in the unexposed "app" schema. Roles are read only from tables, never from JWT metadata.
create function app.is_org_member(o uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organization_members where org_id = o and user_id = auth.uid() and status = 'active') $$;
create function app.is_org_admin(o uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organization_members where org_id = o and user_id = auth.uid() and status = 'active' and role in ('owner','admin')) $$;
create function app.role_of(p uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when om.role in ('owner','admin') then 'admin' else pm.role end
  from public.projects pr
  join public.organization_members om on om.org_id = pr.org_id and om.user_id = auth.uid() and om.status = 'active'
  left join public.project_members pm on pm.project_id = pr.id and pm.user_id = om.user_id
  where pr.id = p $$;
create function app.has_role(p uuid, roles text[]) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.role_of(p) = any(roles), false) $$;
create function app.is_member(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.role_of(p) is not null $$;
create function app.is_staff(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.has_role(p, array['admin','pm','qa_lead','tester','developer']) $$;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy read on public.profiles for select to authenticated using (
  id = (select auth.uid()) or exists (select 1 from public.organization_members m where m.user_id = profiles.id and app.is_org_member(m.org_id)));
grant update (full_name) on public.profiles to authenticated;
create policy edit_self on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy read on public.organizations for select to authenticated using (app.is_org_member(id));
grant update (name) on public.organizations to authenticated;
create policy edit on public.organizations for update to authenticated using (app.is_org_admin(id)) with check (app.is_org_admin(id));
-- membership rows change only through RPCs
create policy read on public.organization_members for select to authenticated using (user_id = (select auth.uid()) or app.is_org_member(org_id));

grant insert (org_id, email, role), delete on public.invitations to authenticated;
create policy read on public.invitations for select to authenticated using (app.is_org_admin(org_id));
create policy add on public.invitations for insert to authenticated with check (app.is_org_admin(org_id));
create policy del on public.invitations for delete to authenticated using (app.is_org_admin(org_id));

-- is_org_admin is checked on the row itself so INSERT ... RETURNING works for the creator
create policy read on public.projects for select to authenticated using (app.is_org_admin(org_id) or app.is_member(id));
grant insert (org_id, key, name, description, scope, start_date, end_date, status, work_days, day_start, day_end, client_sees_defects) on public.projects to authenticated;
grant update (name, description, scope, start_date, end_date, status, work_days, day_start, day_end, client_sees_defects) on public.projects to authenticated;
create policy add on public.projects for insert to authenticated with check (app.is_org_admin(org_id));
create policy edit on public.projects for update to authenticated using (app.has_role(id, array['admin','pm'])) with check (app.has_role(id, array['admin','pm']));

create policy read on public.project_members for select to authenticated using (app.is_member(project_id));
grant insert, update, delete on public.project_members to authenticated;
-- PMs cannot edit their own role or manage project admins; the target must belong to the organization.
-- Organization admins already hold admin on every project, so letting them add themselves grants nothing new.
create function app.can_manage_member(p uuid, target uuid, target_role text) returns boolean language sql stable security definer set search_path = '' as $$
  select (app.has_role(p, array['admin']) or (app.has_role(p, array['pm']) and target <> auth.uid() and target_role <> 'admin'))
    and exists (select 1 from public.projects pr join public.organization_members m on m.org_id = pr.org_id where pr.id = p and m.user_id = target) $$;
create policy add on public.project_members for insert to authenticated with check (app.can_manage_member(project_id, user_id, role));
create policy edit on public.project_members for update to authenticated
  using (app.can_manage_member(project_id, user_id, role)) with check (app.can_manage_member(project_id, user_id, role));
create policy del on public.project_members for delete to authenticated using (app.can_manage_member(project_id, user_id, role));

-- Project configuration tables: members or staff read, listed roles write.
do $$
declare r record; using_read text;
begin
  for r in select * from (values
    ('project_holidays', 'is_member', '{admin,pm}'),
    ('environments', 'is_member', '{admin,pm,qa_lead}'),
    ('modules', 'is_member', '{admin,pm,qa_lead}'),
    ('requirements', 'is_member', '{admin,pm,qa_lead}'),
    ('leaves', 'is_staff', '{admin,pm,qa_lead}'),
    ('test_sets', 'is_staff', '{admin,pm,qa_lead}'),
    ('test_set_cases', 'is_staff', '{admin,pm,qa_lead}'),
    ('workflow_transitions', 'is_member', '{admin,pm}'),
    ('billing_rules', 'finance', '{admin,pm}')
  ) as x(tbl, reader, writers) loop
    using_read := case when r.reader = 'finance' then format('app.has_role(project_id, %L)', r.writers)
                       else format('app.%I(project_id)', r.reader) end;
    execute format('create policy read on public.%I for select to authenticated using (%s)', r.tbl, using_read);
    execute format('grant insert, update, delete on public.%I to authenticated', r.tbl);
    execute format('create policy add on public.%I for insert to authenticated with check (app.has_role(project_id, %L))', r.tbl, r.writers);
    execute format('create policy edit on public.%I for update to authenticated using (app.has_role(project_id, %L)) with check (app.has_role(project_id, %L))', r.tbl, r.writers, r.writers);
    execute format('create policy del on public.%I for delete to authenticated using (app.has_role(project_id, %L))', r.tbl, r.writers);
  end loop;
end $$;

-- Staff-only read; writes happen through RPCs.
do $$ declare t text; begin
  foreach t in array array['test_cases','test_steps','test_case_versions','executions','execution_steps','schedules','import_batches','import_errors'] loop
    execute format('create policy read on public.%I for select to authenticated using (app.is_staff(project_id))', t);
  end loop;
end $$;

create policy read on public.work_items for select to authenticated using (
  app.is_staff(project_id)
  or (type = 'bug' and app.is_member(project_id) and exists (select 1 from public.projects p where p.id = project_id and p.client_sees_defects)));
grant insert (project_id, type, summary, description, priority, severity, assignee_id, labels, due_date, parent_id, test_case_id, steps_to_reproduce, expected_result, actual_result) on public.work_items to authenticated;
grant update (summary, description, status, priority, severity, assignee_id, labels, due_date, parent_id, test_case_id, steps_to_reproduce, expected_result, actual_result, root_cause, corrective_action) on public.work_items to authenticated;
create policy add on public.work_items for insert to authenticated with check (app.is_staff(project_id));
create policy edit on public.work_items for update to authenticated using (app.is_staff(project_id)) with check (app.is_staff(project_id));

grant insert, delete on public.work_item_links to authenticated;
create policy read on public.work_item_links for select to authenticated using (app.is_staff(project_id));
create policy add on public.work_item_links for insert to authenticated with check (app.is_staff(project_id));
create policy del on public.work_item_links for delete to authenticated using (app.is_staff(project_id));

grant insert (project_id, work_item_id, body) on public.comments to authenticated;
create policy read on public.comments for select to authenticated using (app.is_staff(project_id));
create policy add on public.comments for insert to authenticated with check (app.is_staff(project_id) and author_id = (select auth.uid()));

grant insert (project_id, execution_id, work_item_id, path, file_name, size_bytes) on public.attachments to authenticated;
create policy read on public.attachments for select to authenticated using (app.is_staff(project_id));
create policy add on public.attachments for insert to authenticated with check (app.is_staff(project_id) and uploaded_by = (select auth.uid()));

grant insert (project_id, name, query), delete on public.saved_filters to authenticated;
create policy read on public.saved_filters for select to authenticated using (user_id = (select auth.uid()) and app.is_member(project_id));
create policy add on public.saved_filters for insert to authenticated with check (user_id = (select auth.uid()) and app.is_member(project_id));
create policy del on public.saved_filters for delete to authenticated using (user_id = (select auth.uid()));

grant update (read_at) on public.notifications to authenticated;
create policy read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy edit on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- audit history is read-only for everyone
create policy read on public.audit_logs for select to authenticated using (
  (project_id is not null and app.has_role(project_id, array['admin','pm'])) or (org_id is not null and app.is_org_admin(org_id)));

-- viewers see approved calculations only
create policy read on public.monthly_calculations for select to authenticated using (
  app.has_role(project_id, array['admin','pm']) or (status <> 'draft' and app.is_member(project_id)));
