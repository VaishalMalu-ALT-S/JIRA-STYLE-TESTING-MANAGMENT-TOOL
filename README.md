# ALT-S Test Suite

Built for ALT-S Technology Private Limited. "ALT-S Test Suite" is a working title: change it in `src/lib/brand.ts`.

A testing management and scheduling system: plan tests, run them, log defects, retest, and report. Built with React and Supabase, with permissions enforced in the database.

> **Status:** working development build, not yet hosted or production-hardened. Owner, PM, tester, developer and client roles have been checked on a development Supabase project; QA lead only in local tests. Read [Known limitations](docs/KNOWN_LIMITATIONS.md) first.

## Features

| Area | What you get |
|---|---|
| **Dashboard** | Total tests, pass rate, open bugs by severity, story coverage, and a filterable test run table |
| **Test repository** | Nested folders with drag and drop, tags, priorities, versioned steps, test cycles |
| **Bulk upload** | Drag and drop several XLSX, CSV or JSON files; column mapping, preview, per-row rejection reasons, templates |
| **Scheduling** | Deterministic proposals (skills, leave, holidays, dependencies), PM approval, calendar, missed-test detection |
| **Execution** | Step-by-step runner, `P` / `F` / `B` shortcuts, one-click bug from a failed step, evidence upload |
| **Defects & board** | Kanban board, controlled defect workflow, comments, links, retest-only verification |
| **Traceability** | Requirement → test case → latest result → defects |
| **Reports & billing** | Trends, coverage, workload, configurable monthly calculation, CSV and Excel export |
| **Governance** | Organizations, invitations, six project roles, append-only audit log |
| **Experience** | Responsive layout, dark mode, `Ctrl/Cmd + K` command palette, hand-drawn icons, reduced-motion support |

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser: React, TypeScript, Vite"]
    UI["Screens<br/>Tailwind, Recharts, FullCalendar"]
    Q["TanStack Query<br/>cache and refresh"]
    UI <--> Q
  end
  subgraph SB["Supabase"]
    AUTH["Auth"]
    API["Data API and RPC"]
    RT["Realtime"]
    ST["Private Storage<br/>evidence files"]
    subgraph PG["PostgreSQL"]
      RLS["Row Level Security<br/>and column grants"]
      FN["Workflow functions<br/>and triggers"]
      CRON["pg_cron<br/>missed tests"]
      AUDIT["Audit log"]
    end
  end
  Q --> AUTH
  Q --> API
  Q --> ST
  RT --> Q
  API --> RLS --> FN --> AUDIT
  CRON --> FN
```

The browser is never trusted: the rules about who may read or change data are enforced in the database. See [Architecture](docs/ARCHITECTURE.md) and [Database](docs/DATABASE.md).

## Testing lifecycle

```mermaid
flowchart TD
  A["1. Create project, folders, requirements"] --> B["2. Write or import test cases"]
  B --> C["3. Propose schedule"]
  C --> D{"PM approves?"}
  D -- No --> C
  D -- Yes --> E["4. Run test"]
  E --> F{"Result"}
  F -- Pass --> K["6. Reports and monthly calculation"]
  F -- Fail --> G["Defect: open, analysis, fix in progress"]
  G --> H["Ready for retest"]
  H --> I["5. Retest"]
  I -- Fail --> J["Reopened"] --> G
  I -- Pass --> L["Verified, then closed by PM or QA lead"]
  L --> K
```

## Roles

| Capability | Admin | PM | QA lead | Tester | Developer | Client |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Edit and import test cases | ✓ | ✓ | ✓ | | | |
| Plan schedules | ✓ | ✓ | ✓ | | | |
| Approve schedules and billing | ✓ | ✓ | | | | |
| Run tests | ✓ | ✓ | ✓ | ✓ | | |
| Change severity, close defects | ✓ | ✓ | ✓ | | | |
| View project summaries | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

This is a summary. The exact rules are in the [permission matrix](docs/RLS_PERMISSION_MATRIX.md).

## Walkthrough

1. **Sign up and create an organization.** Invite teammates by email under *Organization*. No email is sent: they register with that address.
2. **Create a project** under *Projects*, or press **Load sample project** for a demo store with test cases, cycles and bugs.
3. **Set up the project** in *Settings*: members and roles, requirements, environments, holidays and leave.
4. **Build the repository** in *Test Repository*: folders, cases with preconditions and steps, or use *Bulk Upload* (also a button on the repository page).
5. **Schedule** with *Generate proposal*; a PM approves it from the list view.
6. **Execute** in *Test Execution*. Mark steps `P`, `F` or `B`, attach evidence, then finish the run.
7. **Fix and retest.** A developer moves the defect to *Ready for retest*; a tester runs it from the retest queue.
8. **Review** *Dashboard*, *Traceability* and *Reports*. Calculate the month under *Billing*.

## Sample data

The [sample-data](sample-data/README.md) folder holds ready-made files for a fictional online store: 50 test cases (CSV, Excel and JSON), folders, requirements, environments, holidays and a file with deliberate mistakes. Follow the order in its README.

## Getting started

Requirements: Node.js, npm and a Supabase project.

1. `npm install`
2. Set up the database as described in [Deployment](docs/DEPLOYMENT.md). For an empty project, run `supabase/setup_all.sql` once in the SQL Editor.
3. Copy `.env.example` to `.env.local` and add the project URL and **publishable** key. Never use the secret or service-role key.
4. `npm run dev`, then open http://localhost:5173

## Quality checks

| Command | What it does |
|---|---|
| `npm run typecheck` | Strict TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Unit and database tests on an in-process Postgres |
| `npm run test:e2e` | Browser tests with a stubbed API (needs Microsoft Edge) |
| `npm run build` | Production build into `dist/` |

## Project layout

```text
src/
  components/   shared UI, layout, icons, motion
  features/     screens by area (tests, schedule, execute, items, ...)
  lib/          Supabase client, scheduler, importer, coverage
supabase/
  migrations/   schema, security and workflow, applied in order
  tests/        pgTAP checks
tests/          unit, database and browser tests
docs/           design, security and operations notes
```

## Documentation

[Audit](docs/CODEBASE_AUDIT.md) · [Roadmap](docs/IMPLEMENTATION_ROADMAP.md) · [Manual workflow](docs/MANUAL_WORKFLOW_ANALYSIS.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Permissions](docs/RLS_PERMISSION_MATRIX.md) · [Security](docs/SECURITY_REVIEW.md) · [Testing](docs/TESTING_REPORT.md) · [Deployment](docs/DEPLOYMENT.md) · [Limitations](docs/KNOWN_LIMITATIONS.md)
