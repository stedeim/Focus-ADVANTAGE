// HTTP helpers for billing-status. No network, no secrets.
//
// POST only (plus OPTIONS). Identity comes from the verified JWT user, and
// that user must have email_confirmed_at set.
// billing_statuses has no user-id column (email is the primary key, migration
// 20260909021700), so the lookup key is the verified user's email.
//
// Production origins:
// - https://focusadvantage.io and https://www.focusadvantage.io
// - capacitor://localhost — iOS. server.iosScheme is "https", but WKWebView
//   already handles https, so Capacitor resets the iOS scheme to "capacitor".
// - https://localhost — Android (server.androidScheme "https").
// ios.scheme "App" is the Xcode build scheme, not a URL origin, so
// app://localhost is not allowlisted.
//
// http://localhost and http://localhost:3000 are added only when
// ALLOW_DEV_ORIGINS=true. That variable defaults off and is not set in this repo.

export const PRODUCTION_ORIGINS = [
  'https://focusadvantage.io',
  'https://www.focusadvantage.io',
  'capacitor://localhost',
  'https://localhost',
] as const;

export const DEV_ORIGINS = [
  'http://localhost',
  'http://localhost:3000',
] as const;

export function devOriginsEnabled(flag: string | null | undefined): boolean {
  return flag?.trim() === 'true';
}

export function allowsDevOrigins(): boolean {
  return devOriginsEnabled(Deno.env.get('ALLOW_DEV_ORIGINS'));
}

export const ALLOW_HEADERS = 'authorization, x-client-info, apikey, content-type';
export const ALLOW_METHODS = 'POST, OPTIONS';

export type VerifiedIdentity = {
  id: string;
  email: string | null;
  emailConfirmedAt: string | null;
};

export type AuthSuccess = {
  ok: true;
  userId: string;
  email: string;
};

export type AuthFailure = {
  ok: false;
};

export type PublicBillingStatus = {
  premium_active: boolean;
  current_period_end: string | null;
};

export function corsHeadersFor(origin: string | null, allowDevOrigins?: boolean): Headers {
  const allowDev = allowDevOrigins ?? allowsDevOrigins();
  const headers = new Headers();
  headers.set('Vary', 'Origin');
  headers.set('Access-Control-Allow-Headers', ALLOW_HEADERS);
  headers.set('Access-Control-Allow-Methods', ALLOW_METHODS);
  const allowed = allowDev
    ? new Set<string>([...PRODUCTION_ORIGINS, ...DEV_ORIGINS])
    : new Set<string>(PRODUCTION_ORIGINS);
  if (origin && allowed.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
  }
  return headers;
}

export function bearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const match = authorizationHeader.match(/^Bearer\s+(\S+)\s*$/i);
  return match?.[1] ?? null;
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const email = value.trim().toLowerCase();
  return email.includes('@') ? email : null;
}

export function hasSuppliedEmail(url: URL, body: unknown): boolean {
  for (const key of url.searchParams.keys()) {
    if (key.toLowerCase() === 'email') {
      return true;
    }
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }

  return Object.keys(body).some((key) => key.toLowerCase() === 'email');
}

/** Schema allows email only. The auth user id is required, then not used as a column. */
export function billingLookupKey(user: { id: string; email: string }): { column: 'email'; value: string } {
  if (!user.id || !user.email) {
    throw new Error('verified user required');
  }
  return { column: 'email', value: user.email };
}

type AuthUserLike = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
};

/** AuthApiError 401/403 or no user is a rejection. Any other getUser error is thrown. */
export function identityFromAuthGetUser(result: {
  data: { user: AuthUserLike | null } | null;
  error: { name?: string; status?: number } | null;
}): VerifiedIdentity | null {
  const { error } = result;
  if (error) {
    if (error.name === 'AuthApiError' && (error.status === 401 || error.status === 403)) {
      return null;
    }
    throw error;
  }

  const user = result.data?.user;
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmedAt: user.email_confirmed_at ?? null,
  };
}

export function publicBillingStatus(row: {
  premium_active?: unknown;
  current_period_end?: unknown;
}): PublicBillingStatus {
  return {
    premium_active: row.premium_active === true,
    current_period_end: typeof row.current_period_end === 'string' ? row.current_period_end : null,
  };
}

export async function authenticate(
  authorizationHeader: string | null,
  verify: (token: string) => Promise<VerifiedIdentity | null>,
): Promise<AuthSuccess | AuthFailure> {
  const token = bearerToken(authorizationHeader);
  if (!token) {
    return { ok: false };
  }

  const user = await verify(token);
  if (!user?.id) {
    return { ok: false };
  }

  const email = normalizeEmail(user.email);
  if (!email || !user.emailConfirmedAt?.trim()) {
    return { ok: false };
  }

  return { ok: true, userId: user.id, email };
}
