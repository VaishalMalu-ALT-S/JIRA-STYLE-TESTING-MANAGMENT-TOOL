# Deployment

Start with a development Supabase project, never one holding data.

## Database
Install the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), then from this folder:

```powershell
supabase init
```
```powershell
supabase login
```
```powershell
supabase link --project-ref <project-ref>
```
```powershell
supabase db push --dry-run
```
```powershell
supabase db push
```

`0004_platform.sql` enables `pg_cron` and schedules `detect-missed-tests`. Check it:

```sql
select jobname, schedule, active from cron.job;
select status, start_time from cron.job_run_details order by start_time desc limit 5;
```

`cron.job_run_details` grows without limit; purge old rows periodically.

pgTAP (needs Docker): `supabase test db`.

## Authentication settings
- Keep **Confirm email** on (required, see Security review).
- Set the Site URL, and add `<site>/reset-password` to the redirect URLs.
- Configure your own SMTP provider; the built-in sender is heavily limited.

## Frontend
Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`). Never use a secret or service-role key. Run `npm run build`, host `dist/` on any static host, and rewrite unknown paths to `index.html`.

## First use
Register, confirm the email, create the organization, create a project, invite people, then add them as project members.

## Backup and recovery
- Daily backups come with paid plans; point-in-time recovery is an add-on. On the free plan, export regularly with `supabase db dump` and store copies elsewhere.
- Database backups do **not** include Storage files. Back up the `evidence` bucket separately.
- Test a restore into a spare project before relying on it.

## Monitoring
Use Supabase logs and Security and Performance Advisors. The app has no client error reporting yet.
