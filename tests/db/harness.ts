import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'

// Minimal stand-ins for the Supabase-managed auth and storage schemas.
const SHIM = `
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated; grant select, insert, update, delete on storage.objects to authenticated;
`

export async function createDb(db: PGlite = new PGlite()) {
  await db.exec(SHIM)
  for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'))

  const user = async (email: string) =>
    (await db.query<{ id: string }>('insert into auth.users(email, email_confirmed_at) values ($1, now()) returning id', [email])).rows[0].id

  /** Run a statement as a signed-in user, with RLS applied. */
  async function as<T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid])
    await db.exec('set role authenticated')
    try {
      return (await db.query<T>(sql, params)).rows
    } finally {
      await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false)")
    }
  }
  return { db, user, as }
}
