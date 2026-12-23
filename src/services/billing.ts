import { getSupabaseClient } from '../lib/supabaseClient';

export type BillingStatusResponse = {
  premium_active: boolean;
  current_period_end?: string | null;
};

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * POST billing-status with the signed-in session access token only.
 * No email is sent. Null means "not a server grant": no session, 401/403,
 * or any other failure. Callers keep the localStorage premium cache, which
 * defaults to free when that flag was never set. This does not throw.
 */
export async function fetchBillingStatus(): Promise<boolean | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return null;
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      return null;
    }

    const { data, error } = await supabase.functions.invoke('billing-status', {
      method: 'POST',
      body: {},
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (error || !data || typeof data !== 'object') {
      return null;
    }

    return Boolean((data as Partial<BillingStatusResponse>).premium_active);
  } catch {
    return null;
  }
}

export async function pollBillingStatus(
  options: { attempts?: number; delayMs?: number; signal?: { cancelled: boolean } } = {},
): Promise<boolean | null> {
  const attempts = options.attempts ?? 1;
  const delayMs = options.delayMs ?? 1500;
  let last: boolean | null = null;

  for (let i = 0; i < attempts; i += 1) {
    if (options.signal?.cancelled) {
      return null;
    }

    last = await fetchBillingStatus();
    if (last === true) {
      return true;
    }

    if (i < attempts - 1) {
      await wait(delayMs);
    }
  }

  return last;
}
