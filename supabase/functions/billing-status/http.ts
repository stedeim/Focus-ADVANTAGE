// HTTP helpers for billing-status. No network, no secrets.
//
// POST only (plus OPTIONS). Identity comes from the verified JWT user.
// billing_statuses has no user-id column (email is the primary key, migration
// 20260909021700), so the lookup key is the verified user's email.
//
// WebView origins from capacitor.config.ts:
// - server.androidScheme / server.iosScheme "https" → https://localhost
// - ios.scheme "App" (Capacitor lowercases the scheme) → app://localhost
// capacitor://localhost and http://localhost are the Capacitor defaults.
// http://localhost:3000 is the Vite dev server (package.json "dev").

export const ALLOWED_ORIGINS = new Set([
  'https://focusadvantage.io',
  'https://www.focusadvantage.io',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:3000',
  'app://localhost',
]);

export const ALLOW_HEADERS = 'authorization, x-client-info, apikey, content-type';
export const ALLOW_METHODS = 'POST, OPTIONS';

export type VerifiedIdentity = {
  id: string;
  email: string | null;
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

export function corsHeadersFor(origin: string | null): Headers {
  const headers = new Headers();
  headers.set('Vary', 'Origin');
  headers.set('Access-Control-Allow-Headers', ALLOW_HEADERS);
  headers.set('Access-Control-Allow-Methods', ALLOW_METHODS);
  if (origin && ALLOWED_ORIGINS.has(origin)) {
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
  if (!email) {
    return { ok: false };
  }

  return { ok: true, userId: user.id, email };
}
