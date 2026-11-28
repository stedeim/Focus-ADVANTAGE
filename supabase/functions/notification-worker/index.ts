import { adminClient, env, json } from '../_shared/server.ts';
import { desiredSequenceTags, renderNotification } from '../_shared/notifications.ts';
import { unsubscribeToken } from '../_shared/unsubscribe.ts';
import { systeme } from '../_shared/systeme.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (request.headers.get('Authorization') !== `Bearer ${env('NOTIFICATION_WORKER_SECRET')}`) return json({ error: 'Unauthorized.' }, 401);
  if (Deno.env.get('NOTIFICATIONS_ENABLED') !== 'true') return json({ disabled: true });
  const admin = adminClient();
  // This worker does not generate auth links or send marketing emails through Resend.
  const { data: jobs, error } = await admin.rpc('claim_notification_jobs', { batch_size: 1 });
  if (error) return json({ error: 'Could not claim notifications.' }, 503);
  let sent = 0;
  for (const job of jobs ?? []) {
    const update = async (values: Record<string, unknown>) => {
      const { error } = await admin.from('notification_queue').update(values).eq('id', job.id).eq('lease_id', job.lease_id);
      if (error) throw new Error('Could not persist notification result.');
    };
    try {
      const { data, error: userError } = await admin.auth.admin.getUserById(job.user_id);
      if (userError || !data.user?.email_confirmed_at || !data.user.email) throw new Error('Verified recipient is unavailable.');
      const user = data.user;
      const email = user.email!;
      if (job.attempts > 1 && Date.now() - Date.parse(job.created_at) > 23 * 3600_000) {
        await update({ status: 'failed', last_error: 'Manual review required: provider idempotency window may have expired.' });
        continue;
      }
      const { data: suppression, error: suppressionError } = await admin.from('email_suppressions').select('user_id').eq('user_id', user.id).maybeSingle();
      if (suppressionError) throw new Error('Could not check email suppression.');
      if (suppression && job.template !== 'systeme_sync') { await update({ status: 'suppressed' }); continue; }
      if (job.template === 'systeme_sync') {
        if (Deno.env.get('SYSTEME_ENABLED') !== 'true') throw new Error('Sequence integration is not enabled.');
        const { data: prefs, error: prefsError } = await admin.from('email_preferences').select('*').eq('user_id', user.id).maybeSingle();
        const { data: binding, error: bindingError } = await admin.from('systeme_contacts').select('*').eq('user_id', user.id).maybeSingle();
        if (prefsError || bindingError) throw new Error('Could not read sequence preferences.');
        const choices = !suppression && prefs ? prefs : { tips: false, reminders: false, weekly_summary: false };
        const optedIn = choices.tips || choices.reminders || choices.weekly_summary;
        if (!binding && !optedIn) { await update({ status: 'suppressed' }); continue; }
        let contactId = binding?.contact_id;
        if (!contactId) {
          const found = await systeme(`contacts?email=${encodeURIComponent(email)}&limit=2`);
          const exact = found.items?.find((item: { email: string }) => item.email?.toLowerCase() === email.toLowerCase());
          const contact = exact ?? await systeme('contacts', 'POST', { email, locale: 'en' });
          if (!Number.isSafeInteger(contact.id)) throw new Error('Invalid sequence contact response.');
          contactId = contact.id;
          const { error } = await admin.from('systeme_contacts').insert({ user_id: user.id, contact_id: contactId });
          if (error) throw new Error('Could not save sequence contact mapping.');
        }
        const unsubscribe = new URL('/functions/v1/email-unsubscribe', env('SUPABASE_URL'));
        unsubscribe.searchParams.set('user', user.id);
        unsubscribe.searchParams.set('token', await unsubscribeToken(user.id, env('UNSUBSCRIBE_SECRET')));
        await systeme(`contacts/${contactId}`, 'PATCH', { fields: [{ slug: env('SYSTEME_UNSUBSCRIBE_FIELD'), value: unsubscribe.href }] });
        const contact = await systeme(`contacts/${contactId}`);
        if (contact.email?.toLowerCase() !== email.toLowerCase()) throw new Error('Sequence recipient mismatch.');
        const { data: sessions, error: sessionsError } = await admin.from('focus_sessions').select('completed_at').eq('user_id', user.id).order('completed_at', { ascending: false }).limit(1);
        const { data: profile, error: profileError } = await admin.from('profiles').select('last_review').eq('id', user.id).maybeSingle();
        if (sessionsError || profileError) throw new Error('Could not check sequence eligibility.');
        const desired = desiredSequenceTags(choices, sessions?.[0] ? Date.parse(sessions[0].completed_at) : null, Boolean(profile?.last_review));
        const previous = new Set<number>(binding?.synced_tags ?? []);
        for (const [category, requested] of Object.entries(desired)) {
          let enabled = requested;
          const tagId = Number(env(`SYSTEME_TAG_${category.toUpperCase()}`));
          if (!Number.isSafeInteger(tagId) || tagId < 1) throw new Error('Invalid configured sequence tag.');
          if (category === 'return' && enabled && !previous.has(tagId) && binding?.last_return_enrolled_at && Date.now() - Date.parse(binding.last_return_enrolled_at) < 30 * 86400_000) enabled = false;
          if (enabled && !previous.has(tagId)) { await systeme(`contacts/${contactId}/tags`, 'POST', { tagId }); previous.add(tagId); }
          if (!enabled && previous.has(tagId)) { await systeme(`contacts/${contactId}/tags/${tagId}`, 'DELETE'); previous.delete(tagId); }
          const { error } = await admin.from('systeme_contacts').update({ synced_tags: [...previous], ...(category === 'return' && enabled && !binding?.synced_tags?.includes(tagId) ? { last_return_enrolled_at: new Date().toISOString() } : {}) }).eq('user_id', user.id);
          if (error) throw new Error('Could not persist sequence sync.');
        }
        await update({ status: 'sent', sent_at: new Date().toISOString() });
        continue;
      }
      // Drop obsolete payment failures after the exact invoice is paid.
      if (job.template === 'payment_failed' && job.payload?.invoice_id) {
        const { stripe } = await import('../_shared/server.ts');
        const invoice = await stripe(`invoices/${encodeURIComponent(job.payload.invoice_id)}`);
        if (invoice.paid || invoice.status === 'void' || invoice.status === 'uncollectible') { await update({ status: 'suppressed' }); continue; }
      }
      if (['premium_active', 'access_ended'].includes(job.template)) {
        const { data: billing, error } = await admin.from('billing_statuses').select('premium_active').eq('email', email.toLowerCase()).maybeSingle();
        if (error) throw new Error('Could not verify access notification.');
        if (!billing || (job.template === 'premium_active' ? !billing.premium_active : billing.premium_active)) { await update({ status: 'suppressed' }); continue; }
      }
      if (job.template === 'cancellation' && job.payload?.subscription_id) {
        const { stripe } = await import('../_shared/server.ts');
        const subscription = await stripe(`subscriptions/${encodeURIComponent(job.payload.subscription_id)}`);
        if (!subscription.cancel_at_period_end) { await update({ status: 'suppressed' }); continue; }
      }
      const message = renderNotification(job.template, env('APP_URL'), env('SUPPORT_EMAIL'));
      const response = await fetch('https://api.resend.com/emails', { method: 'POST',
        headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': job.business_key },
        body: JSON.stringify({ from: env('EMAIL_FROM'), reply_to: env('SUPPORT_EMAIL'), to: [email], ...message }),
        signal: AbortSignal.timeout(15_000) });
      const result = await response.json();
      if (!response.ok || !result.id) throw new Error(`Email provider rejected delivery (${response.status}).`);
      await update({ status: 'sent', provider_id: result.id, sent_at: new Date().toISOString(), last_error: null });
      sent += 1;
    } catch {
      await update({ status: job.attempts >= 8 ? 'failed' : 'pending',
        last_error: 'Delivery or provider synchronization did not complete. Review server configuration and provider logs.',
        available_at: new Date(Date.now() + Math.min(3600, 30 * 2 ** job.attempts) * 1000).toISOString(), locked_until: null });
    }
  }
  return json({ processed: jobs?.length ?? 0, sent });
});
