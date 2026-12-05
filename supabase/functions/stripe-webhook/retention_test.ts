import { GATED_BILLING_EVENTS, billingWritePlan } from './retention.ts';

function assertEquals(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: ${String(actual)} !== ${String(expected)}`);
  }
}

Deno.test('every billing event skips the write when no auth user exists', () => {
  for (const type of GATED_BILLING_EVENTS) {
    assertEquals(billingWritePlan(type, false, false), 'skip', `${type} no row`);
    assertEquals(billingWritePlan(type, false, true), 'skip', `${type} existing row`);
  }
  assertEquals(GATED_BILLING_EVENTS.length, 5, 'checkout, invoice.paid, created, updated, deleted');
});

Deno.test('subscription deleted and updated do not insert even when the auth user remains', () => {
  for (const type of ['customer.subscription.deleted', 'customer.subscription.updated']) {
    assertEquals(billingWritePlan(type, true, false), 'skip', `${type} no existing row`);
    assertEquals(billingWritePlan(type, true, true), 'update', `${type} existing row`);
  }
});

Deno.test('checkout, invoice.paid, and subscription.created can write when the auth user exists', () => {
  for (const type of ['checkout.session.completed', 'invoice.paid', 'customer.subscription.created']) {
    assertEquals(billingWritePlan(type, true, false), 'upsert', `${type} creates`);
    assertEquals(billingWritePlan(type, true, true), 'upsert', `${type} existing`);
  }
});
