import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

/**
 * TEST ONLY. A real Postgres in memory with the project's migrations, plus the parts of Supabase they rely
 * on: its roles, auth.users, and auth.uid() reading the signed-in user from the request.
 */
const SUPABASE_PARTS = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`

export async function createDatabase() {
  const db = new PGlite()
  await db.exec(SUPABASE_PARTS)
  const folder = new URL('../migrations/', import.meta.url)
  for (const file of (await readdir(folder)).sort()) await db.exec(await readFile(new URL(file, folder), 'utf8'))
  return db
}

/** Runs a query the way the API does: as `anon`, or as a signed-in user. */
export const queryAs = (db, userId, sql, params = []) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [userId ? JSON.stringify({ sub: userId, role: 'authenticated' }) : ''])
  await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
  return (await tx.query(sql, params)).rows
})
