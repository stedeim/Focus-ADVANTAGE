import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountHandler } from '../supabase/functions/account-actions/handler';

function fixture(options: { authenticated?: boolean; fresh?: boolean; subscription?: boolean; applePremium?: boolean; purgeFails?: boolean } = {}) {
  const calls: { operation: string; value: unknown }[] = [];
  const user = { id: 'verified-owner', email: 'owner@example.invalid', email_confirmed_at: '2026-01-01' };
  const admin = {
    auth: {
      getUser: async () => ({ data: { user: options.authenticated === false ? null : user }, error: null }),
      getClaims: async () => ({ data: { claims: { amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - (options.fresh === false ? 3600 : 60) }] } }, error: null }),
      admin: { signOut: async () => { calls.push({ operation: 'revoke', value: user.id }); return { error: null }; },
        deleteUser: async (id: string) => { calls.push({ operation: 'delete', value: id }); return { error: null }; } },
    },
    rpc: async (name: string, args: { p_email: string }) => { calls.push({ operation: `rpc.${name}`, value: args.p_email }); return { error: options.purgeFails ? { message: 'fixture' } : null }; },
    from: (table: string) => {
      const query = { select: () => query, eq: (field: string, value: string) => { calls.push({ operation: `${table}.${field}`, value }); return query; },
        order: () => query, limit: () => query,
        maybeSingle: async () => ({ data: ['billing_statuses', 'account_billing_links'].includes(table)
          ? { stripe_customer_id: 'cus_verified', premium_active: options.subscription } : null, error: null }) };
      return query;
    },
  };
  const handler = createAccountHandler({ adminClient: () => admin as any, env: () => 'https://focusadvantage.io', cors: {},
    json: (data, status = 200) => new Response(JSON.stringify(data), { status }),
    hasApplePremium: async (_, userId) => {
      assert.equal(userId, user.id);
      return Boolean(options.applePremium);
    },
    systeme: async () => { throw new Error('Unexpected sequence request'); },
    stripe: async (path, method) => {
      calls.push({ operation: `stripe.${method || 'GET'}`, value: path });
      if (path === 'customers/cus_verified') return { email: user.email };
      if (path.startsWith('subscriptions?')) return { has_more: false, data: options.subscription ? [{ id: 'sub_verified', customer: 'cus_verified', status: 'active' }] : [] };
      if (path === 'billing_portal/sessions') return { url: 'https://billing.stripe.com/p/session/fixture' };
      if (path === 'subscriptions/sub_verified' && method === 'DELETE') return { status: 'canceled' };
      throw new Error('Unexpected billing request');
    },
  });
  const request = (body: unknown, authenticated = true) => handler(new Request('https://fixture.invalid/account-actions', {
    method: 'POST', headers: authenticated ? { Authorization: 'Bearer synthetic-token', 'Content-Type': 'application/json' } : {}, body: JSON.stringify(body),
  }));
  return { request, calls };
}

test('account endpoint rejects absent and invalid authentication before accessing billing', async () => {
  const f = fixture();
  assert.equal((await f.request({ action: 'billing_portal' }, false)).status, 401);
  assert.equal(f.calls.length, 0);
  const invalid = fixture({ authenticated: false });
  assert.equal((await invalid.request({ action: 'delete', confirmation: 'DELETE' })).status, 401);
  assert.equal(invalid.calls.length, 0);
});
test('billing ignores client-supplied email and customer identity', async () => {
  const f = fixture();
  assert.equal((await f.request({ action: 'billing_portal', email: 'other@example.invalid', customerId: 'cus_other' })).status, 200);
  assert.deepEqual(f.calls[0], { operation: 'account_billing_links.user_id', value: 'verified-owner' });
  assert.ok(f.calls.some((call) => call.value === 'customers/cus_verified'));
  assert.ok(!f.calls.some((call) => call.value === 'cus_other'));
});
test('web checkout skips a new Stripe payment for either existing subscription', async () => {
  for (const options of [{ subscription: true }, { applePremium: true }]) {
    const f = fixture(options);
    const response = await f.request({ action: 'checkout' });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { alreadyActive: true });
    assert.ok(!f.calls.some(call => call.operation.startsWith('stripe.')));
  }
});
test('old authentication cannot cancel a subscription or delete the account', async () => {
  const f = fixture({ fresh: false, subscription: true });
  assert.equal((await f.request({ action: 'delete', confirmation: 'DELETE', cancelSubscription: true })).status, 403);
  assert.ok(!f.calls.some((call) => call.operation === 'delete' || call.operation === 'stripe.DELETE'));
});
test('active subscription cancellation requires explicit confirmation', async () => {
  const f = fixture({ subscription: true });
  assert.equal((await f.request({ action: 'delete', confirmation: 'DELETE' })).status, 409);
  assert.ok(!f.calls.some((call) => call.operation === 'delete' || call.operation === 'stripe.DELETE'));
});
test('confirmed deletion revokes and deletes only the verified caller', async () => {
  const f = fixture({ subscription: true });
  const result = await f.request({ action: 'delete', confirmation: 'DELETE', cancelSubscription: true, userId: 'other-user' });
  assert.equal(result.status, 200);
  assert.deepEqual(f.calls.filter((call) => call.operation === 'delete' || call.operation === 'revoke'),
    [{ operation: 'revoke', value: 'verified-owner' }, { operation: 'delete', value: 'verified-owner' }]);
  assert.ok(f.calls.some((call) => call.operation === 'stripe.DELETE' && call.value === 'subscriptions/sub_verified'));
});

test('deletion removes email-keyed billing and legacy rows before the auth user, and stops if that fails', async () => {
  const ok = fixture({ subscription: true });
  assert.equal((await ok.request({ action: 'delete', confirmation: 'DELETE', cancelSubscription: true })).status, 200);
  const order = ok.calls.map((call) => call.operation).filter((op) => ['rpc.purge_account_email_data', 'revoke', 'delete'].includes(op));
  assert.deepEqual(order, ['rpc.purge_account_email_data', 'revoke', 'delete']);
  assert.equal(ok.calls.find((call) => call.operation === 'rpc.purge_account_email_data')?.value, 'owner@example.invalid');

  const failing = fixture({ subscription: true, purgeFails: true });
  const response = await failing.request({ action: 'delete', confirmation: 'DELETE', cancelSubscription: true });
  assert.equal(response.status, 503);
  assert.ok(!failing.calls.some((call) => call.operation === 'delete' || call.operation === 'revoke'));
});
