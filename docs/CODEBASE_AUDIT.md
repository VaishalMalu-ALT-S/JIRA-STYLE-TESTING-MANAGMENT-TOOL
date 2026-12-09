# Codebase audit

At the start (December 2026) the project folder was empty. There was no source code, no `Testing_Management_System_Supabase_Setup.sql` and no UI reference images. The owner chose to build from scratch from the written requirements. So there was no existing functionality to preserve and no supplied schema to validate.

If an earlier codebase or SQL file turns up, compare it with this one before applying either to a database that holds data.

## Current open issues

| Severity | Issue |
|---|---|
| Medium | QA lead restrictions, Realtime and password reset are unverified on a real Supabase project |
| High | No automated end-to-end test against a real backend |
| High | Lists are not paged on the server; Supabase's row cap (1000 by default) would silently truncate large lists |
| Medium | `security definer` RPCs live in the exposed `public` schema (see Security review) |
| Medium | A run started before its deadline and never completed is never marked missed |
| Low | Main JavaScript bundle is above 500 kB |

The full list is in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
