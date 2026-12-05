// customer.subscription.deleted and customer.subscription.updated must not recreate
// billing rows after an account purge. Inserts stay allowed for other events
// (checkout, invoice). Those two events only update a row that already exists
// for an email that still has an auth user.

const UPDATE_ONLY = new Set(['customer.subscription.deleted', 'customer.subscription.updated']);

export function isUpdateOnlySubscriptionEvent(type: string): boolean {
  return UPDATE_ONLY.has(type);
}

export function billingWritePlan(
  type: string,
  hasAuthUser: boolean,
  hasExistingRow: boolean,
): 'upsert' | 'update' | 'skip' {
  if (!isUpdateOnlySubscriptionEvent(type)) {
    return 'upsert';
  }
  if (hasAuthUser && hasExistingRow) {
    return 'update';
  }
  return 'skip';
}
