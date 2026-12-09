# Manual workflow analysis

No current process was observed or measured. "Current manual effort" is the typical spreadsheet-based practice and should be confirmed with the team.

| Workflow | Current manual effort | Problem | Automation in the system | Human approval |
|---|---|---|---|---|
| Creating many test cases | Type one at a time | Slow, inconsistent | Bulk import up to 2000 | Preview and confirm |
| Formatting scripts | Rework spreadsheets | Column mismatches | Templates, column detection and mapping, validation | Mapping |
| Assigning testers | PM decides per test | Uneven load | Rule-based proposal | PM approves |
| Finding availability | Ask each tester | Out of date | Leave, holidays, hours and bookings in the planner | — |
| Detecting conflicts | Compare calendars | Missed clashes | Database check on approval | Override needs a reason |
| Next due date | Count calendar days | Lands on holidays | Calculator (not recurring scheduling) | PM |
| Tracking missed tests | Review lists | Noticed late | Job every 5 minutes | Reschedule or excuse |
| Notifying managers | Messages | Forgotten | In-app notifications | — |
| Creating defects | Copy from test sheet | Lost detail | Created or linked on failure | Tester sets severity |
| Developer follow-up | Chase by chat | No history | Assignment notices, board, activity | — |
| Retest assignment | Remember fixed bugs | Fixes unverified | Retest queue and retest planning | PM approves schedule; PM or QA closes |
| Updating dashboards | Rebuild charts | Stale | Computed from live rows | — |
| Monthly reports | Collate by hand | Error-prone | CSV/Excel export | Review |
| Billable activity | Count runs | Disputes | Monthly calculation | PM approves runs and months |
| Project history | Email trail | Gaps | Append-only audit log and versions | — |

## Efficiency measures
Recorded today: per import, counts of created, updated, skipped and failed cases and processing time (Billing page). Tester utilisation is shown when generating a proposal. Manual-action counts and rework are not measured, so no time-saving figure is claimed.
