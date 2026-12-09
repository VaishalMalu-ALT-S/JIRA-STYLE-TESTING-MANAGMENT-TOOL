# Database

Migrations in `supabase/migrations`, applied in order: `0001_schema`, `0002_security`, `0003_logic`, `0004_platform`, `0005_backfill_profiles`, `0006_notify_fallback`, `0007_gujarat`, `0008_client_privacy` (clients cannot list the team). `modules` are the nested test folders; `test_sets` are the test cycles.

| Area | Tables |
|---|---|
| Tenancy | profiles, organizations, organization_members, invitations |
| Projects | projects, project_members, project_holidays, leaves, environments, modules, requirements |
| Tests | test_cases, test_steps, test_case_versions, test_sets, test_set_cases |
| Import | import_batches, import_errors |
| Scheduling and execution | schedules, executions, execution_steps |
| Work | work_items (defects are type `bug`), workflow_transitions, work_item_links, comments, attachments, saved_filters |
| System | notifications, audit_logs, billing_rules, monthly_calculations |

- Composite `(project_id, id)` foreign keys stop a record from referencing another project's data.
- Reschedules form a chain through `previous_id` (unique), so a schedule can be revised only once.
- Retests point to the failed run through `retest_of`. Completed runs cannot be changed.
- Test cases, projects with history and defects have no client delete path; test cases are archived.
- Deleting an organization cascades to its data and is not exposed to clients.
- Roles and permissions are fixed role names in check constraints, not configurable permission tables.
