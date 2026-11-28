import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const migration = (name: string) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');
const count = async (db: PGlite, sql: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`)).rows[0].n;

async function setup(withLegacy: boolean) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated, anon, service_role;
    create function auth.role() returns text language sql stable as $$select current_user::text$$;
    grant execute on function auth.uid(), auth.role() to authenticated, anon, service_role;`);
  if (withLegacy) {
    await db.exec(`create table public.users(id uuid primary key default gen_random_uuid(), email text);
      create table public.email_queue(id serial primary key, user_id uuid references public.users(id), template_id text);
      create table public.email_logs(id serial primary key, user_id uuid references public.users(id), template_id text);`);
  }
  for (const name of ['20260906152400_profiles_and_focus_sessions.sql', '20260909021700_billing_rls_and_indexes.sql', '20260911000000_account_deletion.sql']) {
    await db.exec(migration(name));
  }
  return db;
}

async function seed(db: PGlite, legacy: boolean) {
  await db.exec(`insert into auth.users(id,email) values
    ('00000000-0000-4000-8000-000000000001','Owner@Example.invalid'),
    ('00000000-0000-4000-8000-000000000002','other@example.invalid');
    insert into public.billing_statuses(email,premium_active) values ('owner@example.invalid',true),('other@example.invalid',true);
    insert into public.customers(id,email) values ('10000000-0000-4000-8000-000000000001','owner@example.invalid'),('10000000-0000-4000-8000-000000000002','other@example.invalid');
    insert into public.subscriptions(customer_id,status) values ('10000000-0000-4000-8000-000000000001','active'),('10000000-0000-4000-8000-000000000002','active');`);
  if (legacy) {
    await db.exec(`insert into public.users(id,email) values ('20000000-0000-4000-8000-000000000001','OWNER@example.invalid'),('20000000-0000-4000-8000-000000000002','other@example.invalid');
      insert into public.email_queue(user_id,template_id) values ('20000000-0000-4000-8000-000000000001','t'),('20000000-0000-4000-8000-000000000002','t');
      insert into public.email_logs(user_id,template_id) values ('20000000-0000-4000-8000-000000000001','t'),('20000000-0000-4000-8000-000000000002','t');`);
  }
}

test('delete_own_account removes the caller across billing and legacy tables and keeps other accounts', async () => {
  const db = await setup(true);
  try {
    await seed(db, true);
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);`);
    await db.exec('select public.delete_own_account()');
    await db.exec('reset role');
    assert.equal(await count(db, "auth.users where lower(email)='owner@example.invalid'"), 0);
    assert.equal(await count(db, 'public.profiles'), 1);
    for (const table of ['billing_statuses', 'customers']) assert.equal(await count(db, `public.${table} where lower(email)='owner@example.invalid'`), 0, table);
    assert.equal(await count(db, 'public.billing_statuses'), 1);
    assert.equal(await count(db, 'public.customers'), 1);
    assert.equal(await count(db, 'public.subscriptions'), 1);
    assert.equal(await count(db, 'public.users'), 1);
    assert.equal(await count(db, 'public.email_queue'), 1);
    assert.equal(await count(db, 'public.email_logs'), 1);
  } finally { await db.close(); }
});

test('purge works without the legacy tables, can run twice, and clients cannot call it', async () => {
  const db = await setup(false);
  try {
    await seed(db, false);
    await db.exec('set role authenticated');
    await assert.rejects(db.exec("select public.purge_account_email_data('other@example.invalid')"), /permission denied/);
    await db.exec('reset role; set role service_role');
    await db.exec("select public.purge_account_email_data('OTHER@example.invalid'); select public.purge_account_email_data('other@example.invalid'); select public.purge_account_email_data('')");
    await db.exec('reset role');
    assert.equal(await count(db, "public.billing_statuses where email='other@example.invalid'"), 0);
    assert.equal(await count(db, 'public.billing_statuses'), 1);
    assert.equal(await count(db, 'public.subscriptions'), 1);
  } finally { await db.close(); }
});
