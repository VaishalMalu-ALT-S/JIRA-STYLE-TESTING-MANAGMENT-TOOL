# Testing report

Run on Windows 11, Node 26, December 2026.

| Check | Result |
|---|---|
| TypeScript, ESLint | Pass |
| Production build | Pass, with a chunk-size warning |
| Vitest: database workflow and RLS (PGlite) | 19 passed |
| Vitest: pgTAP file | 1 passed (10 assertions) |
| Vitest: scheduler, importer, CSV | 8 passed |
| Vitest: profile backfill, notification fallback | 2 passed |
| Vitest: folders, tags, QA board | 1 passed |
| Playwright smoke (Edge, stubbed API) | 6 passed: 18 screens at desktop, tablet and mobile widths, form validation, import preview, signed-out gate, command palette, dark mode, keyboard fail-to-bug |

## Run on a development Supabase project (single account)
Sign-in, organization and project creation through the UI. Through the app's Supabase client: import with a rejected row, schedule approval, execution, evidence upload and signed download (public link refused), defect, retest, closure, comment, dashboard, monthly calculation, audit entries. pg_cron marked an overdue test missed and notified. 15 screens loaded without errors.

Found and fixed: accounts registered before setup had no profile (migration 0005); alerts reached nobody on a project without a PM or QA lead (migration 0006).

Roles on the same project: a member with no project role saw no project data and could not create projects, invite or self-promote. A tester could run tests and log bugs, and was refused test editing, import, scheduling, folders, severity changes, billing and self-promotion.

A PM could plan, approve, bill, change severity and read audit, but not grant admin, invite, create projects or act as PM elsewhere. A developer could progress a bug to ready for retest, but not verify, close, run tests or edit cases. A client saw summaries only and could change nothing.

## Covered locally
Organization and project isolation, self-promotion, anonymous access, import with invalid and duplicate rows, versioning, stale edits, approval, conflicts, assignee-only execution, defect workflow, retest history, missed detection run twice, reschedule, dashboard figures, client limits, audit protection, notification ownership, evidence policies, monthly lock, disabled accounts.

## Not covered
On real Supabase: separate roles, Realtime, password reset. Anywhere: XLSX parsing of a real file, concurrent sessions, load, accessibility audit, and any end-to-end journey through the UI against a database.
