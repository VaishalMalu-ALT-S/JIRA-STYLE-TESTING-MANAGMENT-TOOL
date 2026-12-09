-- Generated from supabase/migrations. Paste into the SQL Editor of an EMPTY development project and run once.
begin;
-- Core schema. Cross-project integrity is enforced with composite (project_id, id) foreign keys.
create schema if not exists app;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  created_at timestamptz not null default now()
);
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  created_at timestamptz not null default now()
);
create table public.organization_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','admin','member')),
  status text not null default 'active' check (status in ('active','disabled')),
  primary key (org_id, user_id)
);
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null default 'member' check (role in ('admin','member')),
  created_by uuid references public.profiles(id) default auth.uid(),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, email)
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  key text not null check (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  scope text not null default '',
  start_date date,
  end_date date,
  status text not null default 'active' check (status in ('active','on_hold','completed','archived')),
  work_days int[] not null default '{1,2,3,4,5}',
  day_start time not null default '09:00',
  day_end time not null default '17:00',
  client_sees_defects boolean not null default false,
  item_seq int not null default 0,
  case_seq int not null default 0,
  created_at timestamptz not null default now(),
  unique (org_id, key),
  check (end_date is null or start_date is null or end_date >= start_date),
  check (day_end > day_start)
);
create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('admin','pm','qa_lead','tester','developer','viewer')),
  skills text[] not null default '{}',
  primary key (project_id, user_id)
);
create table public.project_holidays (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  day date not null,
  name text not null,
  unique (project_id, day)
);
create table public.leaves (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  note text not null default '',
  check (end_date >= start_date)
);
create table public.environments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  url text not null default '',
  unique (project_id, name),
  unique (project_id, id)
);
create table public.modules (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  description text not null default '',
  unique (project_id, name),
  unique (project_id, id)
);
create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  module_id uuid,
  code text not null,
  title text not null,
  description text not null default '',
  unique (project_id, code),
  unique (project_id, id),
  foreign key (project_id, module_id) references public.modules(project_id, id)
);
create table public.test_cases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  key text not null,
  title text not null check (length(trim(title)) > 0),
  module_id uuid,
  requirement_id uuid,
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  type text not null default 'functional' check (type in ('functional','regression','smoke','integration','performance','security','usability')),
  est_minutes int not null default 30 check (est_minutes between 1 and 2400),
  preconditions text not null default '',
  required_skill text not null default '',
  depends_on uuid,
  status text not null default 'active' check (status in ('draft','active','archived')),
  version int not null default 1,
  created_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (project_id, key),
  unique (project_id, id),
  foreign key (project_id, module_id) references public.modules(project_id, id),
  foreign key (project_id, requirement_id) references public.requirements(project_id, id),
  foreign key (project_id, depends_on) references public.test_cases(project_id, id)
);
create unique index test_cases_title_uq on public.test_cases (project_id, lower(title)) where status <> 'archived';

create table public.test_steps (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  test_case_id uuid not null,
  position int not null check (position > 0),
  action text not null check (length(trim(action)) > 0),
  expected text not null default '',
  unique (test_case_id, position),
  foreign key (project_id, test_case_id) references public.test_cases(project_id, id) on delete cascade
);
create table public.test_case_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  test_case_id uuid not null,
  version int not null,
  snapshot jsonb not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (test_case_id, version),
  foreign key (project_id, test_case_id) references public.test_cases(project_id, id) on delete cascade
);
create table public.test_sets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  description text not null default '',
  unique (project_id, name),
  unique (project_id, id)
);
create table public.test_set_cases (
  project_id uuid not null,
  test_set_id uuid not null,
  test_case_id uuid not null,
  primary key (test_set_id, test_case_id),
  foreign key (project_id, test_set_id) references public.test_sets(project_id, id) on delete cascade,
  foreign key (project_id, test_case_id) references public.test_cases(project_id, id) on delete cascade
);

-- Unified work items. Defects are items of type 'bug'.
create table public.work_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  key text not null default '',
  type text not null check (type in ('epic','task','bug','test','improvement','subtask')),
  summary text not null check (length(trim(summary)) > 0),
  description text not null default '',
  status text not null default '',
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  severity text not null default 'major' check (severity in ('minor','major','critical','blocker')),
  reporter_id uuid references public.profiles(id),
  assignee_id uuid references public.profiles(id),
  labels text[] not null default '{}',
  due_date date,
  parent_id uuid,
  test_case_id uuid,
  steps_to_reproduce text not null default '',
  expected_result text not null default '',
  actual_result text not null default '',
  root_cause text not null default '',
  corrective_action text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, key),
  unique (project_id, id),
  foreign key (project_id, parent_id) references public.work_items(project_id, id),
  foreign key (project_id, test_case_id) references public.test_cases(project_id, id)
);
create table public.workflow_transitions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  item_class text not null check (item_class in ('work','defect')),
  from_status text not null,
  to_status text not null,
  unique (project_id, item_class, from_status, to_status)
);
create table public.work_item_links (
  project_id uuid not null,
  source_id uuid not null,
  target_id uuid not null,
  primary key (source_id, target_id),
  check (source_id <> target_id),
  foreign key (project_id, source_id) references public.work_items(project_id, id) on delete cascade,
  foreign key (project_id, target_id) references public.work_items(project_id, id) on delete cascade
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  work_item_id uuid not null,
  author_id uuid not null references public.profiles(id) default auth.uid(),
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  foreign key (project_id, work_item_id) references public.work_items(project_id, id) on delete cascade
);
create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  test_case_id uuid not null,
  assignee_id uuid not null references public.profiles(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'proposed' check (status in ('proposed','confirmed','completed','missed','excused','cancelled','superseded')),
  revision int not null default 1,
  previous_id uuid unique references public.schedules(id),
  reason text not null default '',
  override_reason text not null default '',
  defect_id uuid,
  approved_by uuid references public.profiles(id),
  missed_detected_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (project_id, id),
  foreign key (project_id, test_case_id) references public.test_cases(project_id, id),
  foreign key (project_id, defect_id) references public.work_items(project_id, id)
);
create table public.executions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  test_case_id uuid not null,
  case_version int not null,
  schedule_id uuid,
  tester_id uuid not null references public.profiles(id),
  environment_id uuid,
  build text not null default '',
  result text not null default 'not_run' check (result in ('not_run','pass','fail','blocked','skipped')),
  actual_result text not null default '',
  comments text not null default '',
  defect_id uuid,
  retest_of uuid references public.executions(id),
  billable_approved boolean not null default false,
  started_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  unique (project_id, id),
  foreign key (project_id, test_case_id) references public.test_cases(project_id, id),
  foreign key (project_id, schedule_id) references public.schedules(project_id, id),
  foreign key (project_id, environment_id) references public.environments(project_id, id),
  foreign key (project_id, defect_id) references public.work_items(project_id, id)
);
create unique index executions_open_uq on public.executions (schedule_id) where completed_at is null;

create table public.execution_steps (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  execution_id uuid not null,
  position int not null,
  action text not null,
  expected text not null,
  result text not null default 'not_run' check (result in ('not_run','pass','fail','blocked','skipped')),
  actual text not null default '',
  unique (execution_id, position),
  foreign key (project_id, execution_id) references public.executions(project_id, id) on delete cascade
);
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  execution_id uuid,
  work_item_id uuid,
  path text not null unique,
  file_name text not null,
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  uploaded_by uuid not null references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (num_nonnulls(execution_id, work_item_id) = 1),
  check (path like project_id::text || '/%'),
  foreign key (project_id, execution_id) references public.executions(project_id, id),
  foreign key (project_id, work_item_id) references public.work_items(project_id, id)
);
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  file_name text not null,
  mode text not null check (mode in ('skip','update')),
  total int not null default 0,
  created int not null default 0,
  updated int not null default 0,
  skipped int not null default 0,
  failed int not null default 0,
  duration_ms int not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create table public.import_errors (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  batch_id uuid not null references public.import_batches(id) on delete cascade,
  row_number int not null,
  title text not null default '',
  message text not null
);
create table public.saved_filters (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) default auth.uid(),
  name text not null,
  query jsonb not null,
  unique (project_id, user_id, name)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  kind text not null,
  message text not null,
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid,
  project_id uuid,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);
create table public.billing_rules (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  activity text not null check (activity in ('execution','failure','retest','effort_hour','billable_execution')),
  rate numeric(12,2) not null check (rate >= 0),
  currency text not null default 'INR',
  unique (project_id, activity)
);
create table public.monthly_calculations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  metrics jsonb not null,
  amount numeric(14,2),
  status text not null default 'draft' check (status in ('draft','approved','paid')),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  paid_at timestamptz,
  unique (project_id, month)
);

create index on public.organization_members (user_id);
create index on public.project_members (user_id);
create index on public.test_cases (project_id, module_id);
create index on public.work_items (project_id, type, status);
create index on public.work_items (assignee_id);
create index on public.schedules (project_id, starts_at);
create index on public.schedules (assignee_id, starts_at) where status = 'confirmed';
create index on public.schedules (ends_at) where status = 'confirmed';
create index on public.executions (project_id, started_at);
create index on public.executions (test_case_id);
create index on public.comments (work_item_id);
create index on public.notifications (user_id, created_at desc);
create index on public.audit_logs (project_id, created_at desc);
create index on public.import_errors (batch_id);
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
-- Triggers and transactional RPCs.
create function app.fail(msg text) returns void language plpgsql as $$ begin raise exception '%', msg using errcode = '42501'; end $$;

create function app.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email,''), left(coalesce(new.raw_user_meta_data->>'full_name',''), 120))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function app.new_user();

create function app.notify(u uuid, p uuid, kind text, msg text, link text) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, project_id, kind, message, link) select u, p, kind, msg, link where u is not null $$;
create function app.notify_role(p uuid, roles text[], kind text, msg text, link text) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, project_id, kind, message, link)
  select user_id, p, kind, msg, link from public.project_members where project_id = p and role = any(roles) $$;

create function app.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare j jsonb; p uuid; o uuid;
begin
  if tg_op = 'DELETE' then j := to_jsonb(old); else j := to_jsonb(new); end if;
  if tg_table_name = 'projects' then p := (j->>'id')::uuid; o := (j->>'org_id')::uuid;
  elsif tg_table_name = 'organization_members' then o := (j->>'org_id')::uuid;
  else p := (j->>'project_id')::uuid; select org_id into o from public.projects where id = p;
  end if;
  insert into public.audit_logs (org_id, project_id, actor_id, action, entity, entity_id, old_values, new_values)
  values (o, p, auth.uid(), lower(tg_op), tg_table_name, coalesce(j->>'id', j->>'user_id'),
    case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['projects','project_members','organization_members','test_cases','schedules','executions','work_items','billing_rules','monthly_calculations'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;

create function app.seed_project() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workflow_transitions (project_id, item_class, from_status, to_status)
  select new.id, c, f, t from (values
    ('work','todo','in_progress'),('work','in_progress','todo'),('work','in_progress','in_review'),
    ('work','in_review','in_progress'),('work','in_review','done'),('work','done','in_progress'),
    ('defect','open','analysis'),('defect','analysis','fix_in_progress'),('defect','fix_in_progress','ready_for_retest'),
    ('defect','ready_for_retest','verified'),('defect','ready_for_retest','reopened'),('defect','reopened','analysis'),
    ('defect','reopened','fix_in_progress'),('defect','verified','closed'),('defect','verified','reopened'),('defect','closed','reopened')
  ) as x(c,f,t);
  return new;
end $$;
create trigger seed after insert on public.projects for each row execute function app.seed_project();

create function app.work_item_rules() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text; n int; via_retest boolean := coalesce(current_setting('app.retest', true), '') = '1';
begin
  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and not exists (select 1 from public.projects p join public.organization_members m on m.org_id = p.org_id
      where p.id = new.project_id and m.user_id = new.assignee_id and m.status = 'active') then
    perform app.fail('Assignee does not belong to this organization');
  end if;
  if tg_op = 'INSERT' then
    update public.projects set item_seq = item_seq + 1 where id = new.project_id returning key, item_seq into k, n;
    new.key := k || '-' || n;
    new.reporter_id := coalesce(auth.uid(), new.reporter_id);
    new.status := case when new.type = 'bug' then 'open' else 'todo' end;
    return new;
  end if;
  new.updated_at := clock_timestamp();
  if new.status <> old.status then
    if not exists (select 1 from public.workflow_transitions w where w.project_id = new.project_id
        and w.item_class = case when new.type = 'bug' then 'defect' else 'work' end
        and w.from_status = old.status and w.to_status = new.status) then
      perform app.fail(format('Transition %s to %s is not allowed', old.status, new.status));
    end if;
    if new.type = 'bug' then
      -- verification is reserved for retest runs, whatever the configured transitions say
      if (old.status = 'ready_for_retest' or new.status = 'verified') and not via_retest then
        perform app.fail('Record a retest execution to verify or reopen this defect');
      end if;
      if new.status = 'closed' and (old.status <> 'verified' or not app.has_role(new.project_id, array['admin','pm','qa_lead'])) then
        perform app.fail('Only a PM or QA lead can close a verified defect');
      end if;
    end if;
  end if;
  if new.severity <> old.severity and not app.has_role(new.project_id, array['admin','pm','qa_lead']) then
    perform app.fail('Only a PM or QA lead can change severity');
  end if;
  return new;
end $$;
create trigger rules before insert or update on public.work_items for each row execute function app.work_item_rules();

create function app.work_item_notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare link text := '/p/' || new.project_id || '/items/' || new.id; changed boolean;
begin
  if tg_op = 'INSERT' then changed := true; else changed := new.assignee_id is distinct from old.assignee_id; end if;
  if changed and new.assignee_id is not null and new.assignee_id is distinct from auth.uid() then
    perform app.notify(new.assignee_id, new.project_id, 'assignment', new.key || ' was assigned to you', link);
  end if;
  if new.type = 'bug' then
    if tg_op = 'INSERT' then
      perform app.notify_role(new.project_id, array['pm','qa_lead'], 'defect', 'New defect ' || new.key || ': ' || left(new.summary, 100), link);
    elsif new.status <> old.status and new.status in ('ready_for_retest','verified','reopened') then
      perform app.notify_role(new.project_id, array['pm','qa_lead'], 'retest', new.key || ' is now ' || replace(new.status,'_',' '), link);
    end if;
  end if;
  return null;
end $$;
create trigger notify after insert or update on public.work_items for each row execute function app.work_item_notify();

create function app.schedule_rules() returns trigger language plpgsql security definer set search_path = '' as $$
declare confirming boolean;
begin
  if tg_op = 'INSERT' then confirming := new.status = 'confirmed';
  else confirming := new.status = 'confirmed' and old.status <> 'confirmed';
  end if;
  if (tg_op = 'INSERT' or confirming) and not exists (select 1 from public.project_members
      where project_id = new.project_id and user_id = new.assignee_id and role in ('tester','qa_lead')) then
    perform app.fail('Assignee must be a tester or QA lead on this project');
  end if;
  if confirming then
    perform pg_advisory_xact_lock(hashtext(new.assignee_id::text));
    if new.override_reason = '' then
      if exists (select 1 from public.schedules s where s.assignee_id = new.assignee_id and s.status = 'confirmed' and s.id <> new.id
                 and s.starts_at < new.ends_at and s.ends_at > new.starts_at) then
        perform app.fail('Schedule conflict: tester already has a confirmed test in this time');
      end if;
      if exists (select 1 from public.leaves l where l.project_id = new.project_id and l.user_id = new.assignee_id
                 and new.starts_at::date <= l.end_date and new.ends_at::date >= l.start_date) then
        perform app.fail('Schedule conflict: tester is on leave');
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger rules before insert or update on public.schedules for each row execute function app.schedule_rules();

create function app.schedule_notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare confirming boolean;
begin
  if tg_op = 'INSERT' then confirming := new.status = 'confirmed';
  else confirming := new.status = 'confirmed' and old.status <> 'confirmed';
  end if;
  if confirming then
    perform app.notify(new.assignee_id, new.project_id, 'schedule',
      case when new.revision > 1 then 'A test was rescheduled for you' else 'A test was scheduled for you' end, '/p/' || new.project_id || '/execute');
  end if;
  return null;
end $$;
create trigger notify after insert or update on public.schedules for each row execute function app.schedule_notify();

-- ---------- organization ----------
create function public.create_organization(org_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  if auth.uid() is null then perform app.fail('Sign in required'); end if;
  if (select count(*) from public.organization_members where user_id = auth.uid() and role = 'owner') >= 5 then perform app.fail('Organization limit reached'); end if;
  insert into public.organizations (name) values (trim(org_name)) returning id into o;
  insert into public.organization_members (org_id, user_id, role) values (o, auth.uid(), 'owner');
  return o;
end $$;

create function public.accept_invitations() returns int language plpgsql security definer set search_path = '' as $$
declare e text; n int := 0; i record;
begin
  select lower(email) into e from auth.users where id = auth.uid() and email_confirmed_at is not null;
  for i in select * from public.invitations where email = e and accepted_at is null loop
    insert into public.organization_members (org_id, user_id, role) values (i.org_id, auth.uid(), i.role) on conflict do nothing;
    update public.invitations set accepted_at = now() where id = i.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.set_org_member(o uuid, member uuid, new_role text, new_status text) returns void language plpgsql security definer set search_path = '' as $$
declare cur text;
begin
  if not app.is_org_admin(o) then perform app.fail('Administrator access required'); end if;
  if member = auth.uid() then perform app.fail('You cannot change your own membership'); end if;
  select role into cur from public.organization_members where org_id = o and user_id = member;
  if cur is null or cur = 'owner' or new_role = 'owner' then perform app.fail('Owner membership cannot be changed'); end if;
  update public.organization_members set role = new_role, status = new_status where org_id = o and user_id = member;
end $$;

-- ---------- test repository ----------
create function app.write_case(p uuid, case_id uuid, c jsonb, expected_version int) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.test_cases; k text; n int; v int;
begin
  if case_id is null then
    update public.projects set case_seq = case_seq + 1 where id = p returning key, case_seq into k, n;
    insert into public.test_cases (project_id, key, title, created_by) values (p, k || '-TC' || n, trim(c->>'title'), auth.uid()) returning id, version into case_id, v;
  else
    select * into r from public.test_cases where id = case_id and project_id = p for update;
    if r.id is null then perform app.fail('Test case not found'); end if;
    if expected_version is not null and r.version <> expected_version then perform app.fail('This test case was changed by someone else. Reload and try again.'); end if;
    v := r.version + 1;
  end if;
  update public.test_cases set
    title = trim(c->>'title'),
    module_id = nullif(c->>'module_id','')::uuid,
    requirement_id = nullif(c->>'requirement_id','')::uuid,
    depends_on = nullif(c->>'depends_on','')::uuid,
    priority = coalesce(nullif(c->>'priority',''), 'medium'),
    type = coalesce(nullif(c->>'type',''), 'functional'),
    est_minutes = coalesce(nullif(c->>'est_minutes','')::int, 30),
    preconditions = coalesce(c->>'preconditions',''),
    required_skill = coalesce(c->>'required_skill',''),
    status = coalesce(nullif(c->>'status',''), 'active'),
    version = v, updated_at = now()
  where id = case_id;
  delete from public.test_steps where test_case_id = case_id;
  insert into public.test_steps (project_id, test_case_id, position, action, expected)
  select p, case_id, ord, s->>'action', coalesce(s->>'expected','')
  from jsonb_array_elements(coalesce(c->'steps','[]'::jsonb)) with ordinality as t(s, ord);
  insert into public.test_case_versions (project_id, test_case_id, version, snapshot, created_by) values (p, case_id, v, c, auth.uid());
  return case_id;
end $$;

create function public.save_test_case(p uuid, case_id uuid, payload jsonb, expected_version int default null) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role(p, array['admin','pm','qa_lead']) then perform app.fail('You cannot edit test cases in this project'); end if;
  return app.write_case(p, case_id, payload, expected_version);
end $$;

-- Each case is imported in its own subtransaction, so one bad row never discards the others.
create function public.import_test_cases(p uuid, file_name text, cases jsonb, mode text) returns uuid language plpgsql security definer set search_path = '' as $$
declare b uuid; c jsonb; existing uuid; m uuid; req uuid; t0 timestamptz := clock_timestamp();
  n_new int := 0; n_upd int := 0; n_skip int := 0; n_fail int := 0;
begin
  if not app.has_role(p, array['admin','pm','qa_lead']) then perform app.fail('You cannot import test cases in this project'); end if;
  if jsonb_typeof(cases) <> 'array' or jsonb_array_length(cases) > 2000 then perform app.fail('Import between 1 and 2000 test cases at a time'); end if;
  insert into public.import_batches (project_id, file_name, mode, total, created_by)
  values (p, left(file_name, 200), mode, jsonb_array_length(cases), auth.uid()) returning id into b;
  for c in select * from jsonb_array_elements(cases) loop
    begin
      if coalesce(trim(c->>'title'),'') = '' then raise exception 'Title is required'; end if;
      if jsonb_array_length(coalesce(c->'steps','[]'::jsonb)) = 0 then raise exception 'At least one step is required'; end if;
      m := null; req := null;
      if coalesce(c->>'module','') <> '' then
        select id into m from public.modules where project_id = p and lower(name) = lower(trim(c->>'module'));
        if m is null then raise exception 'Unknown module "%"', c->>'module'; end if;
      end if;
      if coalesce(c->>'requirement','') <> '' then
        select id into req from public.requirements where project_id = p and lower(code) = lower(trim(c->>'requirement'));
        if req is null then raise exception 'Unknown requirement "%"', c->>'requirement'; end if;
      end if;
      select id into existing from public.test_cases where project_id = p and lower(title) = lower(trim(c->>'title')) and status <> 'archived';
      if existing is not null and mode <> 'update' then
        n_skip := n_skip + 1;
        insert into public.import_errors (project_id, batch_id, row_number, title, message)
        values (p, b, coalesce((c->>'row')::int, 0), c->>'title', 'Skipped: a test case with this title already exists');
      else
        perform app.write_case(p, existing, c || jsonb_build_object('module_id', m, 'requirement_id', req), null);
        if existing is null then n_new := n_new + 1; else n_upd := n_upd + 1; end if;
      end if;
    exception when others then
      n_fail := n_fail + 1;
      insert into public.import_errors (project_id, batch_id, row_number, title, message)
      values (p, b, coalesce((c->>'row')::int, 0), coalesce(c->>'title',''), sqlerrm);
    end;
  end loop;
  update public.import_batches set created = n_new, updated = n_upd, skipped = n_skip, failed = n_fail,
    duration_ms = extract(epoch from clock_timestamp() - t0) * 1000 where id = b;
  return b;
end $$;

-- ---------- scheduling ----------
create function public.propose_schedules(p uuid, items jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not app.has_role(p, array['admin','pm','qa_lead']) then perform app.fail('You cannot plan schedules in this project'); end if;
  insert into public.schedules (project_id, test_case_id, assignee_id, starts_at, ends_at, defect_id)
  select p, (i->>'test_case_id')::uuid, (i->>'assignee_id')::uuid, (i->>'starts_at')::timestamptz, (i->>'ends_at')::timestamptz, nullif(i->>'defect_id','')::uuid
  from jsonb_array_elements(items) i;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.decide_schedules(ids uuid[], approve boolean, why text default '') returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select * from public.schedules where id = any(ids) and status = 'proposed' order by starts_at for update loop
    if not app.has_role(r.project_id, array['admin','pm']) then perform app.fail('Only a PM can approve schedules'); end if;
    update public.schedules set status = case when approve then 'confirmed' else 'cancelled' end,
      approved_by = auth.uid(), override_reason = case when approve then why else '' end, reason = why where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.reschedule(sid uuid, new_start timestamptz, new_end timestamptz, new_assignee uuid, why text, override boolean default false) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.schedules; nid uuid;
begin
  select * into r from public.schedules where id = sid for update;
  if r.id is null or not app.has_role(r.project_id, array['admin','pm']) then perform app.fail('Only a PM can reschedule'); end if;
  if length(trim(coalesce(why,''))) < 3 then perform app.fail('A reason is required'); end if;
  if r.status not in ('confirmed','missed','proposed') then perform app.fail('This schedule can no longer be changed'); end if;
  if exists (select 1 from public.schedules where previous_id = sid) then perform app.fail('This schedule was already rescheduled'); end if;
  -- a missed schedule keeps its status; others are marked superseded
  if r.status <> 'missed' then update public.schedules set status = 'superseded' where id = sid; end if;
  insert into public.schedules (project_id, test_case_id, assignee_id, starts_at, ends_at, status, revision, previous_id, reason, override_reason, defect_id, approved_by)
  values (r.project_id, r.test_case_id, new_assignee, new_start, new_end, 'confirmed', r.revision + 1, sid, why, case when override then why else '' end, r.defect_id, auth.uid())
  returning id into nid;
  return nid;
end $$;

create function public.excuse_schedule(sid uuid, why text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.schedules;
begin
  select * into r from public.schedules where id = sid for update;
  if r.id is null or not app.has_role(r.project_id, array['admin','pm']) then perform app.fail('Only a PM can approve an exception'); end if;
  if length(trim(coalesce(why,''))) < 3 then perform app.fail('A reason is required'); end if;
  if r.status not in ('confirmed','missed') then perform app.fail('Only confirmed or missed schedules can be excused'); end if;
  update public.schedules set status = 'excused', reason = why where id = sid;
end $$;

-- Idempotent: only rows still "confirmed" are touched, and locked rows are left for the next run.
create function app.detect_missed() returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select s.* from public.schedules s where s.status = 'confirmed' and s.ends_at < now()
      and not exists (select 1 from public.executions e where e.schedule_id = s.id and e.started_at <= s.ends_at)
      for update skip locked loop
    update public.schedules set status = 'missed', missed_detected_at = now() where id = r.id;
    perform app.notify_role(r.project_id, array['pm'], 'missed', 'A scheduled test was missed', '/p/' || r.project_id || '/schedule');
    perform app.notify(r.assignee_id, r.project_id, 'missed', 'You missed a scheduled test', '/p/' || r.project_id || '/schedule');
    n := n + 1;
  end loop;
  for r in update public.schedules set reminded_at = now() where status = 'confirmed' and reminded_at is null
      and ends_at between now() and now() + interval '24 hours' returning * loop
    perform app.notify(r.assignee_id, r.project_id, 'deadline', 'A scheduled test is due within 24 hours', '/p/' || r.project_id || '/execute');
  end loop;
  return n;
end $$;

-- ---------- execution and retest ----------
create function public.start_execution(p uuid, case_id uuid, sid uuid default null, env uuid default null, build_ref text default '', defect uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.test_cases; s public.schedules; d public.work_items; eid uuid; prior uuid;
begin
  if not app.has_role(p, array['admin','pm','qa_lead','tester']) then perform app.fail('You cannot execute tests in this project'); end if;
  select * into c from public.test_cases where id = case_id and project_id = p;
  if c.id is null or c.status = 'archived' then perform app.fail('Test case not available'); end if;
  if sid is not null then
    select * into s from public.schedules where id = sid and project_id = p and test_case_id = case_id and status in ('confirmed','missed');
    if s.id is null then perform app.fail('Schedule is not open for execution'); end if;
    if s.assignee_id <> auth.uid() then perform app.fail('This test is assigned to another tester'); end if;
    defect := coalesce(s.defect_id, defect);
    select id into eid from public.executions where schedule_id = sid and completed_at is null;
    if eid is not null then return eid; end if;
  end if;
  if defect is not null then
    select * into d from public.work_items where id = defect and project_id = p and type = 'bug';
    if d.id is null or d.status <> 'ready_for_retest' or d.test_case_id is distinct from case_id then perform app.fail('Defect is not ready for retest with this test case'); end if;
    select id into prior from public.executions where defect_id = defect and result = 'fail' order by started_at desc limit 1;
  end if;
  insert into public.executions (project_id, test_case_id, case_version, schedule_id, tester_id, environment_id, build, defect_id, retest_of)
  values (p, case_id, c.version, sid, auth.uid(), env, coalesce(build_ref,''), defect, prior) returning id into eid;
  insert into public.execution_steps (project_id, execution_id, position, action, expected)
  select p, eid, position, action, expected from public.test_steps where test_case_id = case_id;
  return eid;
end $$;

create function public.complete_execution(eid uuid, outcome text, actual text, note text, steps jsonb, bug_severity text default 'major', link_defect uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.executions; c public.test_cases; d uuid; repro text; expect text;
begin
  select * into e from public.executions where id = eid for update;
  if e.id is null or e.tester_id <> auth.uid() or not app.has_role(e.project_id, array['admin','pm','qa_lead','tester']) then perform app.fail('Only the tester who started this run can complete it'); end if;
  if e.completed_at is not null then perform app.fail('Completed executions cannot be changed'); end if;
  if outcome not in ('pass','fail','blocked','skipped') then perform app.fail('Invalid result'); end if;
  if outcome in ('fail','blocked') and length(trim(coalesce(actual,''))) = 0 then perform app.fail('Actual result is required for failed or blocked tests'); end if;
  update public.execution_steps x set result = s->>'result', actual = coalesce(s->>'actual','')
  from jsonb_array_elements(coalesce(steps,'[]'::jsonb)) s where x.execution_id = eid and x.position = (s->>'position')::int;
  if outcome = 'pass' and exists (select 1 from public.execution_steps where execution_id = eid and result in ('fail','blocked')) then
    perform app.fail('A run with failed or blocked steps cannot pass');
  end if;
  select * into c from public.test_cases where id = e.test_case_id;
  d := e.defect_id;
  if d is not null and outcome in ('pass','fail') then
    perform set_config('app.retest', '1', true);
    update public.work_items set status = case when outcome = 'pass' then 'verified' else 'reopened' end where id = d and status = 'ready_for_retest';
    perform set_config('app.retest', '', true);
  elsif d is null and outcome = 'fail' then
    if link_defect is not null then
      select id into d from public.work_items where id = link_defect and project_id = e.project_id and type = 'bug';
      if d is null then perform app.fail('Defect to link was not found'); end if;
    else
      select string_agg(position || '. ' || action, E'\n' order by position), string_agg(position || '. ' || expected, E'\n' order by position)
        into repro, expect from public.execution_steps where execution_id = eid;
      insert into public.work_items (project_id, type, summary, priority, severity, test_case_id, steps_to_reproduce, expected_result, actual_result)
      values (e.project_id, 'bug', left('Failed: ' || c.title, 250), c.priority, bug_severity, c.id, coalesce(repro,''), coalesce(expect,''), actual)
      returning id into d;
    end if;
    perform app.notify_role(e.project_id, array['pm','qa_lead'], 'failed', 'Test failed: ' || left(c.title, 100), '/p/' || e.project_id || '/items/' || d);
  end if;
  update public.executions set result = outcome, actual_result = coalesce(actual,''), comments = coalesce(note,''), defect_id = d, completed_at = clock_timestamp() where id = eid;
  if e.schedule_id is not null then update public.schedules set status = 'completed' where id = e.schedule_id and status = 'confirmed'; end if;
  return d;
end $$;

create function public.approve_billable(eid uuid, approved boolean) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  select project_id into p from public.executions where id = eid and completed_at is not null;
  if p is null or not app.has_role(p, array['admin','pm']) then perform app.fail('Only a PM can approve billable work'); end if;
  update public.executions set billable_approved = approved where id = eid;
end $$;

-- ---------- finance ----------
-- Amount = sum(activity count x configured rate). With no rules configured the amount stays empty.
create function public.calculate_month(p uuid, m date) returns uuid language plpgsql security definer set search_path = '' as $$
declare metrics jsonb; amt numeric; rid uuid; st text; m0 date := date_trunc('month', m)::date;
begin
  if not app.has_role(p, array['admin','pm']) then perform app.fail('Only a PM can run calculations'); end if;
  select status into st from public.monthly_calculations where project_id = p and month = m0;
  if st in ('approved','paid') then perform app.fail('An approved month cannot be recalculated'); end if;
  select jsonb_build_object(
    'execution', count(*), 'failure', count(*) filter (where result = 'fail'), 'retest', count(*) filter (where retest_of is not null),
    'billable_execution', count(*) filter (where billable_approved),
    'effort_hour', round(coalesce(sum(least(extract(epoch from completed_at - started_at), 28800)),0)::numeric / 3600, 2))
  into metrics from public.executions where project_id = p and completed_at >= m0 and completed_at < m0 + interval '1 month';
  select sum(rate * (metrics->>activity)::numeric) into amt from public.billing_rules where project_id = p;
  insert into public.monthly_calculations (project_id, month, metrics, amount) values (p, m0, metrics, amt)
  on conflict (project_id, month) do update set metrics = excluded.metrics, amount = excluded.amount
  returning id into rid;
  return rid;
end $$;

create function public.set_month_status(cid uuid, new_status text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.monthly_calculations;
begin
  select * into r from public.monthly_calculations where id = cid for update;
  if r.id is null or not app.has_role(r.project_id, array['admin','pm']) then perform app.fail('Not allowed'); end if;
  if not ((r.status = 'draft' and new_status = 'approved') or (r.status = 'approved' and new_status = 'paid')) then perform app.fail('Invalid status change'); end if;
  update public.monthly_calculations set status = new_status,
    approved_by = coalesce(approved_by, auth.uid()), approved_at = coalesce(approved_at, now()),
    paid_at = case when new_status = 'paid' then now() end where id = cid;
end $$;

-- ---------- reporting ----------
-- Aggregates only, so viewers can get summaries without access to raw rows.
create function public.dashboard_stats(p uuid default null, from_date date default null, to_date date default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ids uuid[]; f timestamptz := coalesce(from_date, current_date - 29); t timestamptz := coalesce(to_date, current_date) + 1; internal boolean; defects_ok boolean;
begin
  select coalesce(array_agg(id), '{}') into ids from public.projects where app.is_member(id) and (p is null or id = p);
  select coalesce(bool_and(app.is_staff(pr.id) or pr.client_sees_defects), true), coalesce(bool_and(app.is_staff(pr.id)), true)
    into defects_ok, internal from public.projects pr where pr.id = any(ids);
  return jsonb_build_object(
    'projects', cardinality(ids),
    'test_cases', (select count(*) from public.test_cases where project_id = any(ids) and status <> 'archived'),
    'scripts', (select count(*) from public.test_steps s join public.test_cases c on c.id = s.test_case_id where c.project_id = any(ids) and c.status <> 'archived'),
    'scheduled', (select count(*) from public.schedules where project_id = any(ids) and status = 'confirmed'),
    'missed', (select count(*) from public.schedules s where project_id = any(ids) and status = 'missed' and not exists (select 1 from public.schedules n where n.previous_id = s.id)),
    'results', (select jsonb_build_object('pass', count(*) filter (where result='pass'), 'fail', count(*) filter (where result='fail'),
                  'blocked', count(*) filter (where result='blocked'), 'skipped', count(*) filter (where result='skipped'))
                from public.executions where project_id = any(ids) and completed_at >= f and completed_at < t),
    'open_defects', case when defects_ok then (select count(*) from public.work_items where project_id = any(ids) and type='bug' and status not in ('verified','closed')) end,
    'pending_retests', case when defects_ok then (select count(*) from public.work_items where project_id = any(ids) and type='bug' and status='ready_for_retest') end,
    'executed_cases', (select count(distinct e.test_case_id) from public.executions e join public.test_cases c on c.id = e.test_case_id
                       where e.project_id = any(ids) and e.completed_at is not null and c.status <> 'archived'),
    'trend', (select coalesce(jsonb_agg(x order by x.day), '[]') from (select completed_at::date as day, count(*) filter (where result='pass') as pass,
                count(*) filter (where result='fail') as fail, count(*) filter (where result='blocked') as blocked
              from public.executions where project_id = any(ids) and completed_at >= f and completed_at < t group by 1) x),
    'defect_trend', case when defects_ok then (select coalesce(jsonb_agg(x order by x.day), '[]') from (select created_at::date as day, count(*) as opened
              from public.work_items where project_id = any(ids) and type='bug' and created_at >= f and created_at < t group by 1) x) else '[]'::jsonb end,
    'coverage', (select coalesce(jsonb_agg(x order by x.module), '[]') from (select m.name as module, count(distinct c.id) as cases,
                count(distinct e.test_case_id) as executed from public.modules m
              left join public.test_cases c on c.module_id = m.id and c.status <> 'archived'
              left join public.executions e on e.test_case_id = c.id and e.completed_at is not null
              where m.project_id = any(ids) group by m.id, m.name) x),
    'workload', case when internal then (select coalesce(jsonb_agg(x order by x.name), '[]') from (select coalesce(nullif(pr.full_name,''), pr.email) as name,
                round((sum(extract(epoch from s.ends_at - s.starts_at))/3600)::numeric, 1) as hours
              from public.schedules s join public.profiles pr on pr.id = s.assignee_id
              where s.project_id = any(ids) and s.status = 'confirmed' group by pr.id) x) else '[]'::jsonb end);
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

-- Internal functions are not callable by clients; only the policy helpers are.
revoke execute on all functions in schema app from public;
grant usage on schema app to authenticated;
grant execute on function app.is_org_member(uuid), app.is_org_admin(uuid), app.role_of(uuid), app.has_role(uuid, text[]),
  app.is_member(uuid), app.is_staff(uuid), app.can_manage_member(uuid, uuid, text) to authenticated;
-- Supabase platform pieces: private storage and the scheduled missed-test job.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 10485760,
  array['image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain','text/csv','video/mp4','application/zip'])
on conflict (id) do update set public = false;

-- Object names are "<project uuid>/<random>.<ext>". No update/delete policy: evidence is immutable.
create function app.object_project(name text) returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(name,'/',1) ~ '^[0-9a-f-]{36}$' then split_part(name,'/',1)::uuid end $$;
grant execute on function app.object_project(text) to authenticated;
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and app.is_staff(app.object_project(name)));
create policy evidence_add on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and app.is_staff(app.object_project(name)));

-- pg_cron is available on Supabase; skipped where the extension does not exist (local test runs).
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('detect-missed-tests', '*/5 * * * *', 'select app.detect_missed()');
  end if;
end $$;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
-- Accounts registered before the schema existed never fired the profile trigger.
insert into public.profiles (id, email, full_name)
select id, coalesce(email, ''), left(coalesce(raw_user_meta_data->>'full_name', ''), 120) from auth.users
on conflict (id) do nothing;
-- If nobody on the project holds a targeted role, alert the organization's owners and admins instead of no one.
create or replace function app.notify_role(p uuid, roles text[], kind text, msg text, link text) returns void language sql security definer set search_path = '' as $$
  with members as (select user_id from public.project_members where project_id = p and role = any(roles)),
  admins as (select m.user_id from public.projects pr join public.organization_members m on m.org_id = pr.org_id
             where pr.id = p and m.role in ('owner','admin') and m.status = 'active' and not exists (select 1 from members))
  insert into public.notifications (user_id, project_id, kind, message, link)
  select user_id, p, kind, msg, link from (select user_id from members union select user_id from admins) r $$;
-- Nested test folders, test case tags, and the five-stage QA board.
alter table public.modules add column parent_id uuid;
alter table public.modules add foreign key (project_id, parent_id) references public.modules(project_id, id);
alter table public.test_cases add column tags text[] not null default '{}';

create function app.folder_no_cycle() returns trigger language plpgsql security definer set search_path = '' as $$
declare cur uuid := new.parent_id;
begin
  for i in 1..20 loop
    if cur is null then return new; end if;
    if cur = new.id then raise exception 'A folder cannot be moved inside itself'; end if;
    select parent_id into cur from public.modules where id = cur;
  end loop;
  raise exception 'Folders are nested too deeply';
end $$;
revoke execute on function app.folder_no_cycle() from public;
create trigger no_cycle before insert or update of parent_id on public.modules for each row execute function app.folder_no_cycle();

-- Filing and tagging do not change test content, so they do not create a new version.
create function public.organize_case(case_id uuid, new_module uuid, new_tags text[]) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  select project_id into p from public.test_cases where id = case_id;
  if p is null or not app.has_role(p, array['admin','pm','qa_lead']) then perform app.fail('You cannot organise test cases in this project'); end if;
  update public.test_cases set module_id = new_module, tags = coalesce(new_tags, '{}') where id = case_id;
end $$;
revoke execute on function public.organize_case(uuid, uuid, text[]) from public, anon;
grant execute on function public.organize_case(uuid, uuid, text[]) to authenticated;

-- Work items move freely between: Backlog, Ready for QA, In testing, Bug found, Verified and done.
delete from public.workflow_transitions where item_class = 'work';
alter table public.work_items disable trigger user;
update public.work_items set status = case status when 'in_progress' then 'todo' when 'in_review' then 'ready_for_qa' else status end where type <> 'bug';
alter table public.work_items enable trigger user;

create function app.seed_qa_board(p uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.workflow_transitions (project_id, item_class, from_status, to_status)
  select p, 'work', f, t from unnest(array['todo','ready_for_qa','in_testing','bug_found','done']) f,
    unnest(array['todo','ready_for_qa','in_testing','bug_found','done']) t where f <> t
  on conflict do nothing $$;
revoke execute on function app.seed_qa_board(uuid) from public;
select app.seed_qa_board(id) from public.projects;

create or replace function app.seed_project() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.seed_qa_board(new.id);
  insert into public.workflow_transitions (project_id, item_class, from_status, to_status)
  select new.id, 'defect', f, t from (values
    ('open','analysis'),('analysis','fix_in_progress'),('fix_in_progress','ready_for_retest'),
    ('ready_for_retest','verified'),('ready_for_retest','reopened'),('reopened','analysis'),
    ('reopened','fix_in_progress'),('verified','closed'),('verified','reopened'),('closed','reopened')
  ) as x(f,t);
  return new;
end $$;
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
commit;
