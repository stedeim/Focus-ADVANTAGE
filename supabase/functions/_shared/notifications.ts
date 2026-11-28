export type NotificationTemplate = 'welcome' | 'premium_active' | 'payment_failed' | 'payment_recovered' | 'cancellation' | 'access_ended';
export function renderNotification(template: string, appUrl: string, supportEmail: string): { subject: string; text: string } {
  const url = new URL(appUrl);
  if (url.protocol !== 'https:' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) throw new Error('Verified app URL and support mailbox are required.');
  const copy: Record<NotificationTemplate, [string, string]> = {
    welcome: ['Welcome to Focus Advantage', 'Start with one thing you want to move forward today. Add it under Today’s Mission, start a focus block, and leave a quick review afterward.'],
    premium_active: ['Your Premium access is ready', 'Your payment is confirmed and Premium is active. Open Focus Advantage and sign in with the email you used at checkout. Your receipt is sent separately.'],
    payment_failed: ['Your payment needs attention', 'We couldn’t complete your latest Focus Advantage payment. Open your account on the website and use Manage subscription to review your payment details.'],
    payment_recovered: ['Your payment went through', 'Your previously outstanding payment has now gone through. Your account is up to date for that invoice. Your receipt is sent separately.'],
    cancellation: ['Your cancellation is confirmed', 'Your subscription cancellation is confirmed. Open your account on the website and use Manage subscription to review the end date and billing details.'],
    access_ended: ['Your Premium access has ended', 'Your Premium access has ended. You can still choose a mission, use the focus timer and leave a quick review on the Free plan.'],
  };
  const entry = copy[template as NotificationTemplate];
  if (!entry) throw new Error('Unknown notification template.');
  return { subject: entry[0], text: `${entry[1]}\n\nOpen Focus Advantage: ${url.href}\n\nQuestions? Contact ${supportEmail}\n\nThe Focus Advantage team\n\nThis is an account or billing notification.` };
}
export function desiredSequenceTags(preferences: { tips: boolean; reminders: boolean; weekly_summary: boolean }, completedAt: number | null, hasReview: boolean, now = Date.now()) {
  return { first_block: preferences.tips && completedAt === null,
    review: preferences.tips && completedAt !== null && !hasReview,
    return: preferences.reminders && completedAt !== null && now - completedAt >= 7 * 86400_000,
    weekly: preferences.weekly_summary };
}
