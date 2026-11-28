import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPreferences, isOngoingSubscription, recentlyAuthenticated, validatePreferences, verifyCustomerEmail } from '../supabase/functions/_shared/accountPolicy';
import { desiredSequenceTags, renderNotification } from '../supabase/functions/_shared/notifications';

test('optional email preferences require explicit booleans and a valid timezone', () => {
  assert.deepEqual(defaultPreferences(), { tips: false, reminders: false, weekly_summary: false, timezone: 'UTC' });
  assert.equal(validatePreferences({ ...defaultPreferences(), tips: true, timezone: 'America/Edmonton' }).tips, true);
  for (const invalid of [{ tips: 'true' }, { ...defaultPreferences(), timezone: 'not/a/timezone' }, null]) assert.throws(() => validatePreferences(invalid));
});
test('deletion requires a fresh authentication method, not a recently refreshed token', () => {
  const now = 1800000000000;
  assert.equal(recentlyAuthenticated({ iat: now / 1000 }, now), false);
  assert.equal(recentlyAuthenticated({ amr: [{ method: 'otp', timestamp: now / 1000 - 120 }] }, now), true);
  assert.equal(recentlyAuthenticated({ amr: [{ method: 'otp', timestamp: now / 1000 - 601 }] }, now), false);
  assert.equal(recentlyAuthenticated({ amr: [{ method: 'token_refresh', timestamp: now / 1000 }] }, now), false);
  assert.equal(recentlyAuthenticated({ amr: [{ method: 'otp', timestamp: now / 1000 + 600 }] }, now), false);
});
test('billing rejects a different customer identity and treats unpaid/trial subscriptions as ongoing', () => {
  assert.doesNotThrow(() => verifyCustomerEmail({ email: 'USER@example.invalid' }, 'user@example.invalid'));
  assert.throws(() => verifyCustomerEmail({ email: 'other@example.invalid' }, 'user@example.invalid'));
  assert.throws(() => verifyCustomerEmail({ email: 'user@example.invalid', deleted: true }, 'user@example.invalid'));
  for (const status of ['active', 'trialing', 'past_due', 'unpaid', 'incomplete']) assert.equal(isOngoingSubscription(status), true);
  assert.equal(isOngoingSubscription('canceled'), false);
});
test('notification rendering only accepts registered templates and safe configuration', () => {
  assert.match(renderNotification('welcome', 'https://focusadvantage.io', 'support@example.invalid').text, /Today’s Mission/);
  assert.throws(() => renderNotification('arbitrary-template', 'https://focusadvantage.io', 'support@example.invalid'));
  assert.throws(() => renderNotification('welcome', 'javascript:alert(1)', 'support@example.invalid'));
  assert.throws(() => renderNotification('welcome', 'https://focusadvantage.io', 'bad\nheader'));
});
test('optional campaign eligibility stops onboarding when the user progresses or opts out', () => {
  const preferences = { tips: true, reminders: true, weekly_summary: false };
  assert.deepEqual(desiredSequenceTags(preferences, null, false, 10 * 86400_000), { first_block: true, review: false, return: false, weekly: false });
  assert.deepEqual(desiredSequenceTags(preferences, 86400_000, true, 10 * 86400_000), { first_block: false, review: false, return: true, weekly: false });
  assert.deepEqual(desiredSequenceTags(defaultPreferences(), 1, false), { first_block: false, review: false, return: false, weekly: false });
});

test('unsubscribe tokens cannot be moved to another account or forged', async () => {
  const { unsubscribeToken, verifyUnsubscribe } = await import('../supabase/functions/_shared/unsubscribe');
  const secret = 'synthetic-test-only-secret-32-characters';
  const id = '00000000-0000-4000-8000-000000000001';
  const token = await unsubscribeToken(id, secret);
  assert.equal(await verifyUnsubscribe(id, token, secret), true);
  assert.equal(await verifyUnsubscribe('00000000-0000-4000-8000-000000000002', token, secret), false);
  assert.equal(await verifyUnsubscribe(id, token.slice(0, -1) + '!', secret), false);
});
