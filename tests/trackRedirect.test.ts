import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSafeRedirect } from '../supabase/functions/track/safeRedirect';

const appUrl = 'https://app.focusadvantage.io';
const HOME = 'https://app.focusadvantage.io/';

test('allows the configured APP_URL host and known Focus Advantage hosts', () => {
  assert.equal(resolveSafeRedirect('https://app.focusadvantage.io/account', { appUrl }), 'https://app.focusadvantage.io/account');
  assert.equal(resolveSafeRedirect('https://focusadvantage.io/', { appUrl }), 'https://focusadvantage.io/');
  assert.equal(resolveSafeRedirect('https://www.focusadvantage.io/privacy', { appUrl }), 'https://www.focusadvantage.io/privacy');
});

test('same-site paths resolve onto the app origin', () => {
  assert.equal(resolveSafeRedirect('/account?tab=1', { appUrl }), 'https://app.focusadvantage.io/account?tab=1');
});

test('missing or empty targets fall back to the app home', () => {
  assert.equal(resolveSafeRedirect(null, { appUrl }), HOME);
  assert.equal(resolveSafeRedirect('', { appUrl }), HOME);
  assert.equal(resolveSafeRedirect(undefined), 'https://focusadvantage.io/');
});

test('other hosts, lookalikes and subdomain tricks are not followed', () => {
  for (const bad of [
    'https://evil.example/phish',
    'https://focusadvantage.io.evil.example/',
    'https://evilfocusadvantage.io/',
    'https://focusadvantage.io@evil.example/',
    'https://user:pw@focusadvantage.io/',
    'https://sub.focusadvantage.io/',
    'https://focusadvantage.io:8443/',
  ]) {
    assert.equal(resolveSafeRedirect(bad, { appUrl }), HOME, bad);
  }
});

test('non-https schemes, protocol-relative URLs and backslash tricks are not followed', () => {
  for (const bad of [
    'http://focusadvantage.io/',
    'javascript:alert(1)',
    'data:text/html,hi',
    '//evil.example/',
    '/\\evil.example/',
    '\\\\evil.example',
    'https://focusadvantage.io/\r\nSet-Cookie: x=1',
    'not a url',
  ]) {
    assert.equal(resolveSafeRedirect(bad, { appUrl }), HOME, JSON.stringify(bad));
  }
});

test('an http or invalid APP_URL does not widen the allowlist', () => {
  assert.equal(resolveSafeRedirect('http://app.example/', { appUrl: 'http://app.example' }), 'https://focusadvantage.io/');
  assert.equal(resolveSafeRedirect('https://evil.example/', { appUrl: 'nope' }), 'https://focusadvantage.io/');
});
