export type BillingStatusResponse = {
  premium_active: boolean;
  current_period_end?: string | null;
};

type BillingSession = { access_token?: string } | null;

type BillingSessionClient = {
  auth: {
    getSession: () => Promise<{ data: { session: BillingSession } }>;
    refreshSession: () => Promise<{ data: { session: BillingSession }; error: unknown }>;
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

function httpStatusFromInvokeError(error: unknown): number | null {
  if (!error || typeof error !== 'object') {
    return null;
  }

  const record = error as { status?: unknown; context?: unknown };
  if (typeof record.status === 'number' && Number.isFinite(record.status)) {
    return record.status;
  }

  const context = record.context;
  if (context && typeof context === 'object') {
    const status = (context as { status?: unknown }).status;
    if (typeof status === 'number' && Number.isFinite(status)) {
      return status;
    }
  }

  return null;
}

function premiumFromBody(data: unknown): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return false;
  }

  return (data as { premium_active?: unknown }).premium_active === true;
}

function invokeBillingStatus(client: BillingSessionClient, accessToken: string) {
  return client.functions.invoke('billing-status', {
    method: 'POST',
    body: {},
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export type AppliedBillingStatus = {
  premium: boolean;
  appliedAt: number;
  userId?: string;
};

export function recordAppliedBillingStatus(
  premium: boolean,
  options?: { appliedAt?: number; userId?: string },
): AppliedBillingStatus {
  const recorded: AppliedBillingStatus = {
    premium,
    appliedAt: options?.appliedAt ?? Date.now(),
  };
  if (options?.userId) {
    recorded.userId = options.userId;
  }
  return recorded;
}

/**
 * Apply a billing-status result to app state and the localStorage Premium
 * cache. Null keeps the cache (network, missing session, 5xx, non-auth 4xx,
 * or a 5xx / network / non-auth 4xx after a 401/403 retry).
 * false must be written through so cancelled users lose Premium.
 * A non-null result is recorded so later profile hydration can defer to it.
 */
export function applyFetchedBillingStatus(
  serverPremium: boolean | null,
  apply: (premium: boolean) => void,
  options?: { userId?: string; appliedAt?: number },
): AppliedBillingStatus | null {
  if (serverPremium === null) {
    return null;
  }

  apply(serverPremium);
  return recordAppliedBillingStatus(serverPremium, options);
}

/**
 * Profile or cloud hydration only turns Premium on. Once a 200 from
 * billing-status has applied false for this user, that result is
 * authoritative: a later hydration must not set Premium back to true.
 */
export function applyHydratedPremium(
  profilePremium: boolean | undefined,
  lastServerStatus: AppliedBillingStatus | null | undefined,
  apply: (premium: boolean) => void,
  userId?: string,
): void {
  if (!profilePremium) {
    return;
  }

  if (
    lastServerStatus &&
    lastServerStatus.premium === false &&
    (!userId || !lastServerStatus.userId || lastServerStatus.userId === userId)
  ) {
    return;
  }

  apply(true);
}


/**
 * Cached Premium is dropped on an explicit SIGNED_OUT event only, not
 * on a null INITIAL_SESSION, a transient null, or getSession() returning
 * null after the access token has expired (the refresh token may still
 * be stored). The user's own sign-out and a guest switch call
 * clearCachedPremium directly. Authoritative server answers (a 200 with
 * false, or a 401/403 after refresh-and-retry with the network up) are
 * applied by applyFetchedBillingStatus, not this helper.
 */
export function shouldDropCacheOnAuthEvent(event: string | null | undefined): boolean {
  return event === 'SIGNED_OUT';
}

/**
 * A confirmed different user id counts as a sign-out of the previous
 * user (the cached owner). The new id must be non-null and different
 * from the in-flight hydrate user, the last hydrated user, or the user
 * id on the last applied billing-status 200. A missing owner does not
 * drop the cache (same-user reload, or a null initial session).
 */
export function shouldDropCacheOnUserChange(
  newUserId: string | null | undefined,
  cachedOwnerId: string | null | undefined,
): boolean {
  return Boolean(newUserId && cachedOwnerId && newUserId !== cachedOwnerId);
}

/**
 * Drop cached Premium only on an explicit sign-out (a SIGNED_OUT event,
 * the user's own sign-out, or a guest switch) or a confirmed different
 * user id, so the next user on the device starts from not-Premium until
 * their own billing-status 200 arrives. A null INITIAL_SESSION, a
 * transient null session, or a missing / expired session while offline
 * must not call this.
 */
export function clearCachedPremium(
  apply: (premium: boolean) => void,
  lastServerBilling?: { current: AppliedBillingStatus | null },
): void {
  apply(false);
  if (lastServerBilling) {
    lastServerBilling.current = null;
  }
}

/**
 * POST billing-status with the signed-in session access token only.
 * No email is sent. The server contract is
 * `{ premium_active, current_period_end }`.
 *
 * Returns:
 * - true/false from any 200 (missing or malformed premium_active is false)
 * - after a 401 or 403: refresh the session once and retry. A 200 on retry
 *   is applied. false only if the refresh fails or the retry returns 401
 *   or 403. A retry 5xx, network error, or non-auth 4xx is null (keep cache)
 * - null (keep the localStorage Premium cache) for a missing session,
 *   a network error, a 5xx, or any 4xx other than 401/403
 *
 * This does not throw.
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

    const first = await invokeBillingStatus(resolvedClient, accessToken);
    return await resolveBillingResponse(resolvedClient, first);
  } catch {
    return null;
  }
}

async function resolveBillingResponse(
  client: BillingSessionClient,
  result: { data: unknown; error: unknown },
): Promise<boolean | null> {
  if (!result.error) {
    return premiumFromBody(result.data);
  }

  const status = httpStatusFromInvokeError(result.error);
  if (status === null) {
    return null;
  }

  if (status >= 200 && status < 300) {
    return premiumFromBody(result.data);
  }

  if (isAuthStatus(status)) {
    return retryAfterAuthError(client);
  }

  return null;
}

function isAuthStatus(status: number): boolean {
  return status === 401 || status === 403;
}

async function retryAfterAuthError(client: BillingSessionClient): Promise<boolean | null> {
  let accessToken: string | undefined;

  try {
    const { data, error } = await client.auth.refreshSession();
    accessToken = data.session?.access_token;
    if (error || !accessToken) {
      return false;
    }
  } catch {
    return false;
  }

  try {
    const retry = await invokeBillingStatus(client, accessToken);
    if (!retry.error) {
      return premiumFromBody(retry.data);
    }

    const retryStatus = httpStatusFromInvokeError(retry.error);
    if (retryStatus !== null && retryStatus >= 200 && retryStatus < 300) {
      return premiumFromBody(retry.data);
    }

    if (retryStatus !== null && isAuthStatus(retryStatus)) {
      return false;
    }

    return null;
  } catch {
    return null;
  }
}
