import { useEffect, useRef, useState } from 'react';
import { loadApplePrice, manageAppleSubscription, subscribeWithApple, syncApplePurchases } from '../services/applePurchase';

export function AppleSubscription({ accountId, premium, onRefresh, compact = false }: { accountId: string; premium: boolean; onRefresh: () => void; compact?: boolean }) {
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  useEffect(() => {
    if (premium) return;
    let current = true;
    void loadApplePrice().then(({ price }) => {
      if (current) setPrice(price);
    }).catch(() => {
      if (current) setMessage('The App Store subscription is currently unavailable.');
    });
    return () => { current = false; };
  }, [premium]);

  const run = async (action: 'buy' | 'restore' | 'manage') => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (action === 'manage') { await manageAppleSubscription(); return; }
      if (action === 'restore') {
        const found = await syncApplePurchases(accountId, true);
        setMessage(found ? 'Purchase restored. Updating your plan…' : 'No active App Store purchase found.');
      } else {
        const outcome = await subscribeWithApple(accountId);
        if (outcome === 'cancelled') return;
        if (outcome === 'already-active') setMessage('Premium is already active on this account.');
        if (outcome === 'pending') setMessage('Purchase pending. Return to the app once Apple approves it.');
        if (outcome === 'purchased') setMessage('Purchase confirmed. Updating your plan…');
      }
      onRefresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not complete this request.'); }
    finally { setBusy(false); locked.current = false; }
  };

  return <section className="border-t border-white/10 pt-5 space-y-3" aria-label="App Store subscription">
    {!compact && <h3 className="font-bold">Focus Advantage Premium</h3>}
    {!premium && price && <button disabled={busy} className="gold-button w-full" onClick={() => void run('buy')}>Subscribe with Apple · {price} per month</button>}
    {!premium && price && <p className="text-sm text-white/60">Renews monthly until canceled in your Apple Account.</p>}
    {!premium && compact && <nav aria-label="Subscription policies" className="flex gap-4 flex-wrap text-sm underline text-white/60">
      {[['Privacy policy', import.meta.env.VITE_PRIVACY_URL], ['Terms', import.meta.env.VITE_TERMS_URL]].map(([label, url]) =>
        url?.startsWith('https://') ? <a key={label} href={url} target="_blank" rel="noreferrer">{label}</a> : null)}
    </nav>}
    <button disabled={busy} className="block underline" onClick={() => void run('restore')}>Restore App Store purchases</button>
    {!compact && <button disabled={busy} className="block underline" onClick={() => void run('manage')}>Manage App Store subscriptions</button>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
