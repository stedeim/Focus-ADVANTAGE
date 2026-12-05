// Email-keyed deletes for account deletion. A missing optional table or a
// filter column the live schema does not have is skipped. Any other database
// error aborts the purge so the auth user is left in place.

export type DbError = { code?: string; message?: string };

export type Db = {
  selectEq: (
    table: string,
    columns: string,
    column: string,
    value: string,
  ) => Promise<{ rows: Record<string, unknown>[]; error: DbError | null }>;
  deleteEq: (table: string, column: string, value: string) => Promise<DbError | null>;
  deleteIn: (table: string, column: string, values: string[]) => Promise<DbError | null>;
};

export type PurgeInput = {
  userId: string;
  email: string;
  stripeCustomerIds: string[];
  stripeSubscriptionIds: string[];
};

export class PurgeError extends Error {
  constructor() {
    super('purge_failed');
    this.name = 'PurgeError';
  }
}

/** 'table' and 'column' are absent schema, not a failed delete. */
export function schemaGap(error: DbError | null | undefined): 'table' | 'column' | null {
  if (!error) {
    return null;
  }
  const code = (error.code ?? '').toUpperCase();
  const message = (error.message ?? '').toLowerCase();
  // Column errors mention the relation too ("column ... of relation ... does not exist").
  // Classify those as a missing column before the missing-table check.
  if (
    code === 'PGRST204' ||
    code === '42703' ||
    (message.includes('could not find') && message.includes('column')) ||
    (message.includes('column') && message.includes('does not exist'))
  ) {
    return 'column';
  }
  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    message.includes('could not find the table') ||
    (message.includes('relation') && message.includes('does not exist'))
  ) {
    return 'table';
  }
  return null;
}

async function requireDelete(
  error: DbError | null,
  allow: Array<'table' | 'column'>,
): Promise<'ok' | 'table' | 'column'> {
  const gap = schemaGap(error);
  if (!error) {
    return 'ok';
  }
  if (gap && allow.includes(gap)) {
    return gap;
  }
  throw new PurgeError();
}

const OPTIONAL_USER_TABLES = [
  'email_preferences',
  'account_billing_links',
  'systeme_contacts',
  'apple_subscription_links',
] as const;

export async function purgeUserData(db: Db, input: PurgeInput): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (!email.includes('@') || !input.userId) {
    throw new PurgeError();
  }

  const subscriptionsByEmail = await requireDelete(
    await db.deleteEq('subscriptions', 'email', email),
    ['table', 'column'],
  );
  if (subscriptionsByEmail !== 'table') {
    const customers = await db.selectEq('customers', 'id', 'email', email);
    const customerGap = schemaGap(customers.error);
    let customerRowIds: string[] = [];
    if (customers.error && customerGap !== 'table' && customerGap !== 'column') {
      throw new PurgeError();
    }
    if (!customers.error) {
      customerRowIds = customers.rows
        .map((row) => row.id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);
    }
    if (customerRowIds.length > 0) {
      await requireDelete(await db.deleteIn('subscriptions', 'customer_id', customerRowIds), ['table', 'column']);
    }
    const stripeSubscriptionIds = [...new Set(input.stripeSubscriptionIds.filter((id) => /^sub_[A-Za-z0-9]+$/.test(id)))];
    if (stripeSubscriptionIds.length > 0) {
      await requireDelete(
        await db.deleteIn('subscriptions', 'stripe_subscription_id', stripeSubscriptionIds),
        ['table', 'column'],
      );
    }
  }

  await requireDelete(await db.deleteEq('customers', 'email', email), ['table']);
  await requireDelete(await db.deleteEq('billing_statuses', 'email', email), ['table']);
  const stripeCustomerIds = [...new Set(input.stripeCustomerIds.filter((id) => /^cus_[A-Za-z0-9]+$/.test(id)))];
  if (stripeCustomerIds.length > 0) {
    await requireDelete(
      await db.deleteIn('billing_statuses', 'stripe_customer_id', stripeCustomerIds),
      ['table', 'column'],
    );
  }
  await requireDelete(await db.deleteEq('newsletter_signups', 'email', email), ['table', 'column']);

  // Legacy tables. Delete by email only when that column exists; a missing table or column is skipped.
  for (const table of ['email_queue', 'email_logs', 'users'] as const) {
    await requireDelete(await db.deleteEq(table, 'email', email), ['table', 'column']);
  }

  for (const table of OPTIONAL_USER_TABLES) {
    await requireDelete(await db.deleteEq(table, 'user_id', input.userId), ['table', 'column']);
  }
}
