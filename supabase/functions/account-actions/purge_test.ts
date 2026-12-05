import { PurgeError, purgeUserData, schemaGap, type Db, type DbError, type PurgeInput } from './purge.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEquals(actual: unknown, expected: unknown, message: string) {
  const left = JSON.stringify(actual);
  const right = JSON.stringify(expected);
  if (left !== right) {
    throw new Error(`${message}: ${left} !== ${right}`);
  }
}

type Call = { op: string; table: string; column: string; value: string };

function fake(errors: Record<string, DbError | null> = {}): { db: Db; calls: Call[] } {
  const calls: Call[] = [];
  const key = (op: string, table: string, column: string) => `${op}:${table}.${column}`;
  const db: Db = {
    selectEq: (table, _columns, column, value) => {
      calls.push({ op: 'select', table, column, value });
      const error = errors[key('select', table, column)] ?? null;
      return Promise.resolve({
        rows: error ? [] : [{ id: 'cust-row-1' }],
        error,
      });
    },
    deleteEq: (table, column, value) => {
      calls.push({ op: 'delete', table, column, value });
      return Promise.resolve(errors[key('delete', table, column)] ?? null);
    },
    deleteIn: (table, column, values) => {
      calls.push({ op: 'delete-in', table, column, value: values.join(',') });
      return Promise.resolve(errors[key('delete-in', table, column)] ?? null);
    },
  };
  return { db, calls };
}

const input: PurgeInput = {
  userId: 'user-1',
  email: 'Person@Example.com',
  stripeCustomerIds: ['cus_1'],
  stripeSubscriptionIds: ['sub_1'],
};

Deno.test('schemaGap distinguishes a missing table from a missing column', () => {
  assertEquals(schemaGap(null), null, 'none');
  assertEquals(schemaGap({ code: 'PGRST205', message: "Could not find the table 'public.email_preferences'" }), 'table', 'pgrst table');
  assertEquals(schemaGap({ code: '42P01', message: 'relation "public.newsletter_signups" does not exist' }), 'table', 'pg table');
  assertEquals(schemaGap({ code: '42703', message: 'column "email" does not exist' }), 'column', 'pg column');
  assertEquals(schemaGap({ code: 'PGRST204', message: "Could not find the 'email' column of 'subscriptions'" }), 'column', 'pgrst column');
  assertEquals(schemaGap({ code: '23503', message: 'update or delete on table violates foreign key' }), null, 'fk is a real failure');
});

Deno.test('purge deletes billing and newsletter rows by the verified email', async () => {
  const { db, calls } = fake();
  await purgeUserData(db, input);
  const deletes = calls.filter((call) => call.op === 'delete').map((call) => `${call.table}.${call.column}=${call.value}`);
  assert(deletes.includes('subscriptions.email=person@example.com'), 'subscriptions by email');
  assert(deletes.includes('customers.email=person@example.com'), 'customers by email');
  assert(deletes.includes('billing_statuses.email=person@example.com'), 'billing by email');
  assert(deletes.includes('newsletter_signups.email=person@example.com'), 'newsletter by email');
  const subscriptionAt = calls.findIndex((call) => call.table === 'subscriptions' && call.op === 'delete');
  const customerAt = calls.findIndex((call) => call.table === 'customers' && call.op === 'delete');
  assert(subscriptionAt !== -1 && customerAt !== -1 && subscriptionAt < customerAt, 'subscriptions go before customers');
});

Deno.test('a missing optional table does not block billing purge', async () => {
  const missing = { code: 'PGRST205', message: "Could not find the table 'public.email_preferences' in the schema cache" };
  const { db, calls } = fake({
    'delete:email_preferences.user_id': missing,
    'delete:account_billing_links.user_id': missing,
    'delete:systeme_contacts.user_id': missing,
    'delete:apple_subscription_links.user_id': missing,
    'delete:newsletter_signups.email': { code: '42P01', message: 'relation "public.newsletter_signups" does not exist' },
  });
  await purgeUserData(db, input);
  assert(
    calls.some((call) => call.table === 'billing_statuses' && call.column === 'email'),
    'billing still purged',
  );
  assert(
    calls.some((call) => call.table === 'customers' && call.column === 'email'),
    'customers still purged',
  );
});

Deno.test('a billing delete failure aborts and is not treated as success', async () => {
  const { db, calls } = fake({
    'delete:billing_statuses.email': { code: '42501', message: 'permission denied for table billing_statuses' },
  });
  let threw = false;
  try {
    await purgeUserData(db, input);
  } catch (error) {
    threw = error instanceof Error && error.name === 'PurgeError';
  }
  assert(threw, 'purge throws');
  assertEquals((await (async () => {
    try {
      await purgeUserData(db, input);
      return false;
    } catch (error) {
      return error instanceof PurgeError && error.touched === true;
    }
  })()), true, 'an earlier successful delete counts as touched');
  assertEquals(
    calls.some((call) => call.table === 'newsletter_signups'),
    false,
    'later tables are not treated as a finished purge',
  );
});

Deno.test('email_queue, email_logs, and users are purged by email and skipped when the column is missing', async () => {
  const { db, calls } = fake({
    'delete:email_logs.email': { code: '42703', message: 'column "email" of relation "email_logs" does not exist' },
  });
  await purgeUserData(db, input);
  for (const table of ['email_queue', 'users']) {
    assert(
      calls.some((call) => call.op === 'delete' && call.table === table && call.column === 'email' && call.value === 'person@example.com'),
      table,
    );
  }
  const queueAt = calls.findIndex((call) => call.table === 'email_queue' && call.op === 'delete');
  const usersAt = calls.findIndex((call) => call.table === 'users' && call.op === 'delete');
  assert(queueAt !== -1 && usersAt !== -1 && queueAt < usersAt, 'queue before users');
  assert(calls.some((call) => call.table === 'billing_statuses' && call.op === 'delete'), 'billing still purged');
});

Deno.test('newsletter_signups without an email column is skipped', async () => {
  const { db, calls } = fake({
    'delete:newsletter_signups.email': { code: '42703', message: 'column "email" of relation "newsletter_signups" does not exist' },
  });
  await purgeUserData(db, input);
  assert(calls.some((call) => call.table === 'billing_statuses' && call.op === 'delete'), 'billing still purged');
  assert(calls.some((call) => call.table === 'customers' && call.op === 'delete'), 'customers still purged');
});

Deno.test('an exception after a successful delete stays touched', async () => {
  const base = fake();
  const db: Db = {
    ...base.db,
    selectEq: () => {
      throw new Error('db down');
    },
  };
  try {
    await purgeUserData(db, input);
    throw new Error('expected purge to throw');
  } catch (error) {
    assert(error instanceof PurgeError && error.touched === true, 'touched after the email delete');
  }
});

Deno.test('subscriptions without an email column still purge through the customer', async () => {
  const { db, calls } = fake({
    'delete:subscriptions.email': { code: '42703', message: 'column "email" of relation "subscriptions" does not exist' },
  });
  await purgeUserData(db, input);
  assert(
    calls.some((call) => call.op === 'delete-in' && call.table === 'subscriptions' && call.column === 'customer_id'),
    'customer_id delete',
  );
  assert(calls.some((call) => call.table === 'customers' && call.op === 'delete'), 'customers still deleted');
});
