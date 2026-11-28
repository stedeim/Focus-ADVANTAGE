import { defaultPreferences, isOngoingSubscription, recentlyAuthenticated, validatePreferences, verifyCustomerEmail } from '../_shared/accountPolicy.ts';

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.115.0';
type Dependencies = {
  adminClient: () => SupabaseClient; env: (name: string) => string;
  cors: Record<string, string>; json: (body: unknown, status?: number) => Response;
  stripe: (path: string, method?: string, body?: URLSearchParams) => Promise<any>;
  systeme: (path: string, method?: string, body?: unknown, allowMissing?: boolean) => Promise<any>;
  hasApplePremium?: (admin: SupabaseClient, userId: string) => Promise<boolean>;
};
export function createAccountHandler({ adminClient, env, cors, json, stripe, systeme, hasApplePremium }: Dependencies) {
return async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return json({ error: 'Sign in to manage your account.' }, 401);
    const admin = adminClient();
    const { data: identity, error: authError } = await admin.auth.getUser(token);
    const user = identity.user;
    if (authError || !user?.email_confirmed_at || !user.email) return json({ error: 'Sign in to a verified account.' }, 401);
    const { action, preferences, confirmation, cancelSubscription } = await request.json();
    const userId = user.id;
    const email = user.email.toLowerCase();
    const checked = async <T>(operation: PromiseLike<{ data: T; error: unknown }>) => {
      const { data, error } = await operation;
      if (error) throw new Error('Your account could not be updated. Please try again.');
      return data;
    };
    if (action === 'preferences') {
      const data = await checked(admin.from('email_preferences').select('tips,reminders,weekly_summary,timezone').eq('user_id', userId).maybeSingle());
      return json({ preferences: data ?? defaultPreferences() });
    }
    if (action === 'save_preferences') {
      let safe;
      try { safe = validatePreferences(preferences); } catch (e) { return json({ error: (e as Error).message }, 400); }
      await checked(admin.from('email_preferences').upsert({ user_id: userId, ...safe, updated_at: new Date().toISOString() }));
      return json({ preferences: safe });
    }
    if (action === 'export') {
      const profile = await checked(admin.from('profiles').select('*').eq('id', userId).maybeSingle());
      const sessions = [];
      // UUID keyset pagination prevents offset drift when a session is inserted during export.
      let cursor = '';
      while (true) {
        let query = admin.from('focus_sessions').select('*').eq('user_id', userId).order('id').limit(500);
        if (cursor) query = query.gt('id', cursor);
        const page = (await checked(query)) ?? [];
        sessions.push(...page);
        if (page.length < 500) break;
        cursor = page[page.length - 1].id;
      }
      const prefs = await checked(admin.from('email_preferences').select('tips,reminders,weekly_summary,timezone').eq('user_id', userId).maybeSingle());
      return json({ exportedAt: new Date().toISOString(), format: 'focus-advantage-account-export-v1',
        account: { id: userId, email }, profile, sessions, preferences: prefs ?? defaultPreferences(),
        scope: 'Profile, completed cloud sessions and email preferences. Payment records remain in the billing portal; unsynced device data is separate.' });
    }
    if (action !== 'billing_portal' && action !== 'checkout' && action !== 'delete') return json({ error: 'Unknown account action.' }, 400);
    const binding = await checked(admin.from('account_billing_links').select('stripe_customer_id').eq('user_id', userId).maybeSingle());
    let customerId = binding?.stripe_customer_id;
    if (action === 'checkout') {
      const status = admin.from('billing_statuses').select('premium_active');
      const scoped = customerId ? status.eq('stripe_customer_id', customerId) : status.eq('email', email);
      const current = await checked(scoped.order('updated_at', { ascending: false }).limit(1).maybeSingle());
      if (current?.premium_active || await hasApplePremium?.(admin, userId)) {
        return json({ alreadyActive: true });
      }
    }
    if (customerId) {
      const customer = await stripe(`customers/${encodeURIComponent(customerId)}`);
      if (customer.deleted) throw new Error('Billing account is no longer available.');
    } else {
      const legacy = await checked(admin.from('billing_statuses').select('stripe_customer_id').eq('email', email).maybeSingle());
      if (legacy?.stripe_customer_id) {
        verifyCustomerEmail(await stripe(`customers/${encodeURIComponent(legacy.stripe_customer_id)}`), email);
        customerId = legacy.stripe_customer_id;
      } else if (action === 'checkout') {
        const customer = await stripe('customers', 'POST', new URLSearchParams({ email, 'metadata[user_id]': userId }));
        customerId = customer.id;
      }
      if (customerId) await checked(admin.from('account_billing_links').insert({ user_id: userId, stripe_customer_id: customerId }));
    }
    if (action === 'checkout') {
      const app = new URL(env('APP_URL'));
      if (app.protocol !== 'https:') throw new Error('A secure app URL is required.');
      const fields = new URLSearchParams({ mode: 'subscription', 'line_items[0][price]': env('STRIPE_PREMIUM_PRICE_ID'),
        'line_items[0][quantity]': '1', client_reference_id: userId, 'subscription_data[metadata][user_id]': userId,
        success_url: new URL('/?billing=success', app).href, cancel_url: new URL('/?tab=account', app).href });
      if (customerId) fields.set('customer', customerId); else fields.set('customer_email', email);
      const session = await stripe('checkout/sessions', 'POST', fields);
      if (!session.url?.startsWith('https://checkout.stripe.com/')) throw new Error('Invalid checkout destination.');
      return json({ url: session.url });
    }
    if (action === 'billing_portal') {
      if (!customerId) return json({ error: 'No web billing account was found.' }, 404);
      const returnUrl = new URL('/?tab=account', env('APP_URL'));
      if (returnUrl.protocol !== 'https:') throw new Error('A secure app URL is required.');
      const session = await stripe('billing_portal/sessions', 'POST', new URLSearchParams({ customer: customerId, return_url: returnUrl.href }));
      if (!session.url?.startsWith('https://billing.stripe.com/')) throw new Error('Billing portal URL was invalid.');
      return json({ url: session.url });
    }
    if (confirmation !== 'DELETE') return json({ error: 'Type DELETE to confirm account deletion.' }, 400);
    const { data: verified, error: claimsError } = await admin.auth.getClaims(token);
    if (claimsError || !verified?.claims || !recentlyAuthenticated(verified.claims as Record<string, unknown>)) {
      return json({ error: 'Sign out and sign in again, then request deletion within 10 minutes.' }, 403);
    }
    if (customerId) {
      const subscriptions = await stripe(`subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=100`);
      if (subscriptions.has_more) throw new Error('Please contact support to review your subscriptions before deletion.');
      const active = subscriptions.data.filter((s: { status: string }) => isOngoingSubscription(s.status));
      if (active.length && cancelSubscription !== true) return json({ error: 'Confirm cancellation of active web subscriptions before deleting your account.' }, 409);
      for (const subscription of active) {
        if (subscription.customer !== customerId) throw new Error('Billing identity could not be verified.');
        await stripe(`subscriptions/${encodeURIComponent(subscription.id)}`, 'DELETE');
      }
    }
    const sequenceBinding = await checked(admin.from('systeme_contacts').select('contact_id').eq('user_id', userId).maybeSingle());
    if (sequenceBinding) {
      const contact = await systeme(`contacts/${sequenceBinding.contact_id}`, 'GET', undefined, true);
      if (contact && contact.email?.toLowerCase() !== email) throw new Error('Sequence identity could not be verified.');
      await systeme(`contacts/${sequenceBinding.contact_id}`, 'DELETE', undefined, true);
    }
    // Remove the rows keyed by email (billing and legacy tables). If this fails the account stays, so the person can retry.
    const { error: purgeError } = await admin.rpc('purge_account_email_data', { p_email: email });
    if (purgeError) throw new Error('Could not remove billing and email records. Please try again.');
    // Stop refresh sessions before removing the user. Deletion cascades profile/session/preferences/queue rows.
    const { error: revokeError } = await admin.auth.admin.signOut(token, 'global');
    if (revokeError) throw new Error('Could not revoke account sessions. Please try again.');
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw new Error('Deletion did not finish. Sign in again and retry, or contact support.');
    return json({ deleted: true });
  } catch (error) {
    console.error('account-actions failed', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'The account action could not finish. No success has been confirmed. Please try again or contact support.' }, 503);
  }
};
}
