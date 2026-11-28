import { Webhook } from 'https://esm.sh/svix@2.10.0';
import { adminClient, env, json } from '../_shared/server.ts';
Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  let event: { type: string; data: { email_id?: string } };
  try {
    const raw = await request.text();
    new Webhook(env('RESEND_WEBHOOK_SECRET')).verify(raw, {
      'svix-id': request.headers.get('svix-id') || '',
      'svix-timestamp': request.headers.get('svix-timestamp') || '',
      'svix-signature': request.headers.get('svix-signature') || '',
    });
    event = JSON.parse(raw);
  } catch { return json({ error: 'Invalid webhook signature.' }, 400); }
  if (!['email.bounced', 'email.complained'].includes(event.type)) return json({ received: true });
  if (!event?.data?.email_id) return json({ error: 'Missing provider message ID.' }, 400);
  const admin = adminClient();
  const { data: job, error } = await admin.from('notification_queue').select('user_id').eq('provider_id', event.data.email_id).maybeSingle();
  if (error) return json({ error: 'Could not look up notification.' }, 503);
  if (!job) return json({ received: true }); // Do not suppress users based on unrelated applications' emails.
  const { error: suppressError } = await admin.from('email_suppressions').upsert({ user_id: job.user_id, reason: event.type === 'email.bounced' ? 'bounce' : 'complaint' });
  if (suppressError) return json({ error: 'Could not persist suppression.' }, 503);
  const { error: prefsError } = await admin.from('email_preferences').upsert({ user_id: job.user_id, tips: false, reminders: false, weekly_summary: false });
  if (prefsError) return json({ error: 'Could not stop optional campaigns.' }, 503);
  return json({ received: true });
});
