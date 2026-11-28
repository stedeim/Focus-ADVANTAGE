import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('notification migration enforces ownership, idempotency, leases and account deletion cascade', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create function auth.role() returns text language sql stable as $$select current_user::text$$;
      grant usage on schema auth to authenticated, anon, service_role;
      grant execute on function auth.uid(), auth.role() to authenticated, anon, service_role;`);
    for (const name of ['20260906152400_profiles_and_focus_sessions.sql', '20260909021700_billing_rls_and_indexes.sql', '20261120030625_account_email_services.sql']) {
      await db.exec(readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8'));
    }
    await db.exec(`insert into auth.users(id,email,email_confirmed_at) values
      ('00000000-0000-4000-8000-000000000001','a@example.invalid',now()),
      ('00000000-0000-4000-8000-000000000002','b@example.invalid',null);
      update auth.users set email_confirmed_at=now() where email='b@example.invalid';
      update auth.users set email_confirmed_at=now() where email='b@example.invalid';`);
    assert.equal((await db.query<{ count: number }>("select count(*)::int as count from public.notification_queue where template='welcome'")).rows[0].count, 2);
    await db.exec(`insert into public.email_preferences(user_id,tips) values
      ('00000000-0000-4000-8000-000000000001',true),('00000000-0000-4000-8000-000000000002',false);
      set role authenticated;
      select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);`);
    assert.equal((await db.query<{ count: number }>('select count(*)::int as count from public.email_preferences')).rows[0].count, 1);
    await assert.rejects(db.query('select * from public.claim_notification_jobs(10)'), /permission denied/);
    await assert.rejects(db.exec('update public.email_preferences set tips=false'), /permission denied/);
    await assert.rejects(db.query('select * from public.notification_queue'), /permission denied/);
    await db.exec('reset role');
    const first = await db.query<{ id: string; lease_id: string }>('select * from public.claim_notification_jobs(10)');
    assert.equal(first.rows.length, 2);
    assert.equal((await db.query('select * from public.claim_notification_jobs(10)')).rows.length, 0);
    await db.query("update public.notification_queue set locked_until=now()-interval '1 minute' where id=$1", [first.rows[0].id]);
    const retried = await db.query<{ lease_id: string }>('select * from public.claim_notification_jobs(10)');
    assert.equal(retried.rows.length, 1);
    assert.notEqual(retried.rows[0].lease_id, first.rows[0].lease_id);
    await db.exec("delete from auth.users where id='00000000-0000-4000-8000-000000000001'");
    assert.equal((await db.query<{ count: number }>("select count(*)::int as count from public.notification_queue where user_id='00000000-0000-4000-8000-000000000001'")).rows[0].count, 0);
  } finally { await db.close(); }
});
