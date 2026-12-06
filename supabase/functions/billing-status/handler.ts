import {
  authenticate,
  corsHeadersFor,
  hasSuppliedEmail,
  type PublicBillingStatus,
  type VerifiedIdentity,
} from './http.ts';

const GENERIC_ERROR = 'Failed to fetch billing status';

export type BillingDeps = {
  verify: (token: string) => Promise<VerifiedIdentity | null>;
  load: (user: { id: string; email: string }) => Promise<PublicBillingStatus>;
  /** When omitted, ALLOW_DEV_ORIGINS is read. Tests pass true or false. */
  allowDevOrigins?: boolean;
};

function jsonResponse(origin: string | null, body: unknown, status: number, allowDevOrigins?: boolean) {
  const headers = corsHeadersFor(origin, allowDevOrigins);
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
}

async function readJsonBody(request: Request): Promise<{ ok: true; body: unknown } | { ok: false }> {
  const raw = await request.text();
  if (!raw.trim()) {
    return { ok: true, body: null };
  }
  try {
    return { ok: true, body: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

export async function handleBillingRequest(request: Request, deps: BillingDeps): Promise<Response> {
  const origin = request.headers.get('Origin');
  const allowDevOrigins = deps.allowDevOrigins;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeadersFor(origin, allowDevOrigins) });
  }

  if (request.method !== 'POST') {
    return jsonResponse(origin, { error: 'Method not allowed' }, 405, allowDevOrigins);
  }

  try {
    const auth = await authenticate(request.headers.get('Authorization'), deps.verify);
    if (!auth.ok) {
      return jsonResponse(origin, { error: 'Unauthorized' }, 401, allowDevOrigins);
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok || hasSuppliedEmail(new URL(request.url), parsed.body)) {
      return jsonResponse(origin, { error: 'Bad request' }, 400, allowDevOrigins);
    }

    const status = await deps.load({ id: auth.userId, email: auth.email });
    return jsonResponse(origin, status, 200, allowDevOrigins);
  } catch (error) {
    console.error('billing-status failed', error instanceof Error ? error.name : 'unknown');
    return jsonResponse(origin, { error: GENERIC_ERROR }, 500, allowDevOrigins);
  }
}
