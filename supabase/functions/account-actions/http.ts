// HTTP helpers for account-actions. No network and no secrets.
//
// CORS allowlist matches billing-status in draft PR #11
// (cursor/billing-status-auth-lock-cbc4): production hosts plus the Capacitor
// and Vite dev origins. POST and OPTIONS only. Vary: Origin is always set.
// A disallowed Origin gets no Access-Control-Allow-Origin header.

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

export const GENERIC_ERROR = 'The account action could not be completed.';
export const SUBSCRIPTION_CONFIRMATION_CODE = 'subscription_confirmation_required';
export const NOT_CONFIGURED_CODE = 'not_configured';
export const CANCELLED_NOT_DELETED_CODE = 'cancelled_not_deleted';
export const FAILED_NO_CHANGE_CODE = 'failed_no_change';
export const PARTIAL_PURGE_CODE = 'partial_purge';
export const CONTACT_SUPPORT_CODE = 'contact_support';
export const REAUTH_REQUIRED_CODE = 'reauth_required';
export const UNAUTHORIZED_CODE = 'unauthorized';
export const EMAIL_UNCONFIRMED_CODE = 'email_unconfirmed';
export const ACCOUNT_NOT_FOUND_CODE = 'account_not_found';

export const CANCELLED_NOT_DELETED_MESSAGE =
  'Your account was not deleted. Your billing may have changed, and some of your data may have been removed. Try again, or email hello@focusadvantage.io.';
export const PARTIAL_PURGE_MESSAGE =
  'Your account was not deleted, and some of your data may have been removed. Try again, or email hello@focusadvantage.io.';
export const FAILED_NO_CHANGE_MESSAGE = 'Nothing was removed.';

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

/** Caller-supplied identity. user_id / user-id / userId and email, any case. */
export function isCallerIdentityKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[_-]/g, '');
  return normalized === 'userid' || normalized === 'email';
}

export function hasCallerIdentity(url: URL, body: unknown): boolean {
  for (const key of url.searchParams.keys()) {
    if (isCallerIdentityKey(key)) {
      return true;
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }
  return Object.keys(body as Record<string, unknown>).some(isCallerIdentityKey);
}

export function jsonResponse(origin: string | null, body: unknown, status: number): Response {
  const headers = corsHeadersFor(origin);
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
}
