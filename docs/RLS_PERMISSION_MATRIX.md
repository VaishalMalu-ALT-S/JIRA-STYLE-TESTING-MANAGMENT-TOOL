# Permission matrix

R = read, W = write. Organization owners and admins act as project admin on every project in their organization. Disabled members lose all access.

| Data | Admin | PM | QA lead | Tester | Developer | Client |
|---|---|---|---|---|---|---|
| Project settings | RW (create too) | RW | R | R | R | R |
| Project members | RW | RW, not own or admins | R | R | R | R |
| Modules, requirements, environments | RW | RW | RW | R | R | R |
| Holidays, workflow transitions | RW | RW | R | R | R | R |
| Leave, test sets | RW | RW | RW | R | R | — |
| Test cases, import | RW | RW | RW | R | R | — |
| Propose schedules | W | W | W | — | — | — |
| Approve, reschedule, excuse | W | W | — | — | — | — |
| Execute | own runs | own runs | own runs | own runs | — | — |
| Work items | RW | RW | RW | RW | RW | bugs R if enabled |
| Change severity, close defect | W | W | W | — | — | — |
| Comments, attachments, evidence | RW | RW | RW | RW | RW | — |
| Billing rules, run and approve | RW | RW | — | — | — | — |
| Monthly calculations | R | R | approved R | approved R | approved R | approved R |
| Audit log | R | R | — | — | — | — |
| Dashboard aggregates | R | R | R | R | R | R, no workload; defects if enabled |
| Notifications, saved filters | own | own | own | own | own | own |

A scheduled run can be executed only by its assignee. Anonymous users have no access. Audit history, completed runs and evidence files cannot be edited or deleted by any client role.
