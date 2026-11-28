export type BillingIdentity = { email: string; id: string };
export function createBillingHandler(deps: {
  authenticate: (request: Request) => Promise<BillingIdentity | null>;
  load: (identity: BillingIdentity) => Promise<{ premium_active: boolean; current_period_end?: string | null }>;
}) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  return async (request: Request) => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers });
    if (!['GET', 'POST'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
    try {
      const identity = await deps.authenticate(request);
      if (!identity) return json({ error: 'Sign in to view billing status.' }, 401);
      const status = await deps.load(identity);
      return json({ email: identity.email, premium_active: status.premium_active === true, current_period_end: status.current_period_end ?? null });
    } catch { return json({ error: 'Could not load your billing status. Please try again.' }, 503); }
  };
}
