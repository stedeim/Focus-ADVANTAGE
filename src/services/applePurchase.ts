import { Capacitor, registerPlugin } from '@capacitor/core';
import { getSupabaseClient } from '../lib/supabaseClient';
import { fetchBillingStatus } from './billing';

const store = registerPlugin<{
  product(options: { productId: string }): Promise<{ price: string }>;
  purchase(options: { productId: string; accountId: string }): Promise<{ status: 'purchased' | 'pending' | 'cancelled'; transactionId?: string }>;
  transactions(options: { productId: string; restore: boolean }): Promise<{ ids: string[] }>;
  finish(options: { transactionId: string }): Promise<void>;
  manage(): Promise<void>;
}>('StorePurchases');

const productId = import.meta.env?.VITE_APPLE_PREMIUM_PRODUCT_ID?.trim() ?? '';
export const iosPurchasesEnabled = () => Capacitor.getPlatform() === 'ios' && Boolean(productId);
export const loadApplePrice = () => store.product({ productId });
export const manageAppleSubscription = () => store.manage();

async function verify(transactionId: string, accountId: string) {
  const client = getSupabaseClient();
  const session = (await client?.auth.getSession())?.data.session;
  if (session?.user.id !== accountId) throw new Error('Sign in with the account used for the purchase.');
  const { data, error } = await client!.functions.invoke<{ active: boolean }>('apple-purchase', {
    body: { transactionId }, headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error || !data || typeof data.active !== 'boolean') throw new Error('Purchase verification did not finish. Try Restore purchases.');
  await store.finish({ transactionId });
  return data.active;
}

export async function subscribeWithApple(accountId: string) {
  const client = getSupabaseClient();
  const session = (await client?.auth.getSession())?.data.session;
  if (!client || !session?.user.email || session.user.id !== accountId) throw new Error('Sign in before subscribing.');
  const active = await fetchBillingStatus(session.user.email);
  if (active) return 'already-active';
  if (active === null) throw new Error('Could not check your current plan. Try again shortly.');
  const { data, error } = await client.functions.invoke<{ ready: boolean }>('apple-purchase', {
    body: { productId }, headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error || !data?.ready) throw new Error('App Store checkout is currently unavailable.');
  const result = await store.purchase({ productId, accountId });
  if (result.status !== 'purchased') return result.status;
  if (!result.transactionId || !await verify(result.transactionId, accountId)) return 'pending';
  return 'purchased';
}

export async function syncApplePurchases(accountId: string, restore = false) {
  const { ids } = await store.transactions({ productId, restore });
  const results = await Promise.allSettled(ids.map(id => verify(id, accountId)));
  if (results.some(result => result.status === 'fulfilled' && result.value)) return true;
  if (restore && results.some(result => result.status === 'rejected')) {
    throw new Error('Could not verify a purchase on this account. Check that you are signed in to the original account.');
  }
  return false;
}
