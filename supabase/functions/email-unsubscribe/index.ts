import { adminClient, env } from '../_shared/server.ts';
import { systeme } from '../_shared/systeme.ts';
import { verifyUnsubscribe } from '../_shared/unsubscribe.ts';
const page = (contents: string, status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Focus Advantage email preferences</title><main style="max-width:36rem;margin:4rem auto;padding:1rem;font:18px system-ui;line-height:1.6"><h1>Focus Advantage</h1>${contents}</main></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" } });
Deno.serve(async (request) => {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user') || '';
  const token = url.searchParams.get('token') || '';
  if (!await verifyUnsubscribe(userId, token, env('UNSUBSCRIBE_SECRET'))) return page('<p>This preference link is invalid. You can change email preferences from your account.</p>', 400);
  if (request.method === 'GET') return page('<h2>Stop optional emails?</h2><p>Sign-in and essential account or billing emails are separate.</p><form method="POST"><button type="submit">Unsubscribe from optional emails</button></form>');
  if (request.method !== 'POST') return page('<p>Method not allowed.</p>', 405);
  try {
    const admin = adminClient();
    const { error } = await admin.from('email_preferences').upsert({ user_id: userId, tips: false, reminders: false, weekly_summary: false, updated_at: new Date().toISOString() });
    if (error) throw error;
    // Remove campaign tags immediately; do not wait for a scheduled worker to honor an opt-out.
    const { data: binding, error: bindingError } = await admin.from('systeme_contacts').select('*').eq('user_id', userId).maybeSingle();
    if (bindingError) throw bindingError;
    if (binding) {
      for (const tag of binding.synced_tags ?? []) await systeme(`contacts/${binding.contact_id}/tags/${tag}`, 'DELETE', undefined, true);
      const { error } = await admin.from('systeme_contacts').update({ synced_tags: [] }).eq('user_id', userId);
      if (error) throw error;
    }
    return page('<h2>You’re unsubscribed</h2><p>Optional Focus Advantage emails are turned off. You can change your choices in your account.</p>');
  } catch { return page('<p>Your request could not finish. Please try again. You can also turn off optional emails in your account.</p>', 503); }
});
