import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.115.0';
import type { EmailPreferences } from '../_shared/accountPolicy.ts';
import { AuthFailure, classifyGetUserError, createAccountHandler, StripeCallError, type StripeCall, type VerifiedUser } from './handler.ts';
import { FAILED_NO_CHANGE_CODE, jsonResponse, normalizeEmail } from './http.ts';
import { purgeUserData, schemaGap, type Db, type DbError } from './purge.ts';

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    const error = new Error('missing_env');
    error.name = 'MissingEnv';
    throw error;
  }
  return value;
}

function serviceClient(): SupabaseClient {
  return createClient(requiredEnv('SUPABASE_URL').replace(/\/$/, ''), requiredEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function stripe(path: string, call?: StripeCall): Promise<unknown> {
  if (path.includes('://') || path.startsWith('//') || path.startsWith('/')) {
    throw new StripeCallError(502);
  }
  const secret = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
  if (!secret) {
    throw new StripeCallError(502);
  }
  const method = call?.method ?? 'GET';
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
    headers: {
      Authorization: `Bearer ${secret}`,
      ...(call?.body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: call?.body,
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new StripeCallError(response.status);
  }
  try {
    return await response.json();
  } catch {
    throw new StripeCallError(502);
  }
}

function idList(name: string): Set<string> {
  return new Set(
    (Deno.env.get(name) ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0),
  );
}

async function verifyUser(admin: SupabaseClient, token: string): Promise<VerifiedUser | null> {
  const { data, error } = await admin.auth.getUser(token);
  const authError = classifyGetUserError(error);
  if (authError === 'not_found') {
    throw new AuthFailure('account_not_found');
  }
  if (authError === 'transient') {
    throw new AuthFailure('transient');
  }
  const user = data.user;
  if (authError === 'invalid' || !user?.id) {
    return null;
  }
  const email = normalizeEmail(user.email);
  if (!user.email_confirmed_at) {
    return { id: user.id, email: email ?? '', emailConfirmed: false, claims: {} };
  }
  if (!email) {
    return null;
  }
  let claims: Record<string, unknown> = {};
  try {
    const { data: claimData, error: claimError } = await admin.auth.getClaims(token);
    if (!claimError && claimData?.claims && typeof claimData.claims === 'object') {
      claims = claimData.claims as unknown as Record<string, unknown>;
    }
  } catch {
    claims = {};
  }
  return {
    id: user.id,
    email,
    emailConfirmed: Boolean(user.email_confirmed_at),
    claims,
  };
}

function asDbError(error: { code?: string; message?: string } | null): DbError | null {
  if (!error) {
    return null;
  }
  return { code: error.code, message: error.message };
}

function lookupFailure(error: { code?: string; message?: string } | null, allow: Array<'table' | 'column'>): boolean {
  const gap = schemaGap(asDbError(error));
  if (!error) {
    return false;
  }
  if (gap && allow.includes(gap)) {
    return true;
  }
  const failure = new Error('billing_lookup_failed');
  failure.name = 'BillingLookupError';
  throw failure;
}

function rememberStripeIds(rows: Record<string, unknown>[] | null, customerIds: Set<string>, subscriptionIds: Set<string>) {
  for (const row of rows ?? []) {
    if (typeof row.stripe_customer_id === 'string') {
      customerIds.add(row.stripe_customer_id);
    }
    if (typeof row.stripe_subscription_id === 'string') {
      subscriptionIds.add(row.stripe_subscription_id);
    }
  }
}

async function lookupBilling(admin: SupabaseClient, email: string, userId: string) {
  const customerIds = new Set<string>();
  const subscriptionIds = new Set<string>();

  const billing = await admin
    .from('billing_statuses')
    .select('stripe_customer_id, stripe_subscription_id')
    .eq('email', email);
  if (!lookupFailure(billing.error, ['table'])) {
    rememberStripeIds(billing.data as Record<string, unknown>[] | null, customerIds, subscriptionIds);
  }

  const links = await admin.from('account_billing_links').select('stripe_customer_id').eq('user_id', userId);
  if (!lookupFailure(links.error, ['table', 'column'])) {
    rememberStripeIds(links.data as Record<string, unknown>[] | null, customerIds, subscriptionIds);
  }

  const customers = await admin.from('customers').select('id').eq('email', email);
  const customerMissing = lookupFailure(customers.error, ['table', 'column']);
  const customerRowIds = customerMissing
    ? []
    : (customers.data ?? [])
        .map((row) => row.id)
        .filter((id): id is string => typeof id === 'string');
  if (customerRowIds.length > 0) {
    const byCustomer = await admin.from('subscriptions').select('*').in('customer_id', customerRowIds);
    if (!lookupFailure(byCustomer.error, ['table', 'column'])) {
      rememberStripeIds(byCustomer.data as Record<string, unknown>[] | null, customerIds, subscriptionIds);
    }
  }

  const byEmail = await admin.from('subscriptions').select('*').eq('email', email);
  if (!lookupFailure(byEmail.error, ['table', 'column'])) {
    rememberStripeIds(byEmail.data as Record<string, unknown>[] | null, customerIds, subscriptionIds);
  }

  return { customerIds: [...customerIds], subscriptionIds: [...subscriptionIds] };
}

function database(admin: SupabaseClient): Db {
  return {
    selectEq: async (table, columns, column, value) => {
      const { data, error } = await admin.from(table).select(columns).eq(column, value);
      return {
        rows: (data ?? []) as unknown as Record<string, unknown>[],
        error: asDbError(error),
      };
    },
    deleteEq: async (table, column, value) => {
      const { error } = await admin.from(table).delete().eq(column, value);
      return asDbError(error);
    },
    deleteIn: async (table, column, values) => {
      if (values.length === 0) {
        return null;
      }
      const { error } = await admin.from(table).delete().in(column, values);
      return asDbError(error);
    },
  };
}

async function readPreferences(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from('email_preferences')
    .select('tips, reminders, weekly_summary, timezone')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    if (schemaGap(error)) {
      return null;
    }
    throw new Error('preferences_failed');
  }
  return data;
}

async function savePreferences(admin: SupabaseClient, userId: string, preferences: EmailPreferences) {
  const { error } = await admin.from('email_preferences').upsert(
    {
      user_id: userId,
      tips: preferences.tips,
      reminders: preferences.reminders,
      weekly_summary: preferences.weekly_summary,
      timezone: preferences.timezone,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) {
    throw new Error('preferences_failed');
  }
}

const handler = createAccountHandler({
  enabled: () => Deno.env.get('ACCOUNT_ACTIONS_ENABLED') === 'true',
  allowlist: () => ({
    prices: idList('FA_STRIPE_PRICE_IDS'),
    products: idList('FA_STRIPE_PRODUCT_IDS'),
  }),
  verifyUser: async (token) => verifyUser(serviceClient(), token),
  lookupBilling: (email, userId) => lookupBilling(serviceClient(), email, userId),
  stripe,
  purgeAccount: (request) => purgeUserData(database(serviceClient()), request),
  deleteAuthUser: async (userId) => {
    const { error } = await serviceClient().auth.admin.deleteUser(userId);
    if (error) {
      throw new Error('delete_user_failed');
    }
  },
  readPreferences: (userId) => readPreferences(serviceClient(), userId),
  savePreferences: (userId, preferences) => savePreferences(serviceClient(), userId, preferences),
});

Deno.serve(async (request) => {
  try {
    return await handler(request);
  } catch (error) {
    console.error('account-actions failed', error instanceof Error ? error.name : 'unknown');
    return jsonResponse(request.headers.get('Origin'), { error: 'Nothing was removed.', code: FAILED_NO_CHANGE_CODE }, 500);
  }
});
