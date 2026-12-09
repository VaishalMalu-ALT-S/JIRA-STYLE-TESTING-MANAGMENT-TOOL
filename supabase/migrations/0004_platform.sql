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
