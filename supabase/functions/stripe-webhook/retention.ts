// Billing writes are not tied to whether an auth user exists. A Payment Link
// purchase can arrive before the person creates an account, and those events
// must still create rows.
//
// Writes are skipped only when the Stripe customer is marked
// fa_account_deleted=true. subscription.updated and subscription.deleted also
// never insert: if the row is already gone, they do not recreate it.

const UPDATE_ONLY = new Set(['customer.subscription.deleted', 'customer.subscription.updated']);

export const PAY_BEFORE_SIGNUP_EVENTS = [
  'checkout.session.completed',
  'invoice.paid',
  'customer.subscription.created',
] as const;

export const DELETED_CUSTOMER_EVENTS = [
  'checkout.session.completed',
  'invoice.paid',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
] as const;

export function isUpdateOnlySubscriptionEvent(type: string): boolean {
  return UPDATE_ONLY.has(type);
}

/** null means the event did not include customer metadata, so the caller retrieves the customer. */
export function expandedAccountDeleted(customer: unknown): boolean | null {
  if (!customer || typeof customer !== 'object') {
    return null;
  }
  const metadata = (customer as { metadata?: unknown }).metadata;
  if (!metadata || typeof metadata !== 'object') {
    return null;
  }
  return isAccountDeletedCustomer(customer);
}

export function isAccountDeletedCustomer(customer: unknown): boolean {
  if (!customer || typeof customer !== 'object') {
    return false;
  }
  const metadata = (customer as { metadata?: unknown }).metadata;
  if (!metadata || typeof metadata !== 'object') {
    return false;
  }
  const flag = (metadata as { fa_account_deleted?: unknown }).fa_account_deleted;
  return flag === true || flag === 'true';
}

/**
 * A customer id with no expanded object has to be retrieved.
 * getFailed is true only when that GET itself errors. The write then proceeds
 * (fail open) so a Stripe lookup outage cannot drop a real purchase.
 * A successful GET is trusted: fa_account_deleted=true skips the write.
 */
export function accountDeletedAfterGet(getFailed: boolean, retrieved: unknown): boolean {
  if (getFailed) {
    return false;
  }
  return isAccountDeletedCustomer(retrieved);
}

export function billingWritePlan(
  type: string,
  accountDeleted: boolean,
  hasExistingRow: boolean,
): 'upsert' | 'update' | 'skip' {
  if (accountDeleted) {
    return 'skip';
  }
  if (isUpdateOnlySubscriptionEvent(type)) {
    return hasExistingRow ? 'update' : 'skip';
  }
  return 'upsert';
}
