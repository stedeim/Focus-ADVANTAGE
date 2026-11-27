import { useEffect, useRef, useState } from 'react';
import { pollBillingStatus } from '../services/billing';

type Lookup = typeof pollBillingStatus;
/** Only a fresh billing response for this owner can grant the paid UI state. */
export function usePremiumAccess(owner: string | null, email: string, ready: boolean, refresh = 0, awaitingCheckout = false, lookup: Lookup = pollBillingStatus) {
  const [result, setResult] = useState({ owner: null as string | null, active: false });
  const latestOwner = useRef(owner);
  latestOwner.current = owner;
  useEffect(() => {
    setResult({ owner, active: false });
    if (!ready || !owner || !email) return;
    const signal = { cancelled: false };
    void lookup(email, { attempts: awaitingCheckout ? 8 : 1, delayMs: 1500, signal }).then((active) => {
      if (!signal.cancelled && latestOwner.current === owner) setResult({ owner, active: active === true });
    }).catch(() => { /* unknown billing state never grants access */ });
    return () => { signal.cancelled = true; };
  }, [owner, email, ready, refresh, awaitingCheckout, lookup]);
  return Boolean(ready && owner && result.owner === owner && result.active);
}
