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

Deno.test('a tagged invoice with no subscription id skips and does not retry', async () => {
  Deno.env.set('STRIPE_SECRET_KEY', 'sk_test_webhook');
  const restore = withFetch(() => {
    throw new Error('lookup must not run when the invoice has no subscription id');
  });
  try {
    for (const type of ['invoice.paid', 'invoice.payment_failed'] as const) {
      const { tables, supabase } = recordingClient();
      await applyEvent(supabase as never, type, {
        customer: taggedCustomer,
        customer_email: 'person@example.com',
      });
      assert(tables.length === 0, `${type} writes nothing`);
    }
  } finally {
    restore();
    Deno.env.delete('STRIPE_SECRET_KEY');
  }
});

Deno.test('invoice subscription id falls back to parent.subscription_details.subscription', async () => {
  Deno.env.set('STRIPE_SECRET_KEY', 'sk_test_webhook');
  const before = Math.floor(Date.parse('2026-05-01T00:00:00.000Z') / 1000);
  const invoice = {
    customer: taggedCustomer,
    customer_email: 'person@example.com',
    parent: { subscription_details: { subscription: 'sub_parent' } },
  };

  let lookedUp = '';
  const older = withFetch((url) => {
    lookedUp = url;
    return new Response(JSON.stringify({ id: 'sub_parent', created: before, status: 'active' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  const skipped = recordingClient();
  try {
    await applyEvent(skipped.supabase as never, 'invoice.paid', invoice);
    assert(lookedUp.includes('/subscriptions/sub_parent'), 'parent id');
    assert(skipped.tables.length === 0, 'older subscription writes nothing');
  } finally {
    older();
  }

  const direct = withFetch((url) => {
    lookedUp = url;
    return new Response('missing', { status: 404 });
  });
  const preferred = recordingClient();
  try {
    await applyEvent(preferred.supabase as never, 'invoice.payment_failed', {
      ...invoice,
      subscription: 'sub_direct',
    });
    assert(lookedUp.includes('/subscriptions/sub_direct'), 'object.subscription wins');
    assert(!lookedUp.includes('sub_parent'), 'parent is not used when object.subscription is set');
    assert(preferred.tables.length === 0, '404 writes nothing');
  } finally {
    direct();
  }

  const failed = withFetch(() => new Response('unavailable', { status: 502 }));
  const retried = recordingClient();
  try {
    await applyEvent(retried.supabase as never, 'invoice.paid', invoice);
    throw new Error('expected a retry');
  } catch (error) {
    const failure = webhookFailure(error);
    assert(failure.status === 500, 'lookup failure still retries');
    assert(failure.recordsEvent === false, 'not recorded');
    assert(retried.tables.length === 0, 'no write');
  } finally {
    failed();
    Deno.env.delete('STRIPE_SECRET_KEY');
  }
});

Deno.test('a billing event with no Stripe secret returns 500 and writes nothing', async () => {
  Deno.env.delete('STRIPE_SECRET_KEY');
  Deno.env.delete('STRIPE_API_KEY');
  const restore = withFetch(() => {
    throw new Error('stripe must not be called without a secret');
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
    const failure = webhookFailure(error);
    assert(failure.status === 500, 'status');
    assert(failure.recordsEvent === false, 'not recorded');
    assert(tables.length === 0, 'no write');
  } finally {
    restore();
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
