import { AuthFailure, classifyGetUserError, createAccountHandler, StripeCallError, type AccountDeps, type StripeCall } from './handler.ts';
import { PurgeError } from './purge.ts';
import {
  ALLOWED_ORIGINS,
  CANCELLED_NOT_DELETED_MESSAGE,
  corsHeadersFor,
  GENERIC_ERROR,
  PARTIAL_PURGE_MESSAGE,
  SUBSCRIPTION_CONFIRMATION_CODE,
} from './http.ts';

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

type Call = { path: string; method: string; body?: URLSearchParams };

function user() {
  return {
    id: 'user-1',
    email: 'Person@Example.com',
    emailConfirmed: true,
    claims: { amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] },
  };
}

function faItem(priceId = 'price_fa', productId = 'prod_fa') {
  return { price: { id: priceId, product: productId } };
}

function activeSub(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sub_1',
    status: 'active',
    customer: 'cus_1',
    items: { data: [faItem()] },
    ...overrides,
  };
}

function deletionMarkerResponse(path: string, call?: StripeCall) {
  if ((call?.method ?? 'GET') !== 'POST' || !path.startsWith('customers/cus_')) {
    return null;
  }
  const flag = call?.body?.get('metadata[fa_account_deleted]');
  if (flag === '') {
    return { id: path.slice('customers/'.length), metadata: {} };
  }
  const deletedAt = call?.body?.get('metadata[fa_account_deleted_at]');
  if (flag !== 'true' || !deletedAt) {
    throw new Error('deletion marker was not set');
  }
  return {
    id: path.slice('customers/'.length),
    metadata: { fa_account_deleted: 'true', fa_account_deleted_at: deletedAt },
  };
}

function deps(overrides: Partial<AccountDeps> = {}) {
  const calls: Call[] = [];
  const order: string[] = [];
  const base: AccountDeps = {
    enabled: () => true,
    allowlist: () => ({ prices: new Set(['price_fa']), products: new Set(['prod_fa']) }),
    verifyUser: (token) => {
      order.push(`verify:${token}`);
      return Promise.resolve(user());
    },
    lookupBilling: (email) => {
      order.push(`lookup:${email}`);
      return Promise.resolve({ customerIds: ['cus_1'], subscriptionIds: ['sub_1'] });
    },
    stripe: (path, call) => {
      const method = call?.method ?? 'GET';
      calls.push({ path, method, body: call?.body });
      order.push(`${method} ${path}`);
      const marked = deletionMarkerResponse(path, call);
      if (marked) {
        return Promise.resolve(marked);
      }
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({ data: [activeSub()], has_more: false });
      }
      if (method === 'DELETE') {
        return Promise.resolve({ id: 'sub_1', status: 'canceled' });
      }
      return Promise.reject(new Error(`unexpected stripe ${method} ${path}`));
    },
    purgeAccount: () => {
      order.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: (id) => {
      order.push(`deleteUser:${id}`);
      return Promise.resolve();
    },
    readPreferences: () => Promise.resolve(null),
    savePreferences: () => Promise.resolve(),
  };
  return {
    calls,
    order,
    handler: createAccountHandler({ ...base, ...overrides }),
  };
}

function post(body: unknown, token: string | null = 'good-token', url = 'https://fixture.invalid/account-actions') {
  const headers = new Headers({ 'Content-Type': 'application/json', Origin: 'https://focusadvantage.io' });
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return new Request(url, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

Deno.test('CORS echoes only the billing-status allowlist and always sets Vary', () => {
  for (const origin of ALLOWED_ORIGINS) {
    const headers = corsHeadersFor(origin);
    assertEquals(headers.get('Access-Control-Allow-Origin'), origin, origin);
    assertEquals(headers.get('Vary'), 'Origin', `${origin} vary`);
    assertEquals(headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS', `${origin} methods`);
  }
  for (const origin of [null, 'https://evil.example', 'http://localhost:9999', 'null']) {
    const headers = corsHeadersFor(origin);
    assert(headers.get('Access-Control-Allow-Origin') === null, `disallowed ${origin}`);
    assertEquals(headers.get('Vary'), 'Origin', `vary ${origin}`);
  }
});

Deno.test('no token gives 401 and does not resolve a user', async () => {
  let verified = false;
  const { handler } = deps({
    verifyUser: () => {
      verified = true;
      return Promise.resolve(user());
    },
  });
  const response = await handler(post({ action: 'delete' }, null));
  assertEquals(response.status, 401, 'status');
  assertEquals(await response.json(), { error: 'Unauthorized', code: 'unauthorized' }, 'body');
  assertEquals(verified, false, 'verify not called');
  assertEquals(response.headers.get('Vary'), 'Origin', 'vary');
});

Deno.test('a foreign user_id or email is rejected and never used', async () => {
  const seen: string[] = [];
  const { handler } = deps({
    lookupBilling: (email) => {
      seen.push(`lookup:${email}`);
      return Promise.resolve({ customerIds: [], subscriptionIds: [] });
    },
    stripe: () => {
      seen.push('stripe');
      return Promise.resolve({});
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: (id) => {
      seen.push(`deleteUser:${id}`);
      return Promise.resolve();
    },
    savePreferences: (id) => {
      seen.push(`save:${id}`);
      return Promise.resolve();
    },
  });

  const bodies = [
    { action: 'delete', user_id: 'user-2', confirm_cancel_subscription: true },
    { action: 'delete', email: 'other@evil.example', confirm_cancel_subscription: true },
    { action: 'delete', userId: 'user-2', confirm_cancel_subscription: true },
    { action: 'save_preferences', user_id: 'user-2', preferences: { tips: true, reminders: false, weekly_summary: false, timezone: 'UTC' } },
  ];
  for (const body of bodies) {
    const response = await handler(post(body));
    assertEquals(response.status, 400, JSON.stringify(body));
    assertEquals(await response.json(), { error: 'Bad request' }, JSON.stringify(body));
  }

  const query = await handler(post(
    { action: 'delete', confirm_cancel_subscription: true },
    'good-token',
    'https://fixture.invalid/account-actions?email=other@evil.example',
  ));
  assertEquals(query.status, 400, 'query email');
  assertEquals(seen, [], 'identity params must not reach stripe, purge, or deleteUser');
});

Deno.test('active, trialing, and past_due subscriptions require confirm and cancel nothing', async () => {
  for (const status of ['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete']) {
    const order: string[] = [];
    const { handler } = deps({
      stripe: (path, call) => {
        order.push(call?.method ?? 'GET');
        if (path.startsWith('customers/search')) {
          return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
        }
        if (path.startsWith('subscriptions?')) {
          return Promise.resolve({ data: [activeSub({ status })], has_more: false });
        }
        return Promise.reject(new Error(`unexpected ${path}`));
      },
      purgeAccount: () => {
        order.push('purge');
        return Promise.resolve();
      },
      deleteAuthUser: () => {
        order.push('deleteUser');
        return Promise.resolve();
      },
    });
    const response = await handler(post({ action: 'delete' }));
    assertEquals(response.status, 409, status);
    assertEquals(await response.json(), {
      error: 'Confirm cancellation of the active subscription before the account can be deleted.',
      code: SUBSCRIPTION_CONFIRMATION_CODE,
    }, status);
    assertEquals(order.includes('DELETE'), false, `${status} must not cancel`);
    assertEquals(order.includes('purge'), false, `${status} must not purge`);
    assertEquals(order.includes('deleteUser'), false, `${status} must not delete the user`);
  }
});

Deno.test('Stripe cancel failure deletes nothing', async () => {
  const order: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      const marked = deletionMarkerResponse(path, call);
      if (marked) {
        return Promise.resolve(marked);
      }
      if (call?.method === 'DELETE') {
        order.push('cancel');
        throw new StripeCallError(402);
      }
      order.push('read');
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      return Promise.resolve({ data: [activeSub()], has_more: false });
    },
    purgeAccount: () => {
      order.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      order.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 502, 'status');
  assertEquals(body.code, 'failed_no_change', 'tag rollback succeeded');
  assertEquals(body.error, 'Nothing was removed.', 'exact message');
  assertEquals(JSON.stringify(body).includes('stripe'), false, 'no stripe detail');
  assertEquals(order.includes('cancel'), true, 'cancel was attempted');
  assertEquals(order.includes('purge'), false, 'purge');
  assertEquals(order.includes('deleteUser'), false, 'deleteUser');
});

Deno.test('a later Stripe cancel failure still deletes nothing', async () => {
  const order: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      const marked = deletionMarkerResponse(path, call);
      if (marked) {
        return Promise.resolve(marked);
      }
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({
          data: [
            activeSub({ id: 'sub_1', status: 'active' }),
            activeSub({ id: 'sub_2', status: 'past_due' }),
          ],
          has_more: false,
        });
      }
      if (call?.method === 'DELETE' && path.endsWith('sub_1')) {
        order.push('cancel:sub_1');
        return Promise.resolve({ id: 'sub_1', status: 'canceled' });
      }
      if (call?.method === 'DELETE') {
        order.push('cancel:sub_2');
        throw new StripeCallError(500);
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => {
      order.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      order.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 500, 'status');
  assertEquals(body.code, 'cancelled_not_deleted', 'partial cancel is visible');
  assertEquals(body.error, CANCELLED_NOT_DELETED_MESSAGE, 'exact message');
  assertEquals(order, ['cancel:sub_1', 'cancel:sub_2'], 'no purge or deleteUser after a partial cancel');
});

Deno.test('happy path cancels, then purges, then deletes the auth user', async () => {
  const { handler, calls, order } = deps();
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true, user_note: 'ignored' }));
  assertEquals(response.status, 200, 'status');
  assertEquals(await response.json(), { deleted: true }, 'body');

  const search = calls.find((call) => call.path.startsWith('customers/search'));
  assert(search, 'stripe customer search');
  const query = new URL(`https://api.stripe.com/v1/${search.path}`).searchParams.get('query');
  assertEquals(query, "email:'person@example.com'", 'search uses the verified email');

  const cancel = calls.find((call) => call.method === 'DELETE');
  assert(cancel, 'cancel');
  assertEquals(cancel.path, 'subscriptions/sub_1', 'subscription id');
  assertEquals(cancel.body?.get('prorate'), 'false', 'no proration credit');
  assertEquals(cancel.body?.get('invoice_now'), 'false', 'no invoice');

  const cancelAt = order.findIndex((entry) => entry.startsWith('DELETE subscriptions/sub_1'));
  const purgeAt = order.indexOf('purge');
  const deleteAt = order.indexOf('deleteUser:user-1');
  assert(cancelAt !== -1 && purgeAt !== -1 && deleteAt !== -1, 'all three steps');
  assert(cancelAt < purgeAt && purgeAt < deleteAt, `order ${order.join(' -> ')}`);
  assertEquals(order.includes('deleteUser:user-2'), false, 'foreign id');
  assert(order.includes('lookup:person@example.com'), 'lookup uses the verified email');
});

Deno.test('no blocking subscription skips cancel and still purges then deletes', async () => {
  const order: string[] = [];
  const { handler } = deps({
    lookupBilling: () => {
      order.push('lookup');
      return Promise.resolve({ customerIds: [], subscriptionIds: [] });
    },
    stripe: (path, call) => {
      order.push(call?.method ?? 'GET');
      if (call?.method === 'DELETE') {
        throw new Error('nothing to cancel');
      }
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [], has_more: false });
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: (request) => {
      order.push(`purge:${request.userId}:${request.email}`);
      return Promise.resolve();
    },
    deleteAuthUser: (id) => {
      order.push(`deleteUser:${id}`);
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete' }));
  assertEquals(response.status, 200, 'status');
  assertEquals(order, [
    'lookup',
    'GET',
    'purge:user-1:person@example.com',
    'purge:user-1:person@example.com',
    'deleteUser:user-1',
  ], 'order');
});

Deno.test('an already canceled subscription is not canceled again', async () => {
  const methods: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      methods.push(call?.method ?? 'GET');
      const marked = deletionMarkerResponse(path, call);
      if (marked) {
        return Promise.resolve(marked);
      }
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      return Promise.resolve({
        data: [
          activeSub({ status: 'canceled' }),
          activeSub({ id: 'sub_expired', status: 'incomplete_expired' }),
        ],
        has_more: false,
      });
    },
  });
  const response = await handler(post({ action: 'delete' }));
  assertEquals(response.status, 200, 'status');
  assertEquals(methods.includes('DELETE'), false, 'no delete call');
});

Deno.test('a canceled-at-Stripe 404 is idempotent and still purges', async () => {
  const order: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      const marked = deletionMarkerResponse(path, call);
      if (marked) {
        return Promise.resolve(marked);
      }
      if (call?.method === 'DELETE') {
        order.push('cancel');
        throw new StripeCallError(404);
      }
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      return Promise.resolve({ data: [activeSub()], has_more: false });
    },
    purgeAccount: () => {
      order.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      order.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(response.status, 200, 'status');
  assertEquals(order, ['cancel', 'purge', 'purge', 'deleteUser'], 'order');
});

Deno.test('a mismatched Stripe customer deletes nothing', async () => {
  const order: string[] = [];
  const { handler } = deps({
    lookupBilling: () => Promise.resolve({ customerIds: ['cus_other'], subscriptionIds: [] }),
    stripe: (path, call) => {
      order.push(call?.method ?? 'GET');
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [], has_more: false });
      }
      if (path === 'customers/cus_other') {
        return Promise.resolve({ id: 'cus_other', email: 'other@evil.example' });
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => {
      order.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      order.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(response.status, 403, 'status');
  assertEquals((await response.json()).code, 'contact_support', 'body');
  assertEquals(order.includes('DELETE'), false, 'no cancel');
  assertEquals(order.includes('purge'), false, 'no purge');
  assertEquals(order.includes('deleteUser'), false, 'no deleteUser');
});

Deno.test('save_preferences writes the verified user and keeps the base validation', async () => {
  const saved: Array<{ id: string; timezone: string }> = [];
  const { handler } = deps({
    readPreferences: (id) => {
      assertEquals(id, 'user-1', 'read id');
      return Promise.resolve(null);
    },
    savePreferences: (id, preferences) => {
      saved.push({ id, timezone: preferences.timezone });
      return Promise.resolve();
    },
  });
  const read = await handler(post({ action: 'preferences' }));
  assertEquals(await read.json(), {
    preferences: { tips: false, reminders: false, weekly_summary: false, timezone: 'UTC' },
  }, 'default preferences');

  const bad = await handler(post({ action: 'save_preferences', preferences: { tips: true } }));
  assertEquals(bad.status, 400, 'invalid');
  assertEquals(await bad.json(), { error: 'Invalid email preferences.' }, 'validation message');

  const ok = await handler(post({
    action: 'save_preferences',
    preferences: { tips: true, reminders: false, weekly_summary: true, timezone: 'America/Edmonton' },
  }));
  assertEquals(ok.status, 200, 'saved status');
  assertEquals(saved, [{ id: 'user-1', timezone: 'America/Edmonton' }], 'saved for the token user');
});

Deno.test('OPTIONS and non-POST do not require a token', async () => {
  const { handler } = deps();
  const options = await handler(new Request('https://fixture.invalid/account-actions', {
    method: 'OPTIONS',
    headers: { Origin: 'app://localhost' },
  }));
  assertEquals(options.status, 204, 'options');
  assertEquals(options.headers.get('Access-Control-Allow-Origin'), 'app://localhost', 'origin');
  assertEquals(options.headers.get('Vary'), 'Origin', 'vary');
  assert(options.headers.get('Content-Type') === null, 'options has no json content type');

  const get = await handler(new Request('https://fixture.invalid/account-actions', { method: 'GET' }));
  assertEquals(get.status, 405, 'get');
  assertEquals(await get.json(), { error: 'Method not allowed' }, 'get body');
});

Deno.test('ACCOUNT_ACTIONS_ENABLED must be true before any auth or Stripe work', async () => {
  let verified = false;
  const { handler } = deps({
    enabled: () => false,
    verifyUser: () => {
      verified = true;
      return Promise.resolve(user());
    },
    stripe: () => {
      throw new Error('stripe must not be called');
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(response.status, 404, 'status');
  assertEquals(verified, false, 'no auth');
});

Deno.test('delete requires a sign-in within 10 minutes', async () => {
  const seen: string[] = [];
  const stale = user();
  stale.claims = { amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - 3600 }] };
  const { handler } = deps({
    verifyUser: () => Promise.resolve(stale),
    lookupBilling: () => {
      seen.push('lookup');
      return Promise.resolve({ customerIds: [], subscriptionIds: [] });
    },
    stripe: () => {
      seen.push('stripe');
      return Promise.resolve({});
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
  });
  const denied = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(denied.status, 401, 'status');
  assertEquals((await denied.json()).code, 'reauth_required', 'code');
  assertEquals(seen, [], 'no billing work');

  const saved = await handler(post({
    action: 'save_preferences',
    preferences: { tips: false, reminders: false, weekly_summary: false, timezone: 'UTC' },
  }));
  assertEquals(saved.status, 200, 'preferences do not require a fresh sign-in');
});

Deno.test('an empty Focus Advantage price and product allowlist fails closed', async () => {
  const seen: string[] = [];
  const { handler } = deps({
    allowlist: () => ({ prices: new Set<string>(), products: new Set<string>() }),
    stripe: () => {
      seen.push('stripe');
      return Promise.resolve({});
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      seen.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(response.status, 503, 'status');
  assertEquals((await response.json()).code, 'not_configured', 'code');
  assertEquals(seen, [], 'no cancel and no purge');
});

Deno.test('a mixed customer cancels only Focus Advantage subscriptions', async () => {
  const cancelled: string[] = [];
  const { handler } = deps({
    lookupBilling: () => Promise.resolve({ customerIds: ['cus_mix'], subscriptionIds: [] }),
    stripe: (path, call) => {
      const marked = deletionMarkerResponse(path, call);
      if (marked) {
        return Promise.resolve(marked);
      }
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_mix', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({
          data: [
            activeSub({ id: 'sub_price', customer: 'cus_mix', items: { data: [faItem('price_fa', 'prod_other')] } }),
            activeSub({ id: 'sub_product', customer: 'cus_mix', items: { data: [faItem('price_other', 'prod_fa')] } }),
            activeSub({ id: 'sub_other', customer: 'cus_mix', items: { data: [faItem('price_other', 'prod_other')] } }),
          ],
          has_more: false,
        });
      }
      if (call?.method === 'DELETE') {
        cancelled.push(path);
        return Promise.resolve({ id: path.split('/').pop(), status: 'canceled' });
      }
      throw new Error(`unexpected ${path}`);
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(response.status, 200, 'status');
  assertEquals(cancelled.sort(), ['subscriptions/sub_price', 'subscriptions/sub_product'], 'only FA subscriptions');
});

Deno.test('a cancel response that is not canceled deletes nothing', async () => {
  const seen: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      const marked = deletionMarkerResponse(path, call);
      if (marked) {
        return Promise.resolve(marked);
      }
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({ data: [activeSub()], has_more: false });
      }
      if (call?.method === 'DELETE') {
        return Promise.resolve({ id: 'sub_1', status: 'active' });
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      seen.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 502, 'status');
  assertEquals(body.code, 'failed_no_change', 'tag rollback succeeded');
  assertEquals(body.error, 'Nothing was removed.', 'exact message');
  assertEquals(seen, [], 'no purge');
});

Deno.test('a deletion-marker failure purges nothing and cancels nothing', async () => {
  const seen: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      seen.push(call?.method ?? 'GET');
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({ data: [activeSub()], has_more: false });
      }
      if ((call?.method ?? 'GET') === 'POST') {
        throw new StripeCallError(500);
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      seen.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 502, 'status');
  assertEquals(body.code, 'failed_no_change', 'code');
  assertEquals(body.error, 'Nothing was removed.', 'message');
  assertEquals(seen.includes('DELETE'), false, 'no cancel');
  assertEquals(seen.includes('purge'), false, 'no purge');
  assertEquals(seen.includes('deleteUser'), false, 'no deleteUser');
  assertEquals(seen.includes('POST'), true, 'marker was attempted');
});

Deno.test('a Stripe discovery failure is failed_no_change and changes nothing', async () => {
  const seen: string[] = [];
  const { handler } = deps({
    stripe: () => {
      seen.push('stripe');
      throw new StripeCallError(500);
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
    deleteAuthUser: () => {
      seen.push('deleteUser');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 502, 'status');
  assertEquals(body.code, 'failed_no_change', 'code');
  assertEquals(seen, ['stripe'], 'no tag, cancel, purge, or deleteUser');
});

Deno.test('a purge failure before any Stripe change is failed_no_change', async () => {
  const { handler } = deps({
    lookupBilling: () => Promise.resolve({ customerIds: [], subscriptionIds: [] }),
    stripe: (path) => {
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [], has_more: false });
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => Promise.reject(new Error('purge')),
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 500, 'status');
  assertEquals(body.code, 'failed_no_change', 'code');
  assertEquals(body.error, 'Nothing was removed.', 'message');
});

Deno.test('a purge failure after cancel is cancelled_not_deleted', async () => {
  const { handler } = deps({
    purgeAccount: () => Promise.reject(new Error('purge')),
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 500, 'status');
  assertEquals(body.code, 'cancelled_not_deleted', 'code');
  assertEquals(body.error, CANCELLED_NOT_DELETED_MESSAGE, 'exact message');
});

Deno.test('each auth failure has its own code', async () => {
  const { handler } = deps();
  const missing = await handler(post({ action: 'delete' }, null));
  assertEquals((await missing.json()).code, 'unauthorized', 'missing token');

  const unconfirmed = user();
  unconfirmed.emailConfirmed = false;
  const { handler: unconfirmedHandler } = deps({
    verifyUser: () => Promise.resolve(unconfirmed),
  });
  const unconfirmedResponse = await unconfirmedHandler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(unconfirmedResponse.status, 401, 'unconfirmed status');
  assertEquals((await unconfirmedResponse.json()).code, 'email_unconfirmed', 'unconfirmed');

  const { handler: missingUser } = deps({
    verifyUser: () => Promise.reject(new AuthFailure('account_not_found')),
  });
  const missingResponse = await missingUser(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals(missingResponse.status, 401, 'missing user status');
  assertEquals((await missingResponse.json()).code, 'account_not_found', 'missing user');
});

Deno.test('a mixed Focus Advantage subscription is contact_support and changes nothing', async () => {
  const seen: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      seen.push(call?.method ?? 'GET');
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({
          data: [activeSub({
            items: { data: [faItem('price_fa', 'prod_fa'), faItem('price_other', 'prod_other')] },
          })],
          has_more: false,
        });
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 403, 'status');
  assertEquals(body.code, 'contact_support', 'code');
  assertEquals(seen.includes('POST'), false, 'no tag');
  assertEquals(seen.includes('DELETE'), false, 'no cancel');
  assertEquals(seen.includes('purge'), false, 'no purge');
});

Deno.test('a subscription that still cannot be classified is contact_support', async () => {
  const seen: string[] = [];
  const { handler } = deps({
    stripe: (path, call) => {
      seen.push(`${call?.method ?? 'GET'} ${path}`);
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({ data: [activeSub({ items: { data: [] } })], has_more: false });
      }
      if (path.startsWith('subscriptions/sub_1')) {
        return Promise.resolve({ id: 'sub_1', status: 'active', customer: 'cus_1', items: { data: [{}] } });
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => {
      seen.push('purge');
      return Promise.resolve();
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  assertEquals((await response.json()).code, 'contact_support', 'code');
  assertEquals(seen.some((entry) => entry.startsWith('GET subscriptions/sub_1')), true, 'expanded retrieve');
  assertEquals(seen.includes('purge'), false, 'no purge');
});

Deno.test('a touched purge with no billing change is partial_purge', async () => {
  const { handler } = deps({
    lookupBilling: () => Promise.resolve({ customerIds: [], subscriptionIds: [] }),
    stripe: (path) => {
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [], has_more: false });
      }
      throw new Error(`unexpected ${path}`);
    },
    purgeAccount: () => Promise.reject(new PurgeError(true)),
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 500, 'status');
  assertEquals(body.code, 'partial_purge', 'code');
  assertEquals(body.error, PARTIAL_PURGE_MESSAGE, 'exact message');
});

Deno.test('a cancel failure rolls the deletion tag back', async () => {
  let posts = 0;
  const { handler: rolledBack } = deps({
    stripe: (path, call) => {
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({ data: [activeSub()], has_more: false });
      }
      if ((call?.method ?? 'GET') === 'POST') {
        posts += 1;
        if (posts === 1) {
          return Promise.resolve(deletionMarkerResponse(path, call));
        }
        return Promise.resolve({ id: 'cus_1', metadata: {} });
      }
      if (call?.method === 'DELETE') {
        throw new StripeCallError(500);
      }
      throw new Error(`unexpected ${path}`);
    },
  });
  const cleared = await rolledBack(post({ action: 'delete', confirm_cancel_subscription: true }));
  const clearedBody = await cleared.json();
  assertEquals(cleared.status, 502, 'rollback status');
  assertEquals(clearedBody.code, 'failed_no_change', 'rollback code');
  assertEquals(posts >= 2, true, 'tag and rollback');

  let failedPosts = 0;
  const { handler: stuck } = deps({
    stripe: (path, call) => {
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({ data: [activeSub()], has_more: false });
      }
      if ((call?.method ?? 'GET') === 'POST') {
        failedPosts += 1;
        if (failedPosts === 1) {
          return Promise.resolve({
            id: 'cus_1',
            metadata: { fa_account_deleted: 'true', fa_account_deleted_at: '2026-06-01T00:00:00.000Z' },
          });
        }
        throw new StripeCallError(500);
      }
      if (call?.method === 'DELETE') {
        throw new StripeCallError(500);
      }
      throw new Error(`unexpected ${path}`);
    },
  });
  const kept = await stuck(post({ action: 'delete', confirm_cancel_subscription: true }));
  const keptBody = await kept.json();
  assertEquals(kept.status, 500, 'stuck status');
  assertEquals(keptBody.code, 'cancelled_not_deleted', 'stuck code');
  assertEquals(keptBody.error, CANCELLED_NOT_DELETED_MESSAGE, 'exact message');
});

Deno.test('a transient auth error is failed_no_change', async () => {
  const { handler } = deps({
    verifyUser: () => Promise.reject(new AuthFailure('transient')),
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 500, 'status');
  assertEquals(body.code, 'failed_no_change', 'code');
  assertEquals(body.code === 'unauthorized', false, 'not a 401');
});

Deno.test('a lost clear response stays cancelled_not_deleted', async () => {
  let posts = 0;
  const { handler } = deps({
    stripe: (path, call) => {
      if (path.startsWith('customers/search')) {
        return Promise.resolve({ data: [{ id: 'cus_1', email: 'person@example.com' }], has_more: false });
      }
      if (path.startsWith('subscriptions?')) {
        return Promise.resolve({ data: [activeSub()], has_more: false });
      }
      if ((call?.method ?? 'GET') === 'POST') {
        posts += 1;
        if (posts === 1) {
          return Promise.resolve({
            id: 'cus_1',
            metadata: { fa_account_deleted: 'true', fa_account_deleted_at: '2026-06-01T00:00:00.000Z' },
          });
        }
        return Promise.reject(new Error('socket hang up'));
      }
      if (call?.method === 'DELETE') {
        throw new StripeCallError(500);
      }
      throw new Error(`unexpected ${path}`);
    },
  });
  const response = await handler(post({ action: 'delete', confirm_cancel_subscription: true }));
  const body = await response.json();
  assertEquals(response.status, 500, 'status');
  assertEquals(body.code, 'cancelled_not_deleted', 'ambiguous clear');
  assertEquals(body.error, CANCELLED_NOT_DELETED_MESSAGE, 'exact message');
  assertEquals(body.code === 'failed_no_change', false, 'not a clean rollback');
});

Deno.test('a transient auth error on preferences does not say nothing was removed', async () => {
  const { handler } = deps({
    verifyUser: () => Promise.reject(new AuthFailure('transient')),
  });
  for (const action of ['preferences', 'save_preferences']) {
    const response = await handler(post({
      action,
      preferences: { tips: false, reminders: false, weekly_summary: false, timezone: 'UTC' },
    }));
    const body = await response.json();
    assertEquals(response.status, 500, action);
    assertEquals(body.error, GENERIC_ERROR, action);
    assertEquals(body.code, undefined, action);
    assertEquals(JSON.stringify(body).includes('Nothing was removed'), false, action);
  }
});

Deno.test('classifyGetUserError treats network and 5xx as transient', () => {
  assertEquals(classifyGetUserError({ message: 'network error' }), 'transient', 'network');
  assertEquals(classifyGetUserError({ status: 500, message: 'internal' }), 'transient', '5xx');
  assertEquals(classifyGetUserError({ status: 401, message: 'invalid token' }), 'invalid', 'invalid token');
  assertEquals(classifyGetUserError({ code: 'user_not_found' }), 'not_found', 'missing user');
});
