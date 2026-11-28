import { env } from './server.ts';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.115.0';

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const text = new TextEncoder();
const part = (value: unknown) => encode(text.encode(JSON.stringify(value)));
const decode = (value: string) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const bundleId = 'app.focusadvantage';

async function appleToken() {
  const pem = env('APPLE_IAP_PRIVATE_KEY').replace(/\\n/g, '\n').replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', decode(pem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const iat = Math.floor(Date.now() / 1000);
  const body = part({ alg: 'ES256', kid: env('APPLE_IAP_KEY_ID'), typ: 'JWT' }) + '.' +
    part({ iss: env('APPLE_IAP_ISSUER_ID'), iat, exp: iat + 300, aud: 'appstoreconnect-v1', bid: bundleId });
  return body + '.' + encode(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(body))));
}

function appleEnvironment() {
  const environment = env('APPLE_IAP_ENVIRONMENT');
  if (!['Sandbox', 'Production'].includes(environment)) throw new Error('Invalid Apple environment.');
  return environment;
}

export async function prepareApplePurchase(productId: unknown) {
  if (productId !== env('APPLE_IAP_PRODUCT_ID')) throw new Error('Unexpected App Store product.');
  appleEnvironment();
  await appleToken();
}

export async function hasApplePremium(admin: SupabaseClient, userId: string) {
  if (Deno.env.get('APPLE_IAP_ENABLED') !== 'true') return false;
  const { data: links, error } = await admin.from('apple_subscription_links')
    .select('original_transaction_id').eq('user_id', userId);
  if (error) throw new Error('Could not look up App Store subscriptions.');
  const results = await Promise.allSettled(links.map(link => appleSubscription(link.original_transaction_id, userId)));
  if (results.some(result => result.status === 'fulfilled' && result.value.active)) return true;
  if (results.some(result => result.status === 'rejected')) throw new Error('Could not verify App Store subscription.');
  return false;
}

export async function appleSubscription(transactionId: string, userId: string) {
  if (!/^\d{1,24}$/.test(transactionId)) throw new Error('Invalid App Store transaction.');
  const environment = appleEnvironment();
  const host = environment === 'Sandbox' ? 'api.storekit-sandbox.itunes.apple.com' : 'api.storekit.itunes.apple.com';
  const response = await fetch(`https://${host}/inApps/v1/subscriptions/${transactionId}`, {
    headers: { Authorization: `Bearer ${await appleToken()}` }, signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Apple subscription could not be verified.');
  const result = await response.json();
  const productId = env('APPLE_IAP_PRODUCT_ID');
  // The signed payloads here come exclusively from the authenticated Apple HTTPS API.
  // This endpoint never accepts or trusts signed payloads supplied by the client.
  for (const group of result.data ?? []) {
    for (const entry of group.lastTransactions ?? []) {
      const payload = entry.signedTransactionInfo?.split('.')[1];
      if (!payload) continue;
      const purchase = JSON.parse(new TextDecoder().decode(decode(payload)));
      if (purchase.bundleId !== bundleId || purchase.productId !== productId ||
        purchase.environment !== environment || purchase.appAccountToken?.toLowerCase() !== userId.toLowerCase() ||
        !/^\d{1,24}$/.test(purchase.originalTransactionId) || !Number.isFinite(purchase.expiresDate)) continue;
      let expires = purchase.expiresDate;
      if (entry.status === 4) {
        const renewal = entry.signedRenewalInfo?.split('.')[1];
        if (renewal) {
          const info = JSON.parse(new TextDecoder().decode(decode(renewal)));
          if (Number.isFinite(info.gracePeriodExpiresDate)) expires = info.gracePeriodExpiresDate;
        }
      }
      return { originalId: String(purchase.originalTransactionId),
        active: [1, 4].includes(entry.status) && !purchase.revocationDate && expires > Date.now() };
    }
  }
  throw new Error('This App Store purchase is not linked to this Focus Advantage account.');
}
