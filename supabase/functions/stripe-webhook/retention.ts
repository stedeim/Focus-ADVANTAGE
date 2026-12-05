// Every billing write requires an auth.users row for the email. Without one,
// the event is acknowledged and nothing is inserted or updated.
// subscription.updated and subscription.deleted also refuse to insert a new row
// when the auth user still exists but the billing row was already purged.

const UPDATE_ONLY = new Set(['customer.subscription.deleted', 'customer.subscription.updated']);

export const GATED_BILLING_EVENTS = [
  'checkout.session.completed',
  'invoice.paid',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
] as const;

export function isUpdateOnlySubscriptionEvent(type: string): boolean {
  return UPDATE_ONLY.has(type);
}

export function billingWritePlan(
  type: string,
  hasAuthUser: boolean,
  hasExistingRow: boolean,
): 'upsert' | 'update' | 'skip' {
  if (!hasAuthUser) {
    return 'skip';
  }
  if (isUpdateOnlySubscriptionEvent(type)) {
    return hasExistingRow ? 'update' : 'skip';
  }
  return 'upsert';
}
