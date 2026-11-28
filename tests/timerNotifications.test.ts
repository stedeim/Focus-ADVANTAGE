import test from 'node:test';
import assert from 'node:assert/strict';
import { planTimerEndNotification } from '../src/lib/timerNotifications.ts';

const now = 1_000_000;

test('cancels when there is no session or no deadline', () => {
  assert.deepEqual(planTimerEndNotification(null, now), { action: 'cancel' });
  assert.deepEqual(planTimerEndNotification({ endsAt: null }, now), { action: 'cancel' });
});

test('cancels when the deadline has already passed or is imminent', () => {
  assert.deepEqual(planTimerEndNotification({ endsAt: now - 1 }, now), { action: 'cancel' });
  assert.deepEqual(planTimerEndNotification({ endsAt: now + 500 }, now), { action: 'cancel' });
});

test('schedules at the session deadline when it is still in the future', () => {
  const plan = planTimerEndNotification({ endsAt: now + 25 * 60 * 1000 }, now);
  assert.equal(plan.action, 'schedule');
  if (plan.action === 'schedule') assert.equal(plan.at.getTime(), now + 25 * 60 * 1000);
});
