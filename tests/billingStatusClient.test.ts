import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchBillingStatus } from '../src/services/billing';

type InvokeArgs = {
  name: string;
  options: {
    method: string;
    body: unknown;
    headers: { Authorization?: string };
  };
};

function fakeClient(options: {
  session?: { access_token?: string } | null;
  sessionError?: Error;
  invokeResult?: { data: unknown; error: unknown };
  invokeError?: Error;
  calls?: InvokeArgs[];
}) {
  const calls = options.calls ?? [];
  return {
    auth: {
      getSession: async () => {
        if (options.sessionError) {
          throw options.sessionError;
        }
        return { data: { session: options.session ?? null } };
      },
    },
    functions: {
      invoke: async (name: string, invokeOptions: InvokeArgs['options']) => {
        calls.push({ name, options: invokeOptions });
        if (options.invokeError) {
          throw options.invokeError;
        }
        return options.invokeResult ?? { data: { premium_active: false, current_period_end: null }, error: null };
      },
    },
  };
}

test('missing client or session is not a server grant', async () => {
  assert.equal(await fetchBillingStatus(null), null);

  const calls: InvokeArgs[] = [];
  const noSession = fakeClient({ session: null, calls });
  assert.equal(await fetchBillingStatus(noSession), null);

  const emptyToken = fakeClient({ session: { access_token: '' }, calls });
  assert.equal(await fetchBillingStatus(emptyToken), null);
  assert.equal(calls.length, 0);
});

test('sends the session JWT, no email, and reads the public contract', async () => {
  const calls: InvokeArgs[] = [];
  const client = fakeClient({
    session: { access_token: 'test-access-token' },
    invokeResult: {
      data: {
        premium_active: true,
        current_period_end: '2026-12-31T00:00:00.000Z',
        email: 'should-be-ignored@example.invalid',
        stripe_customer_id: 'cus_ignored',
      },
      error: null,
    },
    calls,
  });

  assert.equal(await fetchBillingStatus(client), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'billing-status');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(calls[0].options.body, {});
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-access-token');
  assert.equal(
    Object.prototype.hasOwnProperty.call(calls[0].options.body, 'email'),
    false,
  );
});

test('a 200 body with premium_active false or a missing field is not premium', async () => {
  const free = fakeClient({
    session: { access_token: 'token' },
    invokeResult: { data: { premium_active: false, current_period_end: null }, error: null },
  });
  assert.equal(await fetchBillingStatus(free), false);

  const missing = fakeClient({
    session: { access_token: 'token' },
    invokeResult: { data: { current_period_end: '2026-12-31T00:00:00.000Z' }, error: null },
  });
  assert.equal(await fetchBillingStatus(missing), false);
});

test('a non-200, malformed body, or thrown error does not crash and is not a grant', async () => {
  const failed = fakeClient({
    session: { access_token: 'token' },
    invokeResult: { data: { premium_active: true }, error: { status: 401, message: 'Unauthorized' } },
  });
  assert.equal(await fetchBillingStatus(failed), null);

  const empty = fakeClient({
    session: { access_token: 'token' },
    invokeResult: { data: null, error: null },
  });
  assert.equal(await fetchBillingStatus(empty), null);

  const malformed = fakeClient({
    session: { access_token: 'token' },
    invokeResult: { data: 'not-json-object', error: null },
  });
  assert.equal(await fetchBillingStatus(malformed), null);

  const sessionBoom = fakeClient({ sessionError: new Error('session failed') });
  assert.equal(await fetchBillingStatus(sessionBoom), null);

  const invokeBoom = fakeClient({
    session: { access_token: 'token' },
    invokeError: new Error('network down'),
  });
  assert.equal(await fetchBillingStatus(invokeBoom), null);
});
