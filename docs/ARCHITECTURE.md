# Architecture

The browser talks directly to Supabase. There is no separate application server and no Edge Function: all privileged logic is transactional SQL.

```
src/lib         pure logic (scheduler, importer, CSV) and the Supabase client
src/components  shared UI, schema-driven CRUD, layout
src/features    one file per area (tests, import, schedule, execute, items, ...)
supabase/       migrations and pgTAP tests
tests/          unit, database and browser tests
```

- **Authorization** is enforced by RLS, column grants, triggers and RPC checks. UI role checks only hide controls.
- **Writes with rules** (versioning, import, scheduling, execution, billing) go through RPCs. Simple records use table access under RLS.
- **Three separate states:** schedule status, execution result and defect status.
- **Scheduling** runs in the browser and is deterministic. It saves proposals only; the database re-checks conflicts and leave on approval.
- **Import** files are parsed in the browser. The database validates every case again and records each rejection. The source file is not stored.
- **Background work:** pg_cron runs `app.detect_missed()` every 5 minutes (missed tests and 24-hour reminders). It is safe to repeat.

## Functions (call with `supabase.rpc`)

| Function | Caller | Purpose |
|---|---|---|
| `create_organization(org_name)` | signed in | Creates an organization owned by the caller |
| `accept_invitations()` | signed in | Joins organizations that invited the confirmed email |
| `set_org_member(o, member, new_role, new_status)` | org admin | Role and account status |
| `save_test_case(p, case_id, payload, expected_version)` | admin, PM, QA | Create or version a case |
| `import_test_cases(p, file_name, cases, mode)` | admin, PM, QA | Partial-success import; returns batch id |
| `propose_schedules(p, items)` | admin, PM, QA | Save a proposal |
| `decide_schedules(ids, approve, why)` | admin, PM | Approve or reject |
| `reschedule(sid, new_start, new_end, new_assignee, why, override)` | admin, PM | New revision |
| `excuse_schedule(sid, why)` | admin, PM | Approved exception |
| `start_execution(p, case_id, sid, env, build_ref, defect)` | tester and above | New run (retest when a defect is given) |
| `complete_execution(eid, outcome, actual, note, steps, bug_severity, link_defect)` | the tester who started it | Final result; defect handling |
| `approve_billable(eid, approved)` | admin, PM | Billable flag |
| `calculate_month(p, m)`, `set_month_status(cid, new_status)` | admin, PM | Draft → approved → paid |
| `dashboard_stats(p, from_date, to_date)` | members | Aggregates limited to the caller's projects |
