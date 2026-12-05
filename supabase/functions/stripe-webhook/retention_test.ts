import { billingWritePlan } from './retention.ts';

function assertEquals(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: ${String(actual)} !== ${String(expected)}`);
  }
}

Deno.test('subscription deleted and updated never insert billing rows', () => {
  for (const type of ['customer.subscription.deleted', 'customer.subscription.updated']) {
    assertEquals(billingWritePlan(type, false, false), 'skip', `${type} no auth and no row`);
    assertEquals(billingWritePlan(type, false, true), 'skip', `${type} no auth user`);
    assertEquals(billingWritePlan(type, true, false), 'skip', `${type} no existing row`);
    assertEquals(billingWritePlan(type, true, true), 'update', `${type} updates the existing row`);
  }
});

Deno.test('other billing events can still create rows', () => {
  for (const type of ['checkout.session.completed', 'invoice.paid', 'customer.subscription.created']) {
    assertEquals(billingWritePlan(type, false, false), 'upsert', type);
    assertEquals(billingWritePlan(type, true, true), 'upsert', `${type} existing`);
  }
});
