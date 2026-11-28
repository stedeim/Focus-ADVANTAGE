import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { localDay, minutesLabel, readPremiumWorkspace, summarizeSessions, updatePremiumWorkspace, weekStart } from '../src/lib/premiumWorkspace';
import { createPremiumHandler } from '../supabase/functions/premium-tools/handler';

test('Premium personal tools load and save only the signed-in owner’s workspace', () => {
  const existing = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  } });
  try {
    updatePremiumWorkspace('user:a', current => ({ ...current, notes: [{ id: 'one', text: 'Private focus note' }] }));
    updatePremiumWorkspace('user:b', current => ({ ...current, weeks: [1] }));
    updatePremiumWorkspace('user:a', current => ({ ...current, lockIn: { date: '2026-11-19', priority: 'Write', barrier: '', setup: [] } }));
    assert.equal(readPremiumWorkspace('user:a').notes[0].text, 'Private focus note');
    assert.equal(readPremiumWorkspace('user:a').lockIn?.priority, 'Write');
    assert.deepEqual(readPremiumWorkspace('user:a').weeks, []);
    assert.deepEqual(readPremiumWorkspace('user:b').notes, []);
    assert.deepEqual(readPremiumWorkspace('user:b').weeks, [1]);
  } finally {
    if (existing) Object.defineProperty(globalThis, 'localStorage', existing);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('analytics count actual in-range sessions, full blocks and active dates', () => {
  const now = new Date(2026, 10, 20, 10);
  const dates = [new Date(2026, 10, 15, 12), new Date(2026, 10, 15, 15), now, new Date(2026, 10, 13, 12), new Date(2026, 10, 20, 11)];
  const totals = summarizeSessions(dates.map((completedAt, index) => ({
    id: String(index), mission: 'Fixture', durationSeconds: index === 1 ? 30 : 1500,
    completedAt: completedAt.getTime(), fullBlock: index !== 1,
  })), 7, now);
  assert.deepEqual([totals.sessions, totals.fullBlocks, totals.activeDays, totals.seconds], [3, 2, 2, 3030]);
  assert.equal(totals.buckets[0].date, '2026-11-14');
  assert.equal(totals.buckets.at(-1)?.date, localDay(now));
  assert.equal(weekStart(now), '2026-11-16');
  assert.equal(minutesLabel(30), '<1 min');
  assert.equal(summarizeSessions([], 30, now).activeDays, 0);
});

test('Premium network actions require a verified paid account and ignore submitted identity', async () => {
  const identity = { id: 'verified-id', email: 'owner@example.invalid' };
  const calls: string[] = [];
  const handler = createPremiumHandler({
    authenticate: async request => request.headers.has('authorization') ? identity : null,
    hasPremium: async () => calls.includes('paid'),
    run: async (member, payload) => { calls.push(member.id); return Response.json({ action: payload.action }); },
    json: (value, status = 200) => Response.json(value, { status }),
    cors: {},
  });
  const request = (signedIn: boolean) => new Request('https://fixture.invalid/premium-tools', {
    method: 'POST', headers: signedIn ? { authorization: 'Bearer fixture' } : {},
    body: JSON.stringify({ action: 'circle_read', id: 'wrong-owner', premium: true }),
  });
  assert.equal((await handler(request(false))).status, 401);
  assert.equal((await handler(request(true))).status, 403);
  assert.deepEqual(calls, []);
  calls.push('paid');
  assert.deepEqual(await (await handler(request(true))).json(), { action: 'circle_read' });
  assert.deepEqual(calls, ['paid', 'verified-id']);
  const oversized = await handler(new Request('https://fixture.invalid/premium-tools', {
    method: 'POST',
    headers: { authorization: 'Bearer fixture' },
    body: JSON.stringify({ action: 'coach', message: '🙂'.repeat(2_200) }),
  }));
  assert.equal(oversized.status, 413);
  assert.deepEqual(calls, ['paid', 'verified-id']);
});

test('Premium SQL enforces service-only access, circle membership and the daily coach limit', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      insert into auth.users select ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid from generate_series(1, 10) i;`);
    await db.exec(readFileSync(new URL('../supabase/migrations/20261120043243_premium_tools.sql', import.meta.url), 'utf8'));
    const owner = '00000000-0000-4000-8000-000000000001';
    const other = '00000000-0000-4000-8000-000000000002';
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from public.premium_circle_posts'), /permission denied/);
    await assert.rejects(db.query('select public.reserve_premium_coach_turn($1)', [owner]), /permission denied/);
    await db.exec('set role service_role');
    const create = (await db.query<{ ok: boolean }>('select public.create_premium_circle($1,$2,$3) as ok', [owner, 'Quiet Hours', 'One'])).rows[0];
    assert.equal(create.ok, true);
    const circle = (await db.query<{ id: string; invite_code: string }>('select id,invite_code from public.premium_circles')).rows[0];
    const join = async (id: string, code: string) => (await db.query<{ ok: boolean }>('select public.join_premium_circle($1,$2,$3) as ok', [id, code, 'Member'])).rows[0].ok;
    assert.equal(await join(other, '00000000-0000-4000-8000-000000000099'), false);
    await assert.rejects(db.query('insert into public.premium_circle_posts select gen_random_uuid(),$1,$2,$3', [circle.id, other, 'Not a member']), /foreign key/);
    for (let i = 2; i <= 8; i++) assert.equal(await join(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, circle.invite_code), true);
    assert.equal(await join('00000000-0000-4000-8000-000000000009', circle.invite_code), false);
    await db.query('insert into public.premium_circle_posts select gen_random_uuid(),$1,$2,$3', [circle.id, other, 'A member']);
    const turn = async () => (await db.query<{ ok: boolean }>('select public.reserve_premium_coach_turn($1) as ok', [owner])).rows[0].ok;
    for (let i = 0; i < 10; i++) assert.equal(await turn(), true);
    assert.equal(await turn(), false);
    await db.query('update public.premium_coach_usage set day = day - 1 where user_id=$1', [owner]);
    assert.equal(await turn(), true);
    await db.exec('reset role');
    await db.query('delete from auth.users where id=$1', [other]);
    assert.equal((await db.query('select * from public.premium_circle_posts')).rows.length, 0);
    await db.query('delete from auth.users where id=$1', [owner]);
    assert.equal((await db.query('select * from public.premium_circle_members')).rows.length, 0);
    assert.equal((await db.query('select * from public.premium_coach_usage')).rows.length, 0);
  } finally {
    await db.close();
  }
});
