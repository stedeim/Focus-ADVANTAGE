import test from 'node:test';
import assert from 'node:assert/strict';
import { allowStripeCheckout } from '../src/lib/nativeShell.ts';

test('Stripe checkout is allowed on web and blocked on native', () => {
  assert.equal(allowStripeCheckout(false), true);
  assert.equal(allowStripeCheckout(true), false);
});
