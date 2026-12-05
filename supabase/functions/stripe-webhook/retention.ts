// Payment Link purchases can arrive before an account exists, so a missing auth
// user does not block a billing write.
//
// fa_account_deleted blocks events that belong to the deleted account.
// checkout.session.completed and customer.subscription.created that were created
// after fa_account_deleted_at are a new purchase: write them and clear the marker.
// invoice.paid, subscription.updated and subscription.deleted are skipped only
// when the subscription's created time is at or before fa_account_deleted_at.
//
// A customer GET that fails is not a decision. The webhook returns 500 and
// writes nothing so Stripe retries the event.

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
  deletedAt: string | null;
  createdUnix: number | null;
  getFailed: boolean;
}): TombstoneAction {
  if (input.getFailed) {
    return 'retry';
  }
  if (!input.deletedAt) {
    return 'write';
  }
  const deletedMs = Date.parse(input.deletedAt);
  const createdMs = input.createdUnix == null ? null : input.createdUnix * 1000;
  const comparable = createdMs != null && Number.isFinite(deletedMs);
  const newer = comparable && createdMs > deletedMs;
  const olderOrEqual = comparable && createdMs <= deletedMs;

  if (REOPEN.has(input.type)) {
    return newer ? 'write_and_clear' : 'skip';
  }
  if (SUBSCRIPTION_SCOPED.has(input.type)) {
    return olderOrEqual ? 'skip' : 'write';
  }
  return olderOrEqual ? 'skip' : 'write';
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
