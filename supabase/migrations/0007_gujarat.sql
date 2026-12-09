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
