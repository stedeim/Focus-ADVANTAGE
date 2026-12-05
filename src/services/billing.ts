export type BillingStatusResponse = {
  premium_active: boolean;
  current_period_end?: string | null;
};

type BillingSessionClient = {
  auth: {
    getSession: () => Promise<{ data: { session: { access_token?: string } | null } }>;
  };
  functions: {
    invoke: (
      name: string,
      options: {
        method: 'POST';
        body: Record<string, never>;
        headers: { Authorization: string };
      },
    ) => Promise<{ data: unknown; error: unknown }>;
  };
};

/**
 * POST billing-status with the signed-in session access token only.
 * No email is sent. The server contract is
 * `{ premium_active, current_period_end }`.
 *
 * Returns true/false only from a 200 body. Null means "not a server grant":
 * no client, no session, a non-200 response, a malformed body, or any thrown
 * error. Callers keep the localStorage premium cache on null, which defaults
 * to free when that flag was never set. A 200 body missing premium_active is
 * treated as not premium (false). This does not throw.
 */
export async function fetchBillingStatus(
  client?: BillingSessionClient | null,
): Promise<boolean | null> {
  const resolvedClient =
    client !== undefined
      ? client
      : (await import('../lib/supabaseClient')).getSupabaseClient();

  if (!resolvedClient) {
    return null;
  }

  try {
    const { data: sessionData } = await resolvedClient.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      return null;
    }

    const { data, error } = await resolvedClient.functions.invoke('billing-status', {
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
