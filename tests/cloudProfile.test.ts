import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { ensureProfile, fetchFocusHistory, recordFocusSession, saveProfile } from '../src/services/cloudProfile';

const user = { id: 'synthetic-a', email: 'member@example.invalid', user_metadata: { name: 'Fixture Member' } } as User;
const row = {
  id: user.id, email: user.email!, name: 'Fixture Member',
  onboarding: null, current_mission: null, last_review: null, streak: 0, premium_active: false,
};

type Result = { data?: Record<string, unknown> | Record<string, unknown>[] | null; error?: { code?: string } | null };
function fixture(results: Result[]) {
  const calls: { table: string; method: string; arguments: unknown[] }[] = [];
  const client = {
    from(table: string) {
      const chain = {
        select: (...args: unknown[]) => record('select', args),
        order: (...args: unknown[]) => record('order', args),
        limit: (...args: unknown[]) => record('limit', args),
        eq: (...args: unknown[]) => record('eq', args),
        update: (...args: unknown[]) => record('update', args),
        insert: (...args: unknown[]) => record('insert', args),
        maybeSingle: () => take(),
        then: (resolve: (result: Result) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve().then(take).then(resolve, reject),
      };
      function record(method: string, args: unknown[]) {
        calls.push({ table, method, arguments: args });
        return chain;
      }
      function take() {
        assert.ok(results.length, 'Unexpected extra operation');
        return results.shift()!;
      }
      return chain;
    },
  } as unknown as Pick<SupabaseClient, 'from'>;
  return { client, calls };
}

test('a profile read failure never creates or overwrites a row', async () => {
  const { client, calls } = fixture([{ error: { code: 'read-failed' } }]);
  await assert.rejects(ensureProfile(user, client), /load/);
  assert.deepEqual(calls.map(({ method }) => method), ['select', 'eq']);
});

test('a missing profile uses only authenticated identity; defaults are returned from the database', async () => {
  const { client, calls } = fixture([{ data: null }, { data: row }]);
  assert.deepEqual(await ensureProfile(user, client), row);
  assert.deepEqual(calls.find(({ method }) => method === 'insert')?.arguments, [
    { id: user.id, email: user.email, name: 'Fixture Member' },
  ]);
});

test('an existing profile keeps null/false/zero and is not rewritten', async () => {
  const existing = { ...row, name: null, email: null };
  const { client, calls } = fixture([{ data: existing }]);
  assert.deepEqual(await ensureProfile(user, client), existing);
  assert.deepEqual(calls.map(({ method }) => method), ['select', 'eq']);
});

test('an insert collision rereads the concurrently created profile', async () => {
  const existing = { ...row, current_mission: 'Existing mission' };
  const { client } = fixture([{ data: null }, { error: { code: '23505' } }, { data: existing }]);
  assert.deepEqual(await ensureProfile(user, client), existing);
});

test('a returned profile must match the requested owner', async () => {
  const { client } = fixture([{ data: { ...row, id: 'synthetic-b' } }]);
  await assert.rejects(ensureProfile(user, client), /owner/);
});

test('an update returns false for no row, a different owner, or an error', async () => {
  for (const result of [{ data: null }, { data: { id: 'synthetic-b' } }, { error: {} }]) {
    const { client } = fixture([result]);
    assert.equal(await saveProfile(user.id, { current_mission: 'fixture' }, client), false);
  }
});

test('an update confirms its own returned row and does not include entitlement fields', async () => {
  const { client, calls } = fixture([{ data: { id: user.id } }]);
  const input = { current_mission: null, premium_active: true, email: 'other@example.invalid' };
  assert.equal(await saveProfile(user.id, input, client), true);
  const update = calls.find(({ method }) => method === 'update')?.arguments[0] as Record<string, unknown>;
  assert.deepEqual(Object.keys(update).sort(), ['current_mission', 'updated_at']);
  assert.equal(update.current_mission, null);
});

const session = {
  sessionId: 'synthetic-session', userId: user.id, mission: 'Former mission',
  durationSeconds: 30, completedAt: 1_800_000_000_000, streak: 2,
};

test('a repeated session insert does not replay profile updates', async () => {
  const { client, calls } = fixture([{ error: { code: '23505' } }]);
  assert.equal(await recordFocusSession(session, client), true);
  assert.deepEqual(calls.map(({ table }) => table), ['focus_sessions']);
});

test('a recorded session never overwrites the current mission', async () => {
  const { client, calls } = fixture([{}]);
  assert.equal(await recordFocusSession(session, client), true);
  assert.deepEqual(calls.map(({ table, method }) => [table, method]), [['focus_sessions', 'insert']]);
});


test('cloud history checks ownership, duration and date before exposing records', async () => {
  const session = { id: 'fixture-id', user_id: user.id, mission: 'Fixture', duration_seconds: 1500, completed_at: '2026-11-19T12:00:00.000Z' };
  const { client, calls } = fixture([{ data: [session] }]);
  const history = await fetchFocusHistory(user.id, client);
  assert.equal(history[0].fullBlock, true);
  assert.deepEqual(calls.find((call) => call.method === 'eq')?.arguments, ['user_id', user.id]);
  for (const patch of [{ user_id: 'other-owner' }, { completed_at: 'invalid' }, { duration_seconds: -1 }]) {
    const other = fixture([{ data: [{ ...session, ...patch }] }]);
    await assert.rejects(fetchFocusHistory(user.id, other.client));
  }
});
