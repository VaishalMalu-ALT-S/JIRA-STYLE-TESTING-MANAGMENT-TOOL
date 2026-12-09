# Roadmap

## Built
Schema and RLS, auth screens, organizations and invitations, projects and configuration, test repository with versions, bulk import, scheduling with approval, execution with evidence, defects and retests, board and list, notifications, audit log, dashboard and exports, monthly calculations.

## Next, in order
1. Apply migrations to a development Supabase project and walk through the whole lifecycle with one account per role.
2. Fix what that finds, then turn the walkthrough into Playwright tests against that project.
3. Server-side pagination and filtering for test cases, work items, executions and schedules.
4. Move privileged functions to an unexposed schema behind thin wrappers.
5. Flag stale in-progress runs; make schedule and leave checks use a per-project time zone.
6. Email notifications through an Edge Function (needs an email provider).
7. Role-specific dashboards, Storage cleanup job, error monitoring.

## Needs a business decision
- The billing formula. Today it is optional: activity count × rate.
- Whether clients should see amounts of approved months (they can today).
- Whether developers and testers may edit any work item (they can today).
