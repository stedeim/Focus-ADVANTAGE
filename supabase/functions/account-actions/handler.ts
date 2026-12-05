// Adapted from account-actions at 05549d1a9eefbda6254aea006efcd9825577e040
// (mobile/v1-combined-20261128 and prep/inapp-legal-align-20261205).
//
// Kept from that handler: bearer auth.getUser, the email_preferences
// read/save_preferences flow, and delete that refuses to continue until
// subscription cancellation is confirmed, then cancels, then deletes the user.
// Checkout, the billing portal, export, Systeme, and Apple IAP are not part of
// this function. Identity is only the verified bearer user.

import {
  defaultPreferences,
  isOngoingSubscription,
  recentlyAuthenticated,
  validatePreferences,
  verifyCustomerEmail,
} from '../_shared/accountPolicy.ts';
import {
  bearerToken,
  CANCELLED_NOT_DELETED_CODE,
  CONTACT_SUPPORT_CODE,
  corsHeadersFor,
  FAILED_NO_CHANGE_CODE,
  GENERIC_ERROR,
  hasCallerIdentity,
  jsonResponse,
  normalizeEmail,
  NOT_CONFIGURED_CODE,
  REAUTH_REQUIRED_CODE,
  SUBSCRIPTION_CONFIRMATION_CODE,
} from './http.ts';

const MAX_BODY_CHARS = 16_384;
const MAX_STRIPE_PAGES = 10;
const CUSTOMER_ID = /^cus_[A-Za-z0-9]+$/;
const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9]+$/;

export class StripeCallError extends Error {
  readonly status: number;
  constructor(status: number) {
    super('stripe_call_failed');
    this.name = 'StripeCallError';
    this.status = status;
  }
}

export class BillingIdentityError extends Error {
  constructor() {
    super('billing_identity');
    this.name = 'BillingIdentityError';
  }
}

export type VerifiedUser = {
  id: string;
  email: string;
  emailConfirmed: boolean;
  claims: Record<string, unknown>;
};

export type ProductAllowlist = {
  prices: ReadonlySet<string>;
  products: ReadonlySet<string>;
};

export type SubscriptionItem = {
  priceId: string | null;
  productId: string | null;
};

export type BillingHints = {
  customerIds: string[];
  subscriptionIds: string[];
};

export type StripeCall = {
  method?: string;
  body?: URLSearchParams;
};

export type PurgeRequest = {
  userId: string;
  email: string;
  stripeCustomerIds: string[];
  stripeSubscriptionIds: string[];
};

export type AccountDeps = {
  /** Server kill switch. Must be exactly enabled for any auth or Stripe work. */
  enabled: () => boolean;
  /** Focus Advantage price and product ids. Both empty fails closed. */
  allowlist: () => ProductAllowlist;
  verifyUser: (token: string) => Promise<VerifiedUser | null>;
  lookupBilling: (email: string, userId: string) => Promise<BillingHints>;
  stripe: (path: string, call?: StripeCall) => Promise<unknown>;
  purgeAccount: (request: PurgeRequest) => Promise<void>;
  deleteAuthUser: (userId: string) => Promise<void>;
  readPreferences: (userId: string) => Promise<unknown>;
  savePreferences: (userId: string, preferences: ReturnType<typeof validatePreferences>) => Promise<void>;
};

type StripeCustomer = { id: string; email?: string; deleted?: boolean };
type StripeSubscription = { id: string; status: string; customer: string; items: SubscriptionItem[] };

function allowlistConfigured(allowlist: ProductAllowlist): boolean {
  return allowlist.prices.size > 0 || allowlist.products.size > 0;
}

export function isFocusAdvantageItem(item: SubscriptionItem, allowlist: ProductAllowlist): boolean {
  if (item.priceId && allowlist.prices.has(item.priceId)) {
    return true;
  }
  return Boolean(item.productId && allowlist.products.has(item.productId));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function customerIdOf(value: unknown): string | null {
  if (typeof value === 'string' && CUSTOMER_ID.test(value)) {
    return value;
  }
  const record = asRecord(value);
  const id = record?.id;
  return typeof id === 'string' && CUSTOMER_ID.test(id) ? id : null;
}

function assertCustomerOwnsEmail(customer: StripeCustomer, email: string) {
  try {
    verifyCustomerEmail(customer, email);
  } catch {
    throw new BillingIdentityError();
  }
}

async function readStripe(
  stripe: AccountDeps['stripe'],
  path: string,
  call?: StripeCall,
): Promise<{ missing: true } | { missing: false; body: Record<string, unknown> }> {
  try {
    const body = asRecord(await stripe(path, call));
    if (!body) {
      throw new StripeCallError(502);
    }
    return { missing: false, body };
  } catch (error) {
    if (error instanceof StripeCallError && error.status === 404) {
      return { missing: true };
    }
    if (error instanceof StripeCallError || error instanceof BillingIdentityError) {
      throw error;
    }
    throw new StripeCallError(502);
  }
}

async function searchCustomers(email: string, stripe: AccountDeps['stripe']): Promise<Map<string, StripeCustomer>> {
  const found = new Map<string, StripeCustomer>();
  let page: string | undefined;
  for (let i = 0; i < MAX_STRIPE_PAGES; i += 1) {
    const params = new URLSearchParams({
      query: `email:'${email.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`,
      limit: '100',
    });
    if (page) {
      params.set('page', page);
    }
    const result = await readStripe(stripe, `customers/search?${params}`);
    if (result.missing) {
      throw new StripeCallError(502);
    }
    const rows = Array.isArray(result.body.data) ? result.body.data : null;
    if (!rows) {
      throw new StripeCallError(502);
    }
    for (const row of rows) {
      const record = asRecord(row);
      const id = customerIdOf(record?.id);
      if (!record || !id) {
        throw new StripeCallError(502);
      }
      if (record.deleted === true) {
        continue;
      }
      const customer: StripeCustomer = {
        id,
        email: typeof record.email === 'string' ? record.email : undefined,
      };
      assertCustomerOwnsEmail(customer, email);
      found.set(id, customer);
    }
    if (result.body.has_more !== true) {
      return found;
    }
    if (typeof result.body.next_page !== 'string' || !result.body.next_page || i === MAX_STRIPE_PAGES - 1) {
      throw new StripeCallError(502);
    }
    page = result.body.next_page;
  }
  throw new StripeCallError(502);
}

async function customerFromHint(
  id: string,
  email: string,
  stripe: AccountDeps['stripe'],
  found: Map<string, StripeCustomer>,
) {
  if (found.has(id)) {
    return;
  }
  if (!CUSTOMER_ID.test(id)) {
    throw new StripeCallError(502);
  }
  const result = await readStripe(stripe, `customers/${encodeURIComponent(id)}`);
  if (result.missing || result.body.deleted === true) {
    return;
  }
  const customerId = customerIdOf(result.body.id) ?? id;
  const customer: StripeCustomer = {
    id: customerId,
    email: typeof result.body.email === 'string' ? result.body.email : undefined,
  };
  assertCustomerOwnsEmail(customer, email);
  found.set(customer.id, customer);
}

function subscriptionItem(row: unknown): SubscriptionItem {
  const record = asRecord(row);
  const price = record?.price;
  if (typeof price === 'string') {
    return { priceId: price, productId: null };
  }
  const priceRecord = asRecord(price);
  const product = priceRecord?.product ?? record?.product;
  const productRecord = asRecord(product);
  return {
    priceId: typeof priceRecord?.id === 'string' ? priceRecord.id : null,
    productId: typeof product === 'string' ? product : typeof productRecord?.id === 'string' ? productRecord.id : null,
  };
}

function subscriptionItems(record: Record<string, unknown> | null): SubscriptionItem[] {
  const items = asRecord(record?.items);
  const data = Array.isArray(items?.data) ? items.data : [];
  return data.map(subscriptionItem);
}

function subscriptionFrom(row: unknown): StripeSubscription {
  const record = asRecord(row);
  const id = typeof record?.id === 'string' ? record.id : '';
  const customer = customerIdOf(record?.customer);
  const status = record?.status;
  if (!SUBSCRIPTION_ID.test(id) || !customer || typeof status !== 'string') {
    throw new StripeCallError(502);
  }
  return { id, status, customer, items: subscriptionItems(record) };
}

async function listSubscriptions(customerId: string, stripe: AccountDeps['stripe']): Promise<StripeSubscription[]> {
  const subscriptions: StripeSubscription[] = [];
  let startingAfter: string | undefined;
  for (let i = 0; i < MAX_STRIPE_PAGES; i += 1) {
    const params = new URLSearchParams({
      customer: customerId,
      status: 'all',
      limit: '100',
    });
    if (startingAfter) {
      params.set('starting_after', startingAfter);
    }
    const result = await readStripe(stripe, `subscriptions?${params}`);
    if (result.missing) {
      throw new StripeCallError(502);
    }
    const rows = Array.isArray(result.body.data) ? result.body.data : null;
    if (!rows) {
      throw new StripeCallError(502);
    }
    for (const row of rows) {
      const subscription = subscriptionFrom(row);
      if (subscription.customer !== customerId) {
        throw new BillingIdentityError();
      }
      subscriptions.push(subscription);
    }
    if (result.body.has_more !== true) {
      return subscriptions;
    }
    const last = subscriptions[subscriptions.length - 1];
    if (!last || i === MAX_STRIPE_PAGES - 1) {
      throw new StripeCallError(502);
    }
    startingAfter = last.id;
  }
  throw new StripeCallError(502);
}

async function blockingSubscriptions(
  email: string,
  hints: BillingHints,
  stripe: AccountDeps['stripe'],
  allowlist: ProductAllowlist,
): Promise<{
  blocking: StripeSubscription[];
  faCustomerIds: string[];
  customerIds: string[];
  subscriptionIds: string[];
}> {
  const customers = await searchCustomers(email, stripe);
  for (const id of hints.customerIds) {
    await customerFromHint(id, email, stripe, customers);
  }

  const seen = new Map<string, StripeSubscription>();
  for (const customerId of customers.keys()) {
    for (const subscription of await listSubscriptions(customerId, stripe)) {
      seen.set(subscription.id, subscription);
    }
  }

  for (const id of hints.subscriptionIds) {
    if (seen.has(id)) {
      continue;
    }
    if (!SUBSCRIPTION_ID.test(id)) {
      throw new StripeCallError(502);
    }
    const result = await readStripe(stripe, `subscriptions/${encodeURIComponent(id)}`);
    if (result.missing) {
      continue;
    }
    const subscription = subscriptionFrom(result.body);
    if (!customers.has(subscription.customer)) {
      await customerFromHint(subscription.customer, email, stripe, customers);
    }
    if (!customers.has(subscription.customer)) {
      throw new BillingIdentityError();
    }
    seen.set(subscription.id, subscription);
  }

  const blocking = [...seen.values()].filter((subscription) =>
    isOngoingSubscription(subscription.status) &&
    subscription.items.some((item) => isFocusAdvantageItem(item, allowlist))
  );
  const faCustomerIds = [...new Set(
    [...seen.values()]
      .filter((subscription) => subscription.items.some((item) => isFocusAdvantageItem(item, allowlist)))
      .map((subscription) => subscription.customer),
  )];
  return {
    blocking,
    faCustomerIds,
    customerIds: [...customers.keys()],
    subscriptionIds: [...seen.keys()],
  };
}

async function markAccountDeleted(customerId: string, deletedAt: string, stripe: AccountDeps['stripe']) {
  const body = new URLSearchParams({
    'metadata[fa_account_deleted]': 'true',
    'metadata[fa_account_deleted_at]': deletedAt,
  });
  const result = await readStripe(stripe, `customers/${encodeURIComponent(customerId)}`, { method: 'POST', body });
  if (result.missing) {
    throw new StripeCallError(502);
  }
  const metadata = asRecord(result.body.metadata);
  if (metadata?.fa_account_deleted !== 'true') {
    throw new StripeCallError(502);
  }
}

async function cancelSubscription(id: string, stripe: AccountDeps['stripe']) {
  const result = await readStripe(stripe, `subscriptions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: new URLSearchParams({ prorate: 'false', invoice_now: 'false' }),
  });
  if (result.missing) {
    return;
  }
  if (result.body.status !== 'canceled') {
    throw new StripeCallError(502);
  }
}

async function readJsonBody(request: Request): Promise<{ ok: true; body: unknown } | { ok: false }> {
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) {
    return { ok: false };
  }
  if (!raw.trim()) {
    return { ok: true, body: null };
  }
  try {
    return { ok: true, body: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

function preferenceError(error: unknown): string | null {
  const message = error instanceof Error ? error.message : '';
  if (message === 'Invalid email preferences.' || message === 'Choose a valid timezone.') {
    return message;
  }
  return null;
}

function cancelledNotDeleted(origin: string | null): Response {
  return jsonResponse(
    origin,
    {
      error: 'Your billing was changed, but the account was not deleted.',
      code: CANCELLED_NOT_DELETED_CODE,
    },
    500,
  );
}

function failedNoChange(origin: string | null, error: unknown): Response {
  return jsonResponse(
    origin,
    { error: 'Nothing was removed.', code: FAILED_NO_CHANGE_CODE },
    error instanceof StripeCallError ? 502 : 500,
  );
}

function contactSupport(origin: string | null): Response {
  return jsonResponse(
    origin,
    {
      error: 'Billing identity could not be verified.',
      code: CONTACT_SUPPORT_CODE,
    },
    403,
  );
}

export function createAccountHandler(deps: AccountDeps) {
  return async function handleAccountRequest(request: Request): Promise<Response> {
    const origin = request.headers.get('Origin');

    if (!deps.enabled()) {
      return jsonResponse(origin, { error: 'Not found' }, 404);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeadersFor(origin) });
    }

    if (request.method !== 'POST') {
      return jsonResponse(origin, { error: 'Method not allowed' }, 405);
    }

    const token = bearerToken(request.headers.get('Authorization'));
    if (!token) {
      return jsonResponse(origin, { error: 'Unauthorized' }, 401);
    }

    let verified: VerifiedUser | null = null;
    try {
      verified = await deps.verifyUser(token);
    } catch (error) {
      console.error('account-actions failed', error instanceof Error ? error.name : 'unknown');
      return jsonResponse(origin, { error: GENERIC_ERROR }, 500);
    }

    const email = normalizeEmail(verified?.email);
    if (!verified?.id || !verified.emailConfirmed || !email) {
      return jsonResponse(origin, { error: 'Unauthorized' }, 401);
    }
    const userId = verified.id;

    const parsed = await readJsonBody(request);
    if (!parsed.ok || hasCallerIdentity(new URL(request.url), parsed.body)) {
      return jsonResponse(origin, { error: 'Bad request' }, 400);
    }
    const body = asRecord(parsed.body);
    const action = body?.action;

    try {
      if (action === 'preferences') {
        const stored = await deps.readPreferences(userId);
        return jsonResponse(origin, { preferences: stored ?? defaultPreferences() }, 200);
      }

      if (action === 'save_preferences') {
        let preferences;
        try {
          preferences = validatePreferences(body?.preferences);
        } catch (error) {
          return jsonResponse(origin, { error: preferenceError(error) ?? 'Bad request' }, 400);
        }
        await deps.savePreferences(userId, preferences);
        return jsonResponse(origin, { preferences }, 200);
      }
    } catch (error) {
      console.error('account-actions failed', error instanceof Error ? error.name : 'unknown');
      return jsonResponse(origin, { error: GENERIC_ERROR }, 500);
    }

    if (action !== 'delete') {
      return jsonResponse(origin, { error: 'Bad request' }, 400);
    }

    if (!recentlyAuthenticated(verified.claims ?? {})) {
      return jsonResponse(
        origin,
        { error: 'Sign in again to delete your account.', code: REAUTH_REQUIRED_CODE },
        401,
      );
    }

    const allowlist = deps.allowlist();
    if (!allowlistConfigured(allowlist)) {
      return jsonResponse(origin, { error: GENERIC_ERROR, code: NOT_CONFIGURED_CODE }, 503);
    }

    const confirmCancel = body?.confirm_cancel_subscription === true;
    let found: Awaited<ReturnType<typeof blockingSubscriptions>>;
    try {
      const hints = await deps.lookupBilling(email, userId);
      found = await blockingSubscriptions(email, hints, deps.stripe, allowlist);
    } catch (error) {
      console.error('account-actions failed', error instanceof Error ? error.name : 'unknown');
      if (error instanceof BillingIdentityError) {
        return contactSupport(origin);
      }
      return failedNoChange(origin, error);
    }

    if (found.blocking.length > 0 && !confirmCancel) {
      return jsonResponse(
        origin,
        {
          error: 'Confirm cancellation of the active subscription before the account can be deleted.',
          code: SUBSCRIPTION_CONFIRMATION_CODE,
        },
        409,
      );
    }

    // A written fa_account_deleted tag counts as a change. If a later cancel,
    // purge, or deleteUser fails, the code is cancelled_not_deleted rather than
    // failed_no_change, even when no subscription cancel has succeeded yet.
    let changed = false;
    try {
      const deletedAt = new Date().toISOString();
      for (const customerId of found.faCustomerIds) {
        await markAccountDeleted(customerId, deletedAt, deps.stripe);
        changed = true;
      }
      for (const subscription of found.blocking) {
        await cancelSubscription(subscription.id, deps.stripe);
        changed = true;
      }
    } catch (error) {
      console.error('account-actions failed', error instanceof Error ? error.name : 'unknown');
      if (changed) {
        return cancelledNotDeleted(origin);
      }
      if (error instanceof BillingIdentityError) {
        return contactSupport(origin);
      }
      return failedNoChange(origin, error);
    }

    const purgeRequest = {
      userId,
      email,
      stripeCustomerIds: found.customerIds,
      stripeSubscriptionIds: found.subscriptionIds,
    };
    try {
      await deps.purgeAccount(purgeRequest);
      changed = true;
      // A subscription.deleted webhook can insert billing rows after the first purge.
      // Purge again immediately before deleteUser. The webhook also refuses those inserts.
      await deps.purgeAccount(purgeRequest);
      await deps.deleteAuthUser(userId);
      return jsonResponse(origin, { deleted: true }, 200);
    } catch (error) {
      console.error('account-actions failed', error instanceof Error ? error.name : 'unknown');
      if (changed) {
        return cancelledNotDeleted(origin);
      }
      return failedNoChange(origin, error);
    }
  };
}
