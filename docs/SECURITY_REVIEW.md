# Security review

A self-review by the author, not an independent audit.

## In place
- RLS on every public table; explicit grants; nothing granted to anonymous users.
- Authorization read from tables, never from user-editable metadata.
- Functions use `set search_path = ''`; internal functions are not executable by clients.
- Private `evidence` bucket, 10 MB and MIME limits, random object names, 60-second signed download links.
- Only the publishable key is used in the browser. No Edge Function or secret key.
- CSV exports neutralise spreadsheet formulas.

## Open
| Severity | Item |
|---|---|
| High | Policies are tested on PGlite with stand-in `auth` and `storage` schemas, not on Supabase itself. Re-run `supabase test db` and the Security Advisor there |
| High | **Email confirmation must stay on.** With it off, anyone could register an invited address and join that organization |
| Medium | Privileged RPCs are `security definer` in the exposed `public` schema. Supabase advises an unexposed schema. Each checks the caller and is revoked from `anon` |
| Medium | File type is checked by declared MIME type; content is not scanned |
| Medium | No application rate limiting beyond Supabase's own limits and a cap of five owned organizations |
| Low | Staff can edit any work item in their project (severity and closure are restricted) |
| Low | `npm audit`: 4 moderate advisories through `write-excel-file`'s Node-only dependency (`minimatch`); the app imports the browser build |
