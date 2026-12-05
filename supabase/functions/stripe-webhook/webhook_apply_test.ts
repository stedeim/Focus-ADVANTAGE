import { applyEvent, CustomerLookupError, webhookFailure } from './process.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function recordingClient() {
  const tables: string[] = [];
  const chain = {
    select: () => chain,
    eq: () => chain,
    limit: () => chain,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    upsert: () => {
      tables.push('upsert');
      return Promise.resolve({ error: null });
    },
    update: () => chain,
    insert: () => {
      tables.push('insert');
      return Promise.resolve({ error: null });
    },
  };
  const supabase = {
    from(table: string) {
      tables.push(table);
      return chain;
    },
  };
  return { tables, supabase };
}

function withFetch(handler: (url: string) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (input) => Promise.resolve(handler(String(input)));
  return () => {
    globalThis.fetch = original;
  };
}

const taggedCustomer = {
  id: 'cus_1',
  metadata: {
    fa_account_deleted: 'true',
    fa_account_deleted_at: '2026-06-01T00:00:00.800Z',
  },
};

Deno.test('a customer GET failure returns 500 and writes nothing', async () => {
  Deno.env.set('STRIPE_SECRET_KEY', 'sk_test_webhook');
  const restore = withFetch((url) => {
    assert(url.includes('/customers/cus_1'), 'customer get');
    return new Response('unavailable', { status: 500 });
  });
  const { tables, supabase } = recordingClient();
  try {
    await applyEvent(supabase as never, 'checkout.session.completed', {
      customer: 'cus_1',
      customer_email: 'person@example.com',
      created: 1_700_000_000,
    });
    throw new Error('expected a retry');
  } catch (error) {
    assert(error instanceof CustomerLookupError, 'retry error');
    const failure = webhookFailure(error);
    assert(failure.status === 500, 'status');
    assert(failure.recordsEvent === false, 'stripe retries');
    assert(tables.length === 0, 'no write');
  } finally {
    restore();
    Deno.env.delete('STRIPE_SECRET_KEY');
  }
});

Deno.test('invoice.paid skips a missing subscription and retries any other lookup failure', async () => {
  Deno.env.set('STRIPE_SECRET_KEY', 'sk_test_webhook');
  const invoice = {
    customer: taggedCustomer,
    subscription: 'sub_1',
    customer_email: 'person@example.com',
  };

  const missing = withFetch((url) => {
    assert(url.includes('/subscriptions/sub_1'), 'subscription get');
    return new Response('missing', { status: 404 });
  });
  const skipped = recordingClient();
  try {
    await applyEvent(skipped.supabase as never, 'invoice.paid', invoice);
    assert(skipped.tables.length === 0, '404 writes nothing');
  } finally {
    missing();
  }

  const failed = withFetch(() => new Response('unavailable', { status: 502 }));
  const retried = recordingClient();
  try {
    await applyEvent(retried.supabase as never, 'invoice.paid', invoice);
    throw new Error('expected a retry');
  } catch (error) {
    const failure = webhookFailure(error);
    assert(failure.status === 500, 'status');
    assert(failure.recordsEvent === false, 'not recorded');
    assert(retried.tables.length === 0, 'no write');
  } finally {
    failed();
    Deno.env.delete('STRIPE_SECRET_KEY');
  }
});
