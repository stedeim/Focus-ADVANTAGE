import { isNativeApp } from './nativeShell';

/** Stable OS notification id for the active focus block. Not a feature flag. */
export const TIMER_END_NOTIFICATION_ID = 41001;

/** Placeholder copy. Final wording still needs the store/copy gates. */
export const TIMER_END_NOTIFICATION_TITLE = 'Focus Advantage';
export const TIMER_END_NOTIFICATION_BODY = 'Your 25-minute focus block has ended.';

export type TimerNotificationPlan =
  | { action: 'cancel' }
  | { action: 'schedule'; at: Date };

/** Pure planner: schedule only when a future deadline exists. */
export function planTimerEndNotification(
  session: { endsAt: number | null } | null | undefined,
  now = Date.now(),
): TimerNotificationPlan {
  if (!session?.endsAt || session.endsAt <= now + 500) return { action: 'cancel' };
  return { action: 'schedule', at: new Date(session.endsAt) };
}

/**
 * Keep the OS local notification in sync with the durable timer deadline.
 * No-ops on web. Failures never throw into the timer hook.
 * Permission uses the system dialog only; a custom pre-prompt would need the Impeccable design skill.
 */
export async function syncTimerEndNotification(
  session: { endsAt: number | null } | null | undefined,
  now = Date.now(),
): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const plan = planTimerEndNotification(session, now);
    if (plan.action === 'cancel') {
      await LocalNotifications.cancel({ notifications: [{ id: TIMER_END_NOTIFICATION_ID }] });
      return;
    }
    const current = await LocalNotifications.checkPermissions();
    let display = current.display;
    if (display !== 'granted') {
      display = (await LocalNotifications.requestPermissions()).display;
    }
    if (display !== 'granted') return;
    await LocalNotifications.schedule({
      notifications: [{
        id: TIMER_END_NOTIFICATION_ID,
        title: TIMER_END_NOTIFICATION_TITLE,
        body: TIMER_END_NOTIFICATION_BODY,
        schedule: { at: plan.at, allowWhileIdle: true },
        extra: { source: 'focus-timer-end' },
      }],
    });
  } catch {
    // Missing plugin, denied permission, or OS rejection must not stop the timer.
  }
}
