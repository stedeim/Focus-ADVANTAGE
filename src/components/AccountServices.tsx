import { useEffect, useRef, useState } from 'react';
import { accountAction, accountFeaturesEnabled, defaultPreferences, type EmailPreferences } from '../services/account';
import { exportData } from '../lib/exportData';
import { isNativeApp } from '../lib/nativeShell';

type Props = { userId: string; onDeleted: () => void };
export function AccountServices({ userId, onDeleted }: Props) {
  const [preferences, setPreferences] = useState<EmailPreferences>(defaultPreferences);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [cancelSubscription, setCancelSubscription] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    if (accountFeaturesEnabled()) {
      void accountAction<{ preferences: EmailPreferences }>('preferences').then((result) => {
        if (active.current) { setPreferences(result.preferences); setLoaded(true); }
      }).catch(() => { if (active.current) { setMessage('Account services could not load. Reopen Account to retry.'); setFailed(true); } });
    }
    return () => { active.current = false; };
  }, [userId]);
  if (!accountFeaturesEnabled()) return <p className="text-sm text-white/60">Account management and email preferences will become available when account services are activated.</p>;
  const run = async (name: string, operation: () => Promise<void>) => {
    if (busy) return;
    setBusy(name); setMessage(''); setFailed(false);
    try { await operation(); }
    catch (error) { if (active.current) { setFailed(true); setMessage(error instanceof Error ? error.message : 'Please try again.'); } }
    finally { if (active.current) setBusy(''); }
  };
  return <div className="space-y-6 border-t border-white/10 pt-5">
    <fieldset disabled={!loaded || Boolean(busy)} className="space-y-3">
      <legend className="font-bold mb-3">Email preferences</legend>
      <p className="text-sm text-white/60">Choose optional emails. Sign-in and essential account or billing notices are separate.</p>
      {([['tips', 'Getting-started tips'], ['reminders', 'Occasional return reminders'], ['weekly_summary', 'Weekly focus emails']] as const).map(([key, label]) =>
        <label key={key} className="flex gap-3 items-center py-2"><input type="checkbox" checked={preferences[key]}
          onChange={(event) => setPreferences({ ...preferences, [key]: event.target.checked })} />{label}</label>)}
      <label className="block text-sm">Your timezone<input className="block w-full mt-2 rounded-xl bg-white/5 border border-white/20 p-3" value={preferences.timezone}
        onChange={(event) => setPreferences({ ...preferences, timezone: event.target.value })} placeholder="America/Edmonton" /></label>
      <button className="rounded-xl border border-gold/40 px-4 py-3" onClick={() => run('preferences', async () => {
        const result = await accountAction<{ preferences: EmailPreferences }>('save_preferences', { preferences });
        if (active.current) { setPreferences(result.preferences); setMessage('Email preferences saved.'); }
      })}>Save email preferences</button>
    </fieldset>
    <button disabled={Boolean(busy)} className="rounded-xl border border-white/20 px-4 py-3" onClick={() => run('export', async () => {
      const data = await accountAction('export');
      if (active.current) await exportData(data, 'focus-advantage-account-data.json');
    })}>Export cloud account data</button>
    {!isNativeApp() && <button disabled={Boolean(busy)} className="block rounded-xl border border-white/20 px-4 py-3" onClick={() => run('billing', async () => {
      const result = await accountAction<{ url: string }>('billing_portal');
      if (active.current && result.url.startsWith('https://billing.stripe.com/')) window.location.assign(result.url);
    })}>Manage subscription</button>}
    <details className="border-t border-white/10 pt-5 space-y-3"><summary className="text-red-200 cursor-pointer">Delete account</summary>
      <p className="text-sm text-white/60">This permanently deletes your account, profile and completed cloud sessions. This cannot be undone. Download your data first. Payment records may be retained as explained in the privacy policy.</p>
      <p className="text-sm text-white/60">Sign out and sign in again before continuing. Deletion requires a sign-in within the last 10 minutes.</p>
      <p className="text-sm text-white/60">If you subscribed with Apple, you can cancel in your Apple Account. Deleting Focus Advantage leaves your Apple subscription active.</p>
      <label className="flex gap-3 items-start text-sm"><input type="checkbox" checked={cancelSubscription} onChange={(e) => setCancelSubscription(e.target.checked)} />
        Cancel any active web subscription immediately as part of deletion. This does not issue a refund.</label>
      <label className="block">Type DELETE<input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="block w-full mt-2 rounded-xl bg-white/5 border border-white/20 p-3" /></label>
      <button disabled={confirmation !== 'DELETE' || Boolean(busy)} className="border border-red-300/50 rounded-xl px-4 py-3 text-red-200 disabled:opacity-40" onClick={() => run('delete', async () => {
        const result = await accountAction<{ deleted: boolean }>('delete', { confirmation, cancelSubscription });
        if (result.deleted && active.current) onDeleted();
      })}>Permanently delete account</button>
    </details>
    {busy && <p role="status" className="text-sm text-white/60">Working on your request…</p>}
    {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'text-amber-200 text-sm' : 'text-white/70 text-sm'}>{message}</p>}
  </div>;
}
