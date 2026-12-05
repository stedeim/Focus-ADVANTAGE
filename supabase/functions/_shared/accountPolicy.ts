export type EmailPreferences = { tips: boolean; reminders: boolean; weekly_summary: boolean; timezone: string };
export const defaultPreferences = (): EmailPreferences => ({ tips: false, reminders: false, weekly_summary: false, timezone: 'UTC' });
export function validatePreferences(value: unknown): EmailPreferences {
  if (!value || typeof value !== 'object') throw new Error('Invalid email preferences.');
  const p = value as Record<string, unknown>;
  if (['tips', 'reminders', 'weekly_summary'].some((key) => typeof p[key] !== 'boolean') || typeof p.timezone !== 'string') {
    throw new Error('Invalid email preferences.');
  }
  try { new Intl.DateTimeFormat('en', { timeZone: p.timezone }); } catch { throw new Error('Choose a valid timezone.'); }
  return { tips: p.tips as boolean, reminders: p.reminders as boolean, weekly_summary: p.weekly_summary as boolean, timezone: p.timezone };
}
export function recentlyAuthenticated(claims: Record<string, unknown>, now = Date.now()): boolean {
  // Refresh-token issuance does not count as a fresh authentication ceremony.
  if (!Array.isArray(claims.amr)) return false;
  return claims.amr.some((entry) => entry && typeof entry.timestamp === 'number' &&
    ['otp', 'password', 'oauth', 'totp', 'webauthn'].includes(entry.method) &&
    now / 1000 - entry.timestamp >= -30 && now / 1000 - entry.timestamp <= 600);
}
export const isOngoingSubscription = (status: string) => !['canceled', 'incomplete_expired'].includes(status);
export function verifyCustomerEmail(customer: { email?: string; deleted?: boolean }, email: string) {
  if (customer.deleted || customer.email?.trim().toLowerCase() !== email.trim().toLowerCase()) {
    throw new Error('Billing identity could not be verified. Contact support.');
  }
}
