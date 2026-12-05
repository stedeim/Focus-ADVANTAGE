import { billingWritePlan, deletedAtFromCustomer, tombstoneAction, type TombstoneAction } from './retention.ts';

function assertEquals(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: ${String(actual)} !== ${String(expected)}`);
  }
}

const deletedAt = '2026-06-01T00:00:00.800Z';
const before = Math.floor(Date.parse('2026-05-01T00:00:00.000Z') / 1000);
const after = Math.floor(Date.parse('2026-07-01T00:00:00.000Z') / 1000);
const sameSecond = Math.floor(Date.parse(deletedAt) / 1000);

function decide(
  type: string,
  overrides: Partial<Parameters<typeof tombstoneAction>[0]> = {},
): TombstoneAction {
  return tombstoneAction({
    type,
    tagged: true,
    deletedAt,
    createdUnix: after,
    getFailed: false,
    subscriptionMissing: false,
    ...overrides,
  });
}

Deno.test('pay-before-signup writes when the customer has no deletion marker', () => {
  for (const type of ['checkout.session.completed', 'invoice.paid', 'customer.subscription.created']) {
    assertEquals(decide(type, { tagged: false, deletedAt: null }), 'write', type);
    assertEquals(billingWritePlan(type, false), 'upsert', `${type} creates a row`);
  }
});

Deno.test('a rebuy in the same second is a new purchase for checkout and subscription.created', () => {
  for (const type of ['checkout.session.completed', 'customer.subscription.created']) {
    assertEquals(decide(type, { createdUnix: sameSecond }), 'write_and_clear', `${type} same second`);
    assertEquals(decide(type, { createdUnix: after }), 'write_and_clear', `${type} later`);
    assertEquals(decide(type, { createdUnix: before }), 'skip', `${type} older`);
  }
});

Deno.test('invoice, updated and deleted skip only at or before the deletion second', () => {
  for (const type of ['invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted']) {
    assertEquals(decide(type, { createdUnix: before }), 'skip', `${type} before`);
    assertEquals(decide(type, { createdUnix: sameSecond }), 'skip', `${type} same second`);
    assertEquals(decide(type, { createdUnix: after }), 'write', `${type} after`);
  }
  assertEquals(billingWritePlan('customer.subscription.updated', false), 'skip', 'updated does not insert');
  assertEquals(billingWritePlan('customer.subscription.deleted', true), 'update', 'deleted updates an existing row');
});

Deno.test('a tagged customer with an unresolved created time retries unless the subscription is missing', () => {
  assertEquals(
    decide('invoice.paid', { createdUnix: null, subscriptionMissing: false }),
    'retry',
    'lookup failure retries',
  );
  assertEquals(
    decide('invoice.paid', { createdUnix: null, subscriptionMissing: true }),
    'skip',
    '404 skips',
  );
  assertEquals(
    decide('checkout.session.completed', { createdUnix: null, subscriptionMissing: false }),
    'retry',
    'missing session created retries',
  );
});

Deno.test('a tag with a missing or unparseable fa_account_deleted_at skips billing writes', () => {
  for (const type of ['checkout.session.completed', 'invoice.paid', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted']) {
    assertEquals(decide(type, { deletedAt: null }), 'skip', `${type} missing timestamp`);
    assertEquals(decide(type, { deletedAt: 'not-a-timestamp' }), 'skip', `${type} unparseable timestamp`);
  }
  assertEquals(
    deletedAtFromCustomer({ id: 'cus_1', metadata: { fa_account_deleted: 'true' } }),
    null,
    'missing timestamp',
  );
});

Deno.test('a failed customer GET is a retry and does not write', () => {
  const action = tombstoneAction({
    type: 'checkout.session.completed',
    tagged: false,
    deletedAt: null,
    createdUnix: after,
    getFailed: true,
    subscriptionMissing: false,
  });
  assertEquals(action, 'retry', 'GET failure');
  assertEquals(action === 'retry', true, 'no write');
});
