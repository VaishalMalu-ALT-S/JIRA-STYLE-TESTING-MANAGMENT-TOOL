# Known limitations

Not production-ready until the first two are resolved.

## Verification
- Roles are verified on the development project through direct API checks, except QA lead (local tests only).
- No automated end-to-end test against a real backend.

## Missing compared with the requirements
- Old `.xls` files are not supported (save as `.xlsx`).
- No email notifications.
- Import source files and generated reports are not kept in Storage.
- No cleanup of abandoned uploads; no upload progress percentage.
- One dashboard with role-based visibility, not separate dashboards per role; no system or security-event view.
- No reusable shadcn/ui package: components are hand-written with Tailwind.
- Next Due Date is a calculator; recurring schedules are not generated.
- Efficiency reporting covers imports only.
- Saved filters cannot be deleted from the UI; comments cannot be edited.
- Bulk update covers work item assignee and priority, and archiving test cases.

## Behaviour to know
- Phones: drag and drop needs a mouse; use the "Move to" menu on board cards and the Folder field on a test case. Not yet tried on a physical phone or in Safari.
- The Gujarat screens (folders, drag and drop, sample project, new board) are not yet verified on a real Supabase project.
- Folder names must be unique within a project, even in different parent folders.
- Sprint readiness is the share of active test cases whose latest run passed. There are no dated sprints.
- "Run again" starts a fresh run; a defect retest still starts from the retest queue.
- Scheduling uses the planner's browser time zone; the database leave check compares UTC dates.
- A test must fit within one working day.
- A run started before the deadline but never completed stays "confirmed".
- Tables page in the browser; very large projects can hit the API row cap and show partial lists.
- Work item activity is visible only to admins and PMs.
- Tester effort is time from start to completion of a run, capped at 8 hours.
