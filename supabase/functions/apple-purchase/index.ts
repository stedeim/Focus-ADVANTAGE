import { adminClient, cors, json } from '../_shared/server.ts';
import { appleSubscription, prepareApplePurchase } from '../_shared/appleSubscriptions.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (Deno.env.get('APPLE_IAP_ENABLED') !== 'true') return json({ error: 'App Store purchases are unavailable.' }, 503);
  const admin = adminClient();
  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json({ error: 'Sign in to restore your purchase.' }, 401);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user?.email_confirmed_at) return json({ error: 'Sign in to a verified account.' }, 401);
  try {
    const { productId, transactionId } = await request.json();
    if (transactionId === undefined) {
      await prepareApplePurchase(productId);
      return json({ ready: true });
    }
    if (typeof transactionId !== 'string') return json({ error: 'Invalid transaction.' }, 400);
    const subscription = await appleSubscription(transactionId, data.user.id);
    const { error: saveError } = await admin.from('apple_subscription_links').upsert({
      original_transaction_id: subscription.originalId, user_id: data.user.id,
    }, { onConflict: 'original_transaction_id', ignoreDuplicates: true });
    if (saveError) throw saveError;
    const { data: binding, error: readError } = await admin.from('apple_subscription_links')
      .select('user_id').eq('original_transaction_id', subscription.originalId).single();
    if (readError || binding.user_id !== data.user.id) throw new Error('Subscription ownership could not be confirmed.');
    return json({ active: subscription.active });
  } catch { return json({ error: 'Could not confirm the purchase on this account. Try Restore purchases.' }, 409); }
});
