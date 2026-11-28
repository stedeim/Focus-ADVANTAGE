import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBillingHandler } from '../supabase/functions/billing-status/handler';

test('anonymous billing lookup cannot use a supplied email as identity', async () => {
  let lookedUp = false;
  const handler = createBillingHandler({ authenticate: async () => null, load: async () => { lookedUp = true; return { premium_active: true }; } });
  const response = await handler(new Request('https://fixture.invalid?email=other@example.invalid', { method: 'POST', body: JSON.stringify({ email: 'other@example.invalid' }) }));
  assert.equal(response.status, 401);
  assert.equal(lookedUp, false);
});
test('billing status uses only the authenticated identity and omits provider IDs', async () => {
  const identity = { id: 'fixture-owner', email: 'owner@example.invalid' };
  const handler = createBillingHandler({ authenticate: async () => identity, load: async (actual) => {
    assert.deepEqual(actual, identity);
    return { premium_active: true, stripe_customer_id: 'private-customer-id' };
  } });
  const response = await handler(new Request('https://fixture.invalid?email=other@example.invalid'));
  assert.deepEqual(await response.json(), { email: identity.email, premium_active: true, current_period_end: null });
});
