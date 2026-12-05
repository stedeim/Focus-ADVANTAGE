// Payment Link purchases can arrive before an account exists, so a missing auth
// user does not block a billing write.
//
// fa_account_deleted blocks events that belong to the deleted account.
// checkout.session.completed and customer.subscription.created are a new purchase
// when their created time, in whole seconds, is >= floor(fa_account_deleted_at).
// The same second counts as a new purchase because Stripe's `created` is unix
// seconds and the deletion timestamp has milliseconds. Those events write and
// clear the marker.
// invoice.paid, subscription.updated and subscription.deleted skip when the
// subscription's created second is <= floor(fa_account_deleted_at).
//
// A missing or unparseable fa_account_deleted_at still skips. If the customer
// is tagged and `created` cannot be resolved, the caller returns 500 and writes
// nothing so Stripe retries, unless the subscription is a genuine 404.
// invoice.paid and invoice.payment_failed with no subscription id at all
// (neither object.subscription nor parent.subscription_details.subscription)
// skip with 200. A 500 is only for a real customer or subscription lookup failure.

const UPDATE_ONLY = new Set(['customer.subscription.deleted', 'customer.subscription.updated']);
const REOPEN = new Set(['checkout.session.completed', 'customer.subscription.created']);
const SUBSCRIPTION_SCOPED = new Set([
  'invoice.paid',
  'customer.subscription.updated',
  'customer.subscription.deleted',
]);

export type TombstoneAction = 'write' | 'skip' | 'write_and_clear' | 'retry';

export function isUpdateOnlySubscriptionEvent(type: string): boolean {
  return UPDATE_ONLY.has(type);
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

export function deletedAtFromCustomer(customer: unknown): string | null {
  if (!isAccountDeletedCustomer(customer)) {
    return null;
  }
  const metadata = (customer as { metadata?: { fa_account_deleted_at?: unknown } }).metadata;
  const at = metadata?.fa_account_deleted_at;
  return typeof at === 'string' && at.trim() ? at.trim() : null;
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

export function tombstoneAction(input: {
  type: string;
  tagged: boolean;
  deletedAt: string | null;
  createdUnix: number | null;
  getFailed: boolean;
  /** True only for a subscription GET that returned 404. */
  subscriptionMissing: boolean;
}): TombstoneAction {
  if (input.getFailed) {
    return 'retry';
  }
  if (!input.tagged) {
    return 'write';
  }
  const deletedMs = input.deletedAt ? Date.parse(input.deletedAt) : Number.NaN;
  if (!Number.isFinite(deletedMs)) {
    return 'skip';
  }
  if (input.createdUnix == null) {
    return input.subscriptionMissing ? 'skip' : 'retry';
  }
  const deletedSeconds = Math.floor(deletedMs / 1000);
  const createdSeconds = input.createdUnix;
  if (REOPEN.has(input.type)) {
    return createdSeconds >= deletedSeconds ? 'write_and_clear' : 'skip';
  }
  if (SUBSCRIPTION_SCOPED.has(input.type) && createdSeconds <= deletedSeconds) {
    return 'skip';
  }
  if (createdSeconds <= deletedSeconds) {
    return 'skip';
  }
  return 'write';
}

export function billingWritePlan(
  type: string,
  hasExistingRow: boolean,
): 'upsert' | 'update' | 'skip' {
  if (isUpdateOnlySubscriptionEvent(type)) {
    return hasExistingRow ? 'update' : 'skip';
  }
  return 'upsert';
}
