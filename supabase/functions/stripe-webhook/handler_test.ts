import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleStripeWebhook, type StripeClient } from './handler.ts';

const SECRET = 'whsec_test_only';

type Row = Record<string, unknown>;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEquals(actual: unknown, expected: unknown) {
  const left = JSON.stringify(actual);
  const right = JSON.stringify(expected);
  if (left !== right) {
    throw new Error(`expected ${right} but got ${left}`);
  }
}

function createMemoryDb() {
  const tables: Record<string, Row[]> = {
    stripe_webhook_events: [],
    billing_statuses: [],
    customers: [],
    subscriptions: [],
    profiles: [],
  };

  function from(table: string) {
    if (!tables[table]) {
      throw new Error(`unknown table ${table}`);
    }
    const filters: Array<[string, unknown]> = [];
    const api = {
      select(_columns?: string) {
        return api;
      },
      eq(column: string, value: unknown) {
        filters.push([column, value]);
        return api;
      },
      limit(_count: number) {
        return api;
      },
      maybeSingle() {
        const row = tables[table].find((item) => filters.every(([column, value]) => item[column] === value)) ?? null;
        return Promise.resolve({ data: row, error: null });
      },
      insert(payload: Row) {
        if (table === 'stripe_webhook_events' && tables[table].some((item) => item.id === payload.id)) {
          return Promise.resolve({ data: null, error: { message: 'duplicate key', code: '23505' } });
        }
        tables[table].push({ ...payload });
        return Promise.resolve({ data: null, error: null });
      },
      upsert(payload: Row, options?: { onConflict?: string }) {
        const key = options?.onConflict;
        if (!key) {
          throw new Error('upsert requires onConflict');
        }
        let row = tables[table].find((item) => item[key] === payload[key]);
        if (row) {
          Object.assign(row, payload);
        } else {
          row = { ...payload };
          if (table === 'customers' && row.id == null) {
            row.id = crypto.randomUUID();
          }
          tables[table].push(row);
        }
        const saved = row;
        const result = Promise.resolve({ data: null, error: null });
        return Object.assign(result, {
          select() {
            return {
              maybeSingle: () => Promise.resolve({ data: saved, error: null }),
            };
          },
        });
      },
      update(payload: Row) {
        return {
          eq(column: string, value: unknown) {
            for (const item of tables[table]) {
              if (item[column] === value) {
                Object.assign(item, payload);
              }
            }
            return Promise.resolve({ data: null, error: null });
          },
        };
      },
    };
    return api;
  }

  return {
    tables,
    client: { from } as unknown as SupabaseClient,
  };
}

async function sign(body: string, secret = SECRET, timestamp = Math.floor(Date.now() / 1000)) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${body}`));
  const hex = Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
  return `t=${timestamp},v1=${hex}`;
}

function subscriptionEvent(id: string, created: number, snapshotStatus: string, periodEnd: number) {
  return {
    id,
    object: 'event',
    type: 'customer.subscription.updated',
    created,
    data: {
      object: {
        id: 'sub_123',
        object: 'subscription',
        status: snapshotStatus,
        customer: 'cus_123',
        current_period_end: periodEnd,
      },
    },
  };
}

async function post(
  body: unknown,
  deps: { supabase?: SupabaseClient; stripe?: StripeClient },
  signature?: string,
) {
  const raw = JSON.stringify(body);
  const response = await handleStripeWebhook(
    new Request('https://example.test/functions/v1/stripe-webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'stripe-signature': signature ?? (await sign(raw)),
      },
      body: raw,
    }),
    { ...deps, webhookSecret: SECRET },
  );
  const text = await response.text();
  assert(response.headers.get('access-control-allow-origin') === null, 'webhook must not send Access-Control-Allow-Origin');
  return { response, text, json: text ? JSON.parse(text) : null };
}

Deno.test('older subscription event does not overwrite a newer retrieved state', async () => {
  const db = createMemoryDb();
  const retrieved: string[] = [];
  const currentPeriodEnd = 1_800_000_000;
  const stripe: StripeClient = {
    subscriptions: {
      async retrieve(id: string) {
        retrieved.push(id);
        if (retrieved.length === 1) {
          return {
            id,
            status: 'active',
            customer: 'cus_123',
            current_period_end: currentPeriodEnd,
          };
        }
        return {
          id,
          status: 'canceled',
          customer: 'cus_123',
          current_period_end: 1_111_111_111,
        };
      },
    },
    customers: {
      async retrieve(id: string) {
        return { id, email: 'Ada@Example.com' };
      },
    },
  };

  const newer = await post(
    subscriptionEvent('evt_newer', 1_700_000_200, 'canceled', 1_111_111_111),
    { supabase: db.client, stripe },
  );
  assertEquals(newer.response.status, 200);
  assertEquals(newer.json, { received: true });

  const older = await post(
    subscriptionEvent('evt_older', 1_700_000_100, 'canceled', 1_111_111_111),
    { supabase: db.client, stripe },
  );
  assertEquals(older.response.status, 200);
  assertEquals(older.json, { received: true });

  assert(retrieved.includes('sub_123'), 'newer event must re-fetch the subscription');
  assertEquals(db.tables.billing_statuses.map((row) => row.premium_active), [true]);
  assertEquals(db.tables.billing_statuses.map((row) => row.email), ['ada@example.com']);
  assertEquals(db.tables.billing_statuses.map((row) => row.current_period_end), [
    new Date(currentPeriodEnd * 1000).toISOString(),
  ]);
  assertEquals(db.tables.subscriptions.map((row) => row.status), ['active']);
  assertEquals(db.tables.subscriptions.map((row) => row.last_applied_event_created), [
    new Date(1_700_000_200 * 1000).toISOString(),
  ]);
  assertEquals(
    db.tables.stripe_webhook_events.map((row) => row.id).sort(),
    ['evt_newer', 'evt_older'],
  );
});

Deno.test('missing email returns non-2xx and is not recorded as processed', async () => {
  const db = createMemoryDb();
  let customerRetrieves = 0;
  const stripe: StripeClient = {
    subscriptions: {
      async retrieve(id: string) {
        return { id, status: 'active', customer: 'cus_missing', current_period_end: 1_800_000_000 };
      },
    },
    customers: {
      async retrieve(id: string) {
        customerRetrieves += 1;
        return { id, email: null };
      },
    },
  };

  const result = await post(
    {
      id: 'evt_no_email',
      type: 'customer.subscription.updated',
      created: 1_700_000_300,
      data: {
        object: {
          id: 'sub_missing',
          object: 'subscription',
          status: 'active',
          customer: 'cus_missing',
        },
      },
    },
    { supabase: db.client, stripe },
  );

  assert(result.response.status >= 400 && result.response.status < 600, `expected non-2xx, got ${result.response.status}`);
  assertEquals(result.response.status, 500);
  assertEquals(result.json, { error: 'Webhook processing failed' });
  assert(!result.text.includes('Unresolved'), 'response must not include the internal error');
  assert(!result.text.includes('cus_missing'), 'response must not include Stripe identifiers');
  assertEquals(customerRetrieves, 1);
  assertEquals(db.tables.stripe_webhook_events, []);
  assertEquals(db.tables.billing_statuses, []);
  assertEquals(db.tables.subscriptions, []);
});

Deno.test('signature failure gives 400 and does not record the event', async () => {
  const db = createMemoryDb();
  let retrieveCalls = 0;
  const stripe: StripeClient = {
    subscriptions: {
      async retrieve() {
        retrieveCalls += 1;
        throw new Error('should not retrieve');
      },
    },
    customers: {
      async retrieve() {
        retrieveCalls += 1;
        throw new Error('should not retrieve');
      },
    },
  };

  const raw = JSON.stringify(subscriptionEvent('evt_bad_sig', 1_700_000_400, 'active', 1_800_000_000));
  const timestamp = Math.floor(Date.now() / 1000);
  const result = await post(
    JSON.parse(raw),
    { supabase: db.client, stripe },
    `t=${timestamp},v1=${'ab'.repeat(32)}`,
  );

  assertEquals(result.response.status, 400);
  assertEquals(result.json, { error: 'Invalid Stripe signature' });
  assertEquals(retrieveCalls, 0);
  assertEquals(db.tables.stripe_webhook_events, []);
});

Deno.test('processing and signature failures hide error.message', async () => {
  const db = createMemoryDb();
  const stripe: StripeClient = {
    subscriptions: {
      async retrieve() {
        throw new Error('SENSITIVE_ERROR_DETAIL');
      },
    },
    customers: {
      async retrieve() {
        throw new Error('SENSITIVE_ERROR_DETAIL');
      },
    },
  };

  const failed = await post(
    subscriptionEvent('evt_sensitive', 1_700_000_500, 'active', 1_800_000_000),
    { supabase: db.client, stripe },
  );
  assertEquals(failed.response.status, 500);
  assertEquals(failed.json, { error: 'Webhook processing failed' });
  assert(!failed.text.includes('SENSITIVE_ERROR_DETAIL'), 'response leaked error.message');
  assertEquals(db.tables.stripe_webhook_events, []);

  const previous = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  Deno.env.delete('STRIPE_WEBHOOK_SECRET');
  try {
    const raw = JSON.stringify({ id: 'evt_no_secret', type: 'customer.subscription.updated' });
    const response = await handleStripeWebhook(
      new Request('https://example.test/functions/v1/stripe-webhook', {
        method: 'POST',
        headers: { 'stripe-signature': 't=1,v1=abc' },
        body: raw,
      }),
    );
    const text = await response.text();
    assertEquals(response.status, 500);
    assertEquals(JSON.parse(text), { error: 'Webhook processing failed' });
    assert(!text.includes('STRIPE_WEBHOOK_SECRET'), 'response leaked the missing env var name');
    assert(!text.includes('Missing required'), 'response leaked error.message');
    assert(response.headers.get('access-control-allow-origin') === null, 'webhook must not send Access-Control-Allow-Origin');
  } finally {
    if (previous === undefined) {
      Deno.env.delete('STRIPE_WEBHOOK_SECRET');
    } else {
      Deno.env.set('STRIPE_WEBHOOK_SECRET', previous);
    }
  }
});

Deno.test('past_due still counts as Premium (owner decision, unchanged)', async () => {
  const db = createMemoryDb();
  const stripe: StripeClient = {
    subscriptions: {
      async retrieve(id: string) {
        return { id, status: 'past_due', customer: 'cus_123', current_period_end: 1_800_000_000 };
      },
    },
    customers: {
      async retrieve(id: string) {
        return { id, email: 'ada@example.com' };
      },
    },
  };

  const result = await post(
    subscriptionEvent('evt_past_due', 1_700_000_600, 'active', 1_800_000_000),
    { supabase: db.client, stripe },
  );
  assertEquals(result.response.status, 200);
  assertEquals(db.tables.subscriptions.map((row) => row.status), ['past_due']);
  assertEquals(db.tables.billing_statuses.map((row) => row.premium_active), [true]);
});
