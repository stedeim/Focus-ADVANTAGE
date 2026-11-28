import { useEffect, useRef, useState } from 'react';
import { pollBillingStatus } from '../services/billing';

type Lookup = typeof pollBillingStatus;
/** Only a fresh billing response for this owner can grant the paid UI state. */
export function usePremiumAccess(owner: string | null, email: string, ready: boolean, refresh = 0, awaitingCheckout = false, lookup: Lookup = pollBillingStatus) {
  const identity = ready && owner && email ? JSON.stringify([owner, email]) : null;
  const [result, setResult] = useState({ identity: null as string | null, active: false });
  const latestIdentity = useRef(identity);
  latestIdentity.current = identity;
  useEffect(() => {
    if (!identity) { setResult({ identity, active: false }); return; }
    const signal = { cancelled: false };
    const settle = (active: boolean) => {
      if (!signal.cancelled && latestIdentity.current === identity) setResult({ identity, active });
    };
    void lookup(email, { attempts: awaitingCheckout ? 8 : 1, delayMs: 1500, signal }).then((active) => {
      settle(active === true);
    }).catch(() => settle(false));
    return () => { signal.cancelled = true; };
  }, [identity, email, refresh, awaitingCheckout, lookup]);
  return Boolean(identity && result.identity === identity && result.active);
}
