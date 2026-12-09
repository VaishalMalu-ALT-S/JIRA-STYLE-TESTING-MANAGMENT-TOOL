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
