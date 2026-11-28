import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNativeAuthCallback } from '../src/lib/authCallback';

test('native credentials are accepted only on the exact registered callback route', () => {
  assert.equal(isNativeAuthCallback('focusadvantage://auth/callback?code=fixture'), true);
  assert.equal(isNativeAuthCallback('focusadvantage://auth/callback#access_token=fixture'), true);
  for (const url of ['https://auth/callback', 'focusadvantage://billing/success?code=fixture',
    'focusadvantage://other/callback', 'focusadvantage://auth/callback/extra',
    'focusadvantage://user@auth/callback', 'focusadvantage://auth:123/callback', 'broken']) {
    assert.equal(isNativeAuthCallback(url), false, url);
  }
});
