-- pgTAP: allowed and denied access. Run with `supabase test db`, or locally through tests/db/pgtap.test.ts.
begin;
create extension if not exists pgtap;
select plan(10);

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'owner-a@example.test'),
  ('10000000-0000-0000-0000-000000000002', 'owner-b@example.test');
insert into public.organizations (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Org A'), ('20000000-0000-0000-0000-000000000002', 'Org B');
insert into public.organization_members (org_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'owner'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'owner');
insert into public.projects (id, org_id, key, name) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'AAA', 'A'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'BBB', 'B');

select is((select count(*) from pg_tables where schemaname = 'public' and not rowsecurity), 0::bigint, 'RLS is enabled on every public table');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select results_eq('select key from public.projects', array['AAA'], 'sees only its own organization''s projects');
select lives_ok($$insert into public.modules (project_id, name) values ('30000000-0000-0000-0000-000000000001', 'Own')$$, 'can write to own project');
select throws_ok($$insert into public.modules (project_id, name) values ('30000000-0000-0000-0000-000000000002', 'Other')$$, '42501', null, 'cannot write to another organization');
select throws_ok($$delete from public.audit_logs$$, '42501', null, 'audit history cannot be deleted');
select throws_ok($$update public.organization_members set role = 'owner'$$, '42501', null, 'memberships cannot be edited directly');
select throws_ok($$update public.executions set result = 'pass'$$, '42501', null, 'execution results cannot be edited directly');
select throws_ok($$select app.detect_missed()$$, '42501', null, 'internal jobs cannot be called by users');
select throws_ok($$select public.save_test_case('30000000-0000-0000-0000-000000000002', null, '{"title":"x"}')$$, '42501', null, 'RPCs check project access');

reset role;
set local role anon;
select throws_ok($$select * from public.projects$$, '42501', null, 'anonymous users have no table access');

reset role;
select * from finish();
rollback;
