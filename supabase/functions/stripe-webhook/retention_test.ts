import { billingWritePlan, deletedAtFromCustomer, tombstoneAction } from './retention.ts';

function assertEquals(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: ${String(actual)} !== ${String(expected)}`);
  }
}

const deletedAt = '2026-06-01T00:00:00.000Z';
const before = Math.floor(Date.parse('2026-05-01T00:00:00.000Z') / 1000);
const after = Math.floor(Date.parse('2026-07-01T00:00:00.000Z') / 1000);
const same = Math.floor(Date.parse(deletedAt) / 1000);

Deno.test('pay-before-signup writes when the customer has no deletion marker', () => {
  for (const type of ['checkout.session.completed', 'invoice.paid', 'customer.subscription.created']) {
    assertEquals(tombstoneAction({ type, deletedAt: null, createdUnix: after, getFailed: false }), 'write', type);
    assertEquals(billingWritePlan(type, false), 'upsert', `${type} creates a row`);
  }
});

Deno.test('a newer checkout or subscription.created clears the tombstone and writes', () => {
  for (const type of ['checkout.session.completed', 'customer.subscription.created']) {
    assertEquals(
      tombstoneAction({ type, deletedAt, createdUnix: after, getFailed: false }),
      'write_and_clear',
      type,
    );
    assertEquals(
      tombstoneAction({ type, deletedAt, createdUnix: before, getFailed: false }),
      'skip',
      `${type} older`,
    );
    assertEquals(
      tombstoneAction({ type, deletedAt, createdUnix: same, getFailed: false }),
      'skip',
      `${type} equal`,
    );
  }
});

Deno.test('invoice, updated and deleted skip only when the subscription was created at or before deletion', () => {
  for (const type of ['invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted']) {
    assertEquals(tombstoneAction({ type, deletedAt, createdUnix: before, getFailed: false }), 'skip', `${type} before`);
    assertEquals(tombstoneAction({ type, deletedAt, createdUnix: same, getFailed: false }), 'skip', `${type} equal`);
    assertEquals(tombstoneAction({ type, deletedAt, createdUnix: after, getFailed: false }), 'write', `${type} after`);
  }
  assertEquals(billingWritePlan('customer.subscription.updated', false), 'skip', 'updated does not insert');
  assertEquals(billingWritePlan('customer.subscription.deleted', true), 'update', 'deleted updates an existing row');
  assertEquals(billingWritePlan('customer.subscription.updated', true), 'update', 'updated updates an existing row');
});

Deno.test('a failed customer GET is a retry and does not write', () => {
  assertEquals(
    tombstoneAction({ type: 'checkout.session.completed', deletedAt, createdUnix: after, getFailed: true }),
    'retry',
    'checkout',
  );
  assertEquals(
    tombstoneAction({ type: 'invoice.paid', deletedAt: null, createdUnix: after, getFailed: true }),
    'retry',
    'invoice',
  );
  assertEquals(
    deletedAtFromCustomer({ id: 'cus_1', metadata: { fa_account_deleted: 'true', fa_account_deleted_at: deletedAt } }),
    deletedAt,
    'timestamp',
  );
});
