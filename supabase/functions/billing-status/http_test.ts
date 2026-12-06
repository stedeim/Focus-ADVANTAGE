import { handleBillingRequest } from './handler.ts';
import {
  DEV_ORIGINS,
  PRODUCTION_ORIGINS,
  authenticate,
  billingLookupKey,
  identityFromAuthGetUser,
  corsHeadersFor,
  devOriginsEnabled,
  hasSuppliedEmail,
  publicBillingStatus,
  type VerifiedIdentity,
} from './http.ts';

const CONFIRMED_AT = '2026-01-01T00:00:00.000Z';

function confirmedUser(overrides: Partial<VerifiedIdentity> = {}): VerifiedIdentity {
  return {
    id: 'user-1',
    email: 'person@example.com',
    emailConfirmedAt: CONFIRMED_AT,
    ...overrides,
  };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEquals(actual: unknown, expected: unknown, message: string) {
  const left = JSON.stringify(actual);
  const right = JSON.stringify(expected);
  if (left !== right) {
    throw new Error(`${message}: ${left} !== ${right}`);
  }
}

Deno.test('CORS production allowlist is the default and dev origins need the flag', () => {
  assertEquals(devOriginsEnabled(undefined), false, 'unset');
  assertEquals(devOriginsEnabled(null), false, 'null');
  assertEquals(devOriginsEnabled(''), false, 'empty');
  assertEquals(devOriginsEnabled('false'), false, 'false');
  assertEquals(devOriginsEnabled('TRUE'), false, 'uppercase is not true');
  assertEquals(devOriginsEnabled(' true '), true, 'trimmed true');

  for (const origin of PRODUCTION_ORIGINS) {
    const headers = corsHeadersFor(origin, false);
    assertEquals(headers.get('Access-Control-Allow-Origin'), origin, origin);
    assertEquals(headers.get('Vary'), 'Origin', `${origin} vary`);
  }

  for (const origin of [...DEV_ORIGINS, 'app://localhost', 'https://evil.example', null]) {
    const headers = corsHeadersFor(origin, false);
    assert(headers.get('Access-Control-Allow-Origin') === null, `default blocks ${origin}`);
    assertEquals(headers.get('Vary'), 'Origin', `vary ${origin}`);
  }

  for (const origin of DEV_ORIGINS) {
    assertEquals(corsHeadersFor(origin, true).get('Access-Control-Allow-Origin'), origin, `dev ${origin}`);
  }

  assert(corsHeadersFor('app://localhost', true).get('Access-Control-Allow-Origin') === null, 'app scheme stays off');
  assert(corsHeadersFor('https://evil.example', true).get('Access-Control-Allow-Origin') === null, 'evil stays off');
  assertEquals(
    corsHeadersFor('https://focusadvantage.io', true).get('Access-Control-Allow-Origin'),
    'https://focusadvantage.io',
    'production still allowed when dev is on',
  );
});

Deno.test('authenticate requires a bearer token and the verified user email', async () => {
  const calls: string[] = [];
  const verify = (token: string) => {
    calls.push(token);
    return Promise.resolve(confirmedUser({ email: ' Person@Example.com ' }));
  };

  assertEquals(await authenticate(null, verify), { ok: false }, 'missing header');
  assertEquals(await authenticate('Bearer', verify), { ok: false }, 'empty bearer');
  assertEquals(await authenticate('Basic abc', verify), { ok: false }, 'non-bearer');
  assertEquals(calls, [], 'verify must not run without a token');

  assertEquals(
    await authenticate('Bearer good-token', async () => null),
    { ok: false },
    'invalid token',
  );
  assertEquals(
    await authenticate('Bearer good-token', async () => confirmedUser({ email: null })),
    { ok: false },
    'user without email',
  );
  assertEquals(
    await authenticate('Bearer good-token', async () => confirmedUser({ id: '', email: 'a@b.co' })),
    { ok: false },
    'user without id',
  );

  const ok = await authenticate('Bearer good-token', verify);
  assertEquals(ok, { ok: true, userId: 'user-1', email: 'person@example.com' }, 'verified email');
  assertEquals(calls, ['good-token'], 'token forwarded once');

  let threw = false;
  try {
    await authenticate('Bearer good-token', () => Promise.reject(new Error('auth down')));
  } catch (error) {
    threw = error instanceof Error && error.message === 'auth down';
  }
  assert(threw, 'verifier failures propagate');
});

Deno.test('invalid token stays 401 and a transient getUser failure is 500', async () => {
  assertEquals(
    identityFromAuthGetUser({ data: { user: null }, error: { name: 'AuthApiError', status: 401 } }),
    null,
    'expired token',
  );
  assertEquals(
    identityFromAuthGetUser({ data: { user: null }, error: { name: 'AuthApiError', status: 403 } }),
    null,
    'forbidden token',
  );
  assertEquals(
    identityFromAuthGetUser({ data: { user: null }, error: null }),
    null,
    'no user',
  );

  const confirmed = identityFromAuthGetUser({
    data: { user: { id: 'user-1', email: 'person@example.com', email_confirmed_at: CONFIRMED_AT } },
    error: null,
  });
  assertEquals(confirmed?.emailConfirmedAt, CONFIRMED_AT, 'confirmed user passes through');

  let rejected = false;
  try {
    identityFromAuthGetUser({ data: { user: null }, error: { name: 'AuthApiError', status: 500 } });
  } catch (error) {
    rejected = typeof error === 'object' && error !== null && 'status' in error && error.status === 500;
  }
  assert(rejected, 'auth 5xx is not a 401');

  const loads: string[] = [];
  const load = () => {
    loads.push('called');
    return Promise.resolve(publicBillingStatus({ premium_active: true }));
  };

  const invalid = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'POST',
      headers: { Authorization: 'Bearer bad-token' },
      body: '{}',
    }),
    {
      allowDevOrigins: false,
      load,
      verify: async () => identityFromAuthGetUser({
        data: { user: null },
        error: { name: 'AuthApiError', status: 401 },
      }),
    },
  );
  assertEquals(invalid.status, 401, 'invalid token status');
  assertEquals(await invalid.json(), { error: 'Unauthorized' }, 'invalid token body');

  const down = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'POST',
      headers: { Authorization: 'Bearer good-token' },
      body: '{}',
    }),
    {
      allowDevOrigins: false,
      load,
      verify: async () => {
        throw new Error('network down');
      },
    },
  );
  assertEquals(down.status, 500, 'transient status');
  assertEquals(await down.json(), { error: 'Failed to fetch billing status' }, 'generic 500 body');
  assertEquals(loads, [], 'lookup skipped');
});

Deno.test('unconfirmed email is 401 and is not looked up', async () => {
  for (const emailConfirmedAt of [null, '', '   ']) {
    assertEquals(
      await authenticate('Bearer good-token', async () => confirmedUser({ emailConfirmedAt })),
      { ok: false },
      `unconfirmed ${JSON.stringify(emailConfirmedAt)}`,
    );
  }

  const loads: string[] = [];
  const response = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'POST',
      headers: { Authorization: 'Bearer good-token', Origin: 'https://focusadvantage.io' },
      body: '{}',
    }),
    {
      verify: async () => confirmedUser({ emailConfirmedAt: null }),
      load: () => {
        loads.push('called');
        return Promise.resolve(publicBillingStatus({ premium_active: true }));
      },
      allowDevOrigins: false,
    },
  );

  assertEquals(response.status, 401, 'unconfirmed status');
  assertEquals(await response.json(), { error: 'Unauthorized' }, 'generic 401 body');
  assertEquals(loads, [], 'lookup skipped');
  assertEquals(response.headers.get('Access-Control-Allow-Origin'), 'https://focusadvantage.io', 'production origin');
});

Deno.test('caller-supplied email is rejected and is not the lookup key', () => {
  const url = new URL('https://example.test/billing-status?email=other@example.com');
  assert(hasSuppliedEmail(url, null), 'query email');
  assert(hasSuppliedEmail(new URL('https://example.test/billing-status?Email='), {}), 'empty query email');
  assert(hasSuppliedEmail(new URL('https://example.test/billing-status'), { email: 'other@example.com' }), 'body email');
  assert(hasSuppliedEmail(new URL('https://example.test/billing-status'), { Email: '' }), 'body Email');
  assert(!hasSuppliedEmail(new URL('https://example.test/billing-status'), {}), 'empty body');
  assert(!hasSuppliedEmail(new URL('https://example.test/billing-status'), null), 'no body');

  const key = billingLookupKey({ id: 'user-1', email: 'person@example.com' });
  assertEquals(key, { column: 'email', value: 'person@example.com' }, 'lookup by verified email');
  let rejected = false;
  try {
    billingLookupKey({ id: '', email: 'person@example.com' });
  } catch {
    rejected = true;
  }
  assert(rejected, 'missing auth user id');
});

Deno.test('handler rejects missing JWT, caller email, and leaked errors', async () => {
  const loads: Array<{ id: string; email: string }> = [];
  const tokens: string[] = [];
  const user = confirmedUser();

  const deps = {
    allowDevOrigins: false,
    verify: (token: string) => {
      tokens.push(token);
      return token === 'good-token' ? Promise.resolve(user) : Promise.resolve(null);
    },
    load: (identity: { id: string; email: string }) => {
      loads.push(identity);
      return Promise.resolve(publicBillingStatus({
        premium_active: true,
        current_period_end: '2026-12-31T00:00:00.000Z',
      }));
    },
  };

  const preflight = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'OPTIONS',
      headers: { Origin: 'https://focusadvantage.io' },
    }),
    deps,
  );
  assertEquals(preflight.status, 204, 'options');
  assertEquals(preflight.headers.get('Access-Control-Allow-Origin'), 'https://focusadvantage.io', 'options acao');
  assertEquals(preflight.headers.get('Vary'), 'Origin', 'options vary');

  const blocked = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    }),
    deps,
  );
  assert(blocked.headers.get('Access-Control-Allow-Origin') === null, 'disallowed options has no ACAO');
  assertEquals(blocked.headers.get('Vary'), 'Origin', 'disallowed vary');

  const get = await handleBillingRequest(new Request('https://example.test/billing-status'), deps);
  assertEquals(get.status, 405, 'get rejected');

  const missing = await handleBillingRequest(
    new Request('https://example.test/billing-status', { method: 'POST', body: JSON.stringify({ email: 'victim@example.com' }) }),
    deps,
  );
  assertEquals(missing.status, 401, 'no jwt');
  assertEquals(await missing.json(), { error: 'Unauthorized' }, '401 body');

  const spoofed = await handleBillingRequest(
    new Request('https://example.test/billing-status?email=victim@example.com', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer good-token',
        Origin: 'https://www.focusadvantage.io',
      },
      body: JSON.stringify({ email: 'victim@example.com' }),
    }),
    deps,
  );
  assertEquals(spoofed.status, 400, 'email param rejected');
  assertEquals(await spoofed.json(), { error: 'Bad request' }, '400 body');
  assertEquals(spoofed.headers.get('Access-Control-Allow-Origin'), 'https://www.focusadvantage.io', 'allowed echo');

  const ok = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'POST',
      headers: { Authorization: 'Bearer good-token', Origin: 'https://evil.example' },
      body: '{}',
    }),
    deps,
  );
  assertEquals(ok.status, 200, 'verified post');
  assert(ok.headers.get('Access-Control-Allow-Origin') === null, 'evil origin not echoed on success');
  assertEquals(await ok.json(), {
    premium_active: true,
    current_period_end: '2026-12-31T00:00:00.000Z',
  }, 'public body');
  assertEquals(loads, [{ id: 'user-1', email: 'person@example.com' }], 'lookup uses verified email only');
  assertEquals(tokens.includes('good-token'), true, 'bearer token checked');
  assert(!tokens.some((token) => token.includes('victim')), 'email is not a token');

  const leaked = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'POST',
      headers: { Authorization: 'Bearer good-token' },
    }),
    {
      ...deps,
      load: () => Promise.reject(new Error('cus_secret failed for person@example.com')),
    },
  );
  assertEquals(leaked.status, 500, 'lookup failure');
  assertEquals(await leaked.json(), { error: 'Failed to fetch billing status' }, 'generic error');

  const devOff = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000' },
    }),
    deps,
  );
  assert(devOff.headers.get('Access-Control-Allow-Origin') === null, 'dev origin blocked by default');

  const devOn = await handleBillingRequest(
    new Request('https://example.test/billing-status', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost' },
    }),
    { ...deps, allowDevOrigins: true },
  );
  assertEquals(devOn.headers.get('Access-Control-Allow-Origin'), 'http://localhost', 'dev origin when enabled');
});

Deno.test('public billing payload drops email and Stripe ids', () => {
  const raw = {
    email: 'person@example.com',
    premium_active: true,
    stripe_customer_id: 'cus_secret',
    stripe_subscription_id: 'sub_secret',
    current_period_end: '2026-12-31T00:00:00.000Z',
  };
  const pub = publicBillingStatus(raw);
  assertEquals(Object.keys(pub).sort(), ['current_period_end', 'premium_active'], 'keys');
  assertEquals(pub, {
    premium_active: true,
    current_period_end: '2026-12-31T00:00:00.000Z',
  }, 'active body');
  const encoded = JSON.stringify(pub);
  assert(!encoded.includes('cus_secret'), 'no customer id');
  assert(!encoded.includes('sub_secret'), 'no subscription id');
  assert(!encoded.includes('person@example.com'), 'no email');

  assertEquals(publicBillingStatus({ premium_active: false, current_period_end: null }), {
    premium_active: false,
    current_period_end: null,
  }, 'free body');
});
