import {
  DELETED_CUSTOMER_EVENTS,
  PAY_BEFORE_SIGNUP_EVENTS,
  accountDeletedAfterGet,
  billingWritePlan,
  expandedAccountDeleted,
  isAccountDeletedCustomer,
} from './retention.ts';

function assertEquals(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: ${String(actual)} !== ${String(expected)}`);
  }
}

const marked = { id: 'cus_1', metadata: { fa_account_deleted: 'true' } };
const open = { id: 'cus_1', metadata: { fa_account_deleted: 'false' } };

Deno.test('pay-before-signup events create rows when the customer is not marked deleted', () => {
  for (const type of PAY_BEFORE_SIGNUP_EVENTS) {
    assertEquals(billingWritePlan(type, false, false), 'upsert', `${type} creates`);
    assertEquals(billingWritePlan(type, false, true), 'upsert', `${type} existing`);
  }
  assertEquals(isAccountDeletedCustomer({ id: 'cus_1', metadata: {} }), false, 'no marker');
  assertEquals(isAccountDeletedCustomer('cus_1'), false, 'id only is not expanded');
});

Deno.test('a deleted-marked customer writes nothing for checkout, invoice, created, updated, or deleted', () => {
  for (const type of DELETED_CUSTOMER_EVENTS) {
    assertEquals(billingWritePlan(type, true, false), 'skip', `${type} no row`);
    assertEquals(billingWritePlan(type, true, true), 'skip', `${type} existing row`);
  }
  assertEquals(DELETED_CUSTOMER_EVENTS.length, 5, 'five events');
  assertEquals(isAccountDeletedCustomer(marked), true, 'string flag');
  assertEquals(isAccountDeletedCustomer({ id: 'cus_1', metadata: { fa_account_deleted: true } }), true, 'boolean flag');
  assertEquals(expandedAccountDeleted(marked), true, 'expanded marker');
  assertEquals(expandedAccountDeleted({ id: 'cus_1', metadata: {} }), false, 'expanded and open');
  assertEquals(expandedAccountDeleted('cus_1'), null, 'id only needs a GET');
  assertEquals(expandedAccountDeleted({ id: 'cus_1' }), null, 'object without metadata needs a GET');
});

Deno.test('subscription updated and deleted never insert when the customer is still open', () => {
  for (const type of ['customer.subscription.updated', 'customer.subscription.deleted']) {
    assertEquals(billingWritePlan(type, false, false), 'skip', `${type} no row`);
    assertEquals(billingWritePlan(type, false, true), 'update', `${type} existing row`);
  }
});

Deno.test('a failed customer GET fails open and a successful GET is trusted', () => {
  assertEquals(accountDeletedAfterGet(true, marked), false, 'GET error still writes');
  assertEquals(accountDeletedAfterGet(false, marked), true, 'GET sees the marker');
  assertEquals(accountDeletedAfterGet(false, open), false, 'GET sees an open customer');
  assertEquals(accountDeletedAfterGet(false, null), false, 'GET body without the marker writes');
});
