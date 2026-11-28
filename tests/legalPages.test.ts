import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PrivacyPage } from '../src/pages/PrivacyPage';
import { TermsPage } from '../src/pages/TermsPage';
import { SupportPage } from '../src/pages/SupportPage';
import { DeleteAccountPage } from '../src/pages/DeleteAccountPage';
import { LEGAL_EFFECTIVE_DATE } from '../src/lib/brand';
import { isLegalPath, normalizePath } from '../src/lib/appPath';

const html = (component: Parameters<typeof createElement>[0]) => renderToStaticMarkup(createElement(component));

test('privacy and terms name the company, address and support email', () => {
  for (const page of [PrivacyPage, TermsPage]) {
    const text = html(page);
    assert.match(text, /Melcom Technologies Ltd\./);
    assert.match(text, /hello@focusadvantage\.io/);
  }
  assert.match(html(PrivacyPage), /Unit 317, 2116 27 Avenue NE, Calgary AB T2E 7A6/);
  assert.match(html(TermsPage), /Unit 317, 2116 27 Avenue NE, Calgary AB T2E 7A6/);
});

test('effective date stays a visible placeholder until deploy and governing law is Alberta', () => {
  assert.match(LEGAL_EFFECTIVE_DATE, /^\[EFFECTIVE DATE: set at deploy\]$/);
  assert.match(html(PrivacyPage), /EFFECTIVE DATE: set at deploy/);
  assert.match(html(TermsPage), /EFFECTIVE DATE: set at deploy/);
  assert.match(html(TermsPage), /Province of Alberta/);
});

test('terms keep the web price and say Apple shows the iPhone price', () => {
  const text = html(TermsPage);
  assert.match(text, /\$9\.99 USD per month/);
  assert.match(text, /Apple shows the price/);
});

test('support and delete pages give the email and the in-app deletion steps', () => {
  assert.match(html(SupportPage), /hello@focusadvantage\.io/);
  const text = html(DeleteAccountPage);
  assert.match(text, /Account tab/);
  assert.match(text, /type DELETE/);
  assert.match(text, /hello@focusadvantage\.io/);
});

test('legal paths are recognised with or without a trailing slash', () => {
  assert.equal(normalizePath('/privacy/'), '/privacy');
  assert.ok(isLegalPath('/delete-account/'));
  assert.ok(!isLegalPath('/account'));
});
