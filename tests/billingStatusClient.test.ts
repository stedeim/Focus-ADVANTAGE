import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { STORAGE_KEYS, readBoolean, writeBoolean } from '../src/lib/localStore';
import { applyFetchedBillingStatus, applyHydratedPremium, clearCachedPremium, fetchBillingStatus, shouldDropCacheOnAuthEvent, shouldDropCacheOnUserChange, type AppliedBillingStatus } from '../src/services/billing';

type InvokeArgs = {
  name: string;
  options: {
    method: string;
    body: unknown;
    headers: { Authorization?: string };
  };
};

type InvokeResult = { data: unknown; error: unknown };

function httpError(status: number, data: unknown = { error: 'failed' }): InvokeResult {
  return {
    data,
    error: {
      name: 'FunctionsHttpError',
      message: 'Edge Function returned a non-2xx status code',
      context: { status },
    },
  };
}

function memoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
}

function installLocalStorage() {
  const storage = memoryLocalStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  return storage;
}

function fakeClient(options: {
  session?: { access_token?: string } | null;
  sessionError?: Error;
  refresh?: {
    session?: { access_token?: string } | null;
    error?: unknown;
    throwError?: Error;
  };
  invokeResults?: Array<InvokeResult | Error>;
  calls?: InvokeArgs[];
  refreshCalls?: number[];
}) {
  const calls = options.calls ?? [];
  const invokeResults = [...(options.invokeResults ?? [])];
  const refreshCalls = options.refreshCalls ?? [];

  return {
    auth: {
      getSession: async () => {
        if (options.sessionError) {
          throw options.sessionError;
        }
        return { data: { session: options.session ?? null } };
      },
      refreshSession: async () => {
        refreshCalls.push(1);
        if (options.refresh?.throwError) {
          throw options.refresh.throwError;
        }
        return {
          data: { session: options.refresh?.session ?? null },
          error: options.refresh?.error ?? null,
        };
      },
    },
    functions: {
      invoke: async (name: string, invokeOptions: InvokeArgs['options']) => {
        calls.push({ name, options: invokeOptions });
        const next = invokeResults.shift();
        if (next instanceof Error) {
          throw next;
        }
        if (!next) {
          throw new Error('unexpected extra invoke');
        }
        return next;
      },
    },
  };
}

test('network error keeps the cached Premium', async () => {
  const client = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [new Error('network down')],
  });
  assert.equal(await fetchBillingStatus(client), null);
});

test('missing session keeps the cached Premium', async () => {
  assert.equal(await fetchBillingStatus(null), null);

  const calls: InvokeArgs[] = [];
  const noSession = fakeClient({ session: null, calls });
  assert.equal(await fetchBillingStatus(noSession), null);

  const emptyToken = fakeClient({ session: { access_token: '' }, calls });
  assert.equal(await fetchBillingStatus(emptyToken), null);
  assert.equal(calls.length, 0);
});

test('5xx keeps the cached Premium', async () => {
  const client = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [httpError(503)],
  });
  assert.equal(await fetchBillingStatus(client), null);
});

test('200 true applies Premium', async () => {
  const calls: InvokeArgs[] = [];
  const client = fakeClient({
    session: { access_token: 'test-access-token' },
    calls,
    invokeResults: [
      {
        data: {
          premium_active: true,
          current_period_end: '2026-12-31T00:00:00.000Z',
          email: 'should-be-ignored@example.invalid',
          stripe_customer_id: 'cus_ignored',
        },
        error: null,
      },
    ],
  });

  assert.equal(await fetchBillingStatus(client), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'billing-status');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(calls[0].options.body, {});
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-access-token');
  assert.equal(Object.prototype.hasOwnProperty.call(calls[0].options.body, 'email'), false);
});

test('200 false applies not-premium so cancelled users lose Premium', async () => {
  const client = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [{ data: { premium_active: false, current_period_end: null }, error: null }],
  });
  assert.equal(await fetchBillingStatus(client), false);
});

test('200 with premium_active missing or malformed counts as false', async () => {
  const missing = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [{ data: { current_period_end: '2026-12-31T00:00:00.000Z' }, error: null }],
  });
  assert.equal(await fetchBillingStatus(missing), false);

  const malformed = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [{ data: { premium_active: 'true' }, error: null }],
  });
  assert.equal(await fetchBillingStatus(malformed), false);

  const notObject = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [{ data: 'not-json-object', error: null }],
  });
  assert.equal(await fetchBillingStatus(notObject), false);
});

test('401 then refresh success applies the retry 200', async () => {
  const calls: InvokeArgs[] = [];
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'fresh-token' } },
    calls,
    refreshCalls,
    invokeResults: [
      httpError(401),
      { data: { premium_active: true, current_period_end: null }, error: null },
    ],
  });

  assert.equal(await fetchBillingStatus(client), true);
  assert.equal(refreshCalls.length, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer expired-token');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer fresh-token');
  assert.deepEqual(calls[1].options.body, {});
});

test('401 then refresh fail clears Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: null, error: { message: 'refresh failed' } },
    refreshCalls,
    invokeResults: [httpError(401)],
  });

  assert.equal(await fetchBillingStatus(client), false);
  assert.equal(refreshCalls.length, 1);
});

test('401 then retry 401 clears Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'still-bad-token' } },
    refreshCalls,
    invokeResults: [httpError(401), httpError(401)],
  });

  assert.equal(await fetchBillingStatus(client), false);
  assert.equal(refreshCalls.length, 1);
});

test('other 4xx keeps the cached Premium', async () => {
  const client = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [httpError(400)],
  });
  assert.equal(await fetchBillingStatus(client), null);
});

test('403 then refresh success applies the retry 200', async () => {
  const calls: InvokeArgs[] = [];
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'fresh-token' } },
    calls,
    refreshCalls,
    invokeResults: [
      httpError(403),
      { data: { premium_active: true, current_period_end: null }, error: null },
    ],
  });

  assert.equal(await fetchBillingStatus(client), true);
  assert.equal(refreshCalls.length, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer expired-token');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer fresh-token');
});

test('403 then refresh fail clears Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: null, error: { message: 'refresh failed' } },
    refreshCalls,
    invokeResults: [httpError(403)],
  });

  assert.equal(await fetchBillingStatus(client), false);
  assert.equal(refreshCalls.length, 1);
});

test('403 then retry 403 clears Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'still-bad-token' } },
    refreshCalls,
    invokeResults: [httpError(403), httpError(403)],
  });

  assert.equal(await fetchBillingStatus(client), false);
  assert.equal(refreshCalls.length, 1);
});

test('401 then retry 403 clears Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'still-bad-token' } },
    refreshCalls,
    invokeResults: [httpError(401), httpError(403)],
  });

  assert.equal(await fetchBillingStatus(client), false);
  assert.equal(refreshCalls.length, 1);
});

test('401 then retry 5xx keeps the cached Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'fresh-token' } },
    refreshCalls,
    invokeResults: [httpError(401), httpError(503)],
  });

  assert.equal(await fetchBillingStatus(client), null);
  assert.equal(refreshCalls.length, 1);
});

test('401 then retry network error keeps the cached Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'fresh-token' } },
    refreshCalls,
    invokeResults: [httpError(401), new Error('network down')],
  });

  assert.equal(await fetchBillingStatus(client), null);
  assert.equal(refreshCalls.length, 1);
});

test('401 then retry 400 keeps the cached Premium', async () => {
  const refreshCalls: number[] = [];
  const client = fakeClient({
    session: { access_token: 'expired-token' },
    refresh: { session: { access_token: 'fresh-token' } },
    refreshCalls,
    invokeResults: [httpError(401), httpError(400)],
  });

  assert.equal(await fetchBillingStatus(client), null);
  assert.equal(refreshCalls.length, 1);
});


test('App.tsx clears the localStorage Premium cache when the result is false', () => {
  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, true);
  assert.equal(readBoolean(STORAGE_KEYS.premium), true);

  applyFetchedBillingStatus(null, (premium) => {
    writeBoolean(STORAGE_KEYS.premium, premium);
  });
  assert.equal(readBoolean(STORAGE_KEYS.premium), true);

  applyFetchedBillingStatus(false, (premium) => {
    writeBoolean(STORAGE_KEYS.premium, premium);
  });
  assert.equal(readBoolean(STORAGE_KEYS.premium), false);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'false');
});

test('profile hydration does not restore Premium after billing-status false', () => {
  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, true);

  let isPremium = true;
  const apply = (premium: boolean) => {
    isPremium = premium;
    writeBoolean(STORAGE_KEYS.premium, premium);
  };

  const recorded = applyFetchedBillingStatus(false, apply, { userId: 'user-1' });
  assert.equal(isPremium, false);
  assert.equal(readBoolean(STORAGE_KEYS.premium), false);
  assert.ok(recorded);
  assert.equal(recorded.premium, false);

  applyHydratedPremium(true, recorded, apply, 'user-1');
  assert.equal(isPremium, false);
  assert.equal(readBoolean(STORAGE_KEYS.premium), false);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'false');
});

test('profile hydration for a different user is not blocked by the previous user\'s false', () => {
  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, false);

  let isPremium = false;
  const apply = (premium: boolean) => {
    isPremium = premium;
    writeBoolean(STORAGE_KEYS.premium, premium);
  };

  const previousUser = applyFetchedBillingStatus(false, apply, { userId: 'user-a' });
  assert.equal(isPremium, false);

  applyHydratedPremium(true, previousUser, apply, 'user-b');
  assert.equal(isPremium, true);
  assert.equal(readBoolean(STORAGE_KEYS.premium), true);
});

test('a null billing status does not change Premium state', async () => {
  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, true);

  let isPremium = true;
  const lastServerBilling: { current: AppliedBillingStatus | null } = {
    current: {
      premium: true,
      appliedAt: 1,
      userId: 'user-1',
    },
  };
  const apply = (premium: boolean) => {
    isPremium = premium;
    writeBoolean(STORAGE_KEYS.premium, premium);
  };
  const before = lastServerBilling.current;

  const missingSession = await fetchBillingStatus(null);
  assert.equal(missingSession, null);

  const networkClient = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [new Error('network down')],
  });
  assert.equal(await fetchBillingStatus(networkClient), null);

  const serverErrorClient = fakeClient({
    session: { access_token: 'token' },
    invokeResults: [httpError(503)],
  });
  assert.equal(await fetchBillingStatus(serverErrorClient), null);

  for (const status of [missingSession, null]) {
    const recorded = applyFetchedBillingStatus(status, apply);
    assert.equal(recorded, null);
  }

  assert.equal(isPremium, true);
  assert.equal(readBoolean(STORAGE_KEYS.premium), true);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'true');
  assert.equal(lastServerBilling.current, before);
});

test('a null last billing status still allows profile hydration to apply Premium', () => {
  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, false);

  let isPremium = false;
  const apply = (premium: boolean) => {
    isPremium = premium;
    writeBoolean(STORAGE_KEYS.premium, premium);
  };

  applyHydratedPremium(true, null, apply, 'user-1');
  assert.equal(isPremium, true);
  assert.equal(readBoolean(STORAGE_KEYS.premium), true);
});

test('sign-out clears focus_premium, isPremium and lastServerBilling', () => {
  const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const hookSource = fs.readFileSync(new URL('../src/hooks/useSupabaseSession.ts', import.meta.url), 'utf8');
  assert.match(hookSource, /onAuthStateChange\(\((?:event|_event), session\)/);
  assert.match(hookSource, /setAuthEvent\(event\)/);
  assert.match(appSource, /const handleSignOut[\s\S]*?dropCachedPremium\(\)/);
  assert.match(appSource, /shouldDropCacheOnAuthEvent\(authEvent\)[\s\S]*?dropCachedPremium\(\)/);
  assert.match(appSource, /const handleGuestLogin[\s\S]*?dropCachedPremium\(\)/);

  const paths = ['explicit sign-out', 'SIGNED_OUT', 'switch to guest'];

  for (const path of paths) {
    installLocalStorage();
    writeBoolean(STORAGE_KEYS.premium, true);

    let isPremium = true;
    const lastServerBilling: { current: AppliedBillingStatus | null } = {
      current: {
        premium: true,
        appliedAt: 1,
        userId: 'user-1',
      },
    };

    clearCachedPremium((premium) => {
      isPremium = premium;
      writeBoolean(STORAGE_KEYS.premium, premium);
    }, lastServerBilling);

    assert.equal(isPremium, false, path);
    assert.equal(readBoolean(STORAGE_KEYS.premium), false, path);
    assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'false', path);
    assert.equal(lastServerBilling.current, null, path);
  }
});

test('a null initial session while offline after token expiry keeps cached Premium', () => {
  const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const lostSession = appSource.match(/if \(!cloudUser\) \{[\s\S]*?return;\n    \}/);
  assert.ok(lostSession);
  assert.match(lostSession[0], /shouldDropCacheOnAuthEvent\(authEvent\)/);
  assert.match(lostSession[0], /dropCachedPremium\(\)/);
  // The drop is gated on the auth event; a null INITIAL_SESSION must not
  // fall through to clearCachedPremium on its own.
  assert.equal(lostSession[0].includes('shouldDropCacheOnAuthEvent(authEvent)'), true);

  for (const event of [null, undefined, 'INITIAL_SESSION', 'TOKEN_REFRESHED', 'SIGNED_IN', '']) {
    assert.equal(shouldDropCacheOnAuthEvent(event), false, String(event));
  }

  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, true);

  let isPremium = true;
  const lastServerBilling: { current: AppliedBillingStatus | null } = {
    current: {
      premium: true,
      appliedAt: 1,
      userId: 'user-1',
    },
  };

  // Reload / first mount: getSession and INITIAL_SESSION are null because
  // the access token has expired and the refresh is offline or 5xx. The
  // refresh token is still stored. The cache must stay.
  if (shouldDropCacheOnAuthEvent('INITIAL_SESSION') || shouldDropCacheOnAuthEvent(null)) {
    clearCachedPremium((premium) => {
      isPremium = premium;
      writeBoolean(STORAGE_KEYS.premium, premium);
    }, lastServerBilling);
  }

  assert.equal(isPremium, true);
  assert.equal(readBoolean(STORAGE_KEYS.premium), true);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'true');
  assert.equal(lastServerBilling.current?.premium, true);
  assert.equal(lastServerBilling.current?.userId, 'user-1');
});

test('an explicit SIGNED_OUT event clears cached Premium', () => {
  assert.equal(shouldDropCacheOnAuthEvent('SIGNED_OUT'), true);

  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, true);

  let isPremium = true;
  const lastServerBilling: { current: AppliedBillingStatus | null } = {
    current: {
      premium: true,
      appliedAt: 1,
      userId: 'user-1',
    },
  };

  if (shouldDropCacheOnAuthEvent('SIGNED_OUT')) {
    clearCachedPremium((premium) => {
      isPremium = premium;
      writeBoolean(STORAGE_KEYS.premium, premium);
    }, lastServerBilling);
  }

  assert.equal(isPremium, false);
  assert.equal(readBoolean(STORAGE_KEYS.premium), false);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'false');
  assert.equal(lastServerBilling.current, null);
});

test('a user switch mid-hydrate clears the cache and ignores the stale hydrate', () => {
  const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(
    appSource,
    /shouldDropCacheOnUserChange\(cloudUser\.id, cachedOwnerId\)[\s\S]*?dropCachedPremium\(\)[\s\S]*?const requestId = \+\+hydrateRequest\.current/,
  );
  assert.match(appSource, /if \(hydrateRequest\.current !== requestId\) \{\s*return;/);

  assert.equal(shouldDropCacheOnUserChange('user-b', 'user-a'), true);
  assert.equal(shouldDropCacheOnUserChange('user-a', 'user-a'), false);
  assert.equal(shouldDropCacheOnUserChange('user-b', null), false);
  assert.equal(shouldDropCacheOnUserChange(null, 'user-a'), false);

  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, true);

  let isPremium = true;
  const lastServerBilling: { current: AppliedBillingStatus | null } = {
    current: {
      premium: true,
      appliedAt: 1,
      userId: 'user-a',
    },
  };
  const apply = (premium: boolean) => {
    isPremium = premium;
    writeBoolean(STORAGE_KEYS.premium, premium);
  };

  const hydrateState = { requestId: 0 };
  const ownerId = 'user-a';
  const requestA = ++hydrateState.requestId;

  // Confirmed switch to user-b before user-a's hydrate finishes.
  assert.equal(shouldDropCacheOnUserChange('user-b', ownerId), true);
  clearCachedPremium(apply, lastServerBilling);
  const requestB = ++hydrateState.requestId;

  assert.equal(isPremium, false);
  assert.equal(readBoolean(STORAGE_KEYS.premium), false);
  assert.equal(lastServerBilling.current, null);
  assert.equal(requestB, requestA + 1);

  // Stale hydrate for user-a must be ignored and must not restore Premium.
  if (hydrateState.requestId === requestA) {
    applyHydratedPremium(true, lastServerBilling.current, apply, 'user-a');
  }

  assert.equal(hydrateState.requestId === requestA, false);
  assert.equal(isPremium, false);
  assert.equal(readBoolean(STORAGE_KEYS.premium), false);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'false');
});

test('a guest login mid-hydrate cancels it', () => {
  const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const guestFn = appSource.match(/const handleGuestLogin = \(\) => \{[\s\S]*?\n  \};/);
  assert.ok(guestFn);
  assert.match(guestFn[0], /hydrateRequest\.current \+= 1/);
  assert.match(guestFn[0], /dropCachedPremium\(\)/);

  installLocalStorage();
  writeBoolean(STORAGE_KEYS.premium, true);

  let isPremium = true;
  const lastServerBilling: { current: AppliedBillingStatus | null } = {
    current: {
      premium: true,
      appliedAt: 1,
      userId: 'user-a',
    },
  };
  const apply = (premium: boolean) => {
    isPremium = premium;
    writeBoolean(STORAGE_KEYS.premium, premium);
  };

  const hydrateState = { requestId: 1 };
  const requestA = hydrateState.requestId;

  // Guest login cancels the in-flight hydrate and drops the cache.
  hydrateState.requestId += 1;
  clearCachedPremium(apply, lastServerBilling);

  if (hydrateState.requestId === requestA) {
    applyHydratedPremium(true, lastServerBilling.current, apply, 'user-a');
  }

  assert.equal(hydrateState.requestId === requestA, false);
  assert.equal(isPremium, false);
  assert.equal(readBoolean(STORAGE_KEYS.premium), false);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.premium), 'false');
  assert.equal(lastServerBilling.current, null);
});
