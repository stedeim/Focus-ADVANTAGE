import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleBillingRequest } from './handler.ts';
import { billingLookupKey, corsHeadersFor, publicBillingStatus } from './http.ts';

// POST + OPTIONS only. verify_jwt is true in supabase/config.toml. This handler
// still calls auth.getUser(token). A missing or invalid bearer, or a user
// without email_confirmed_at, is 401 with { error: "Unauthorized" }.
// A caller-supplied email query or body field is 400 and is never looked up.
// billing_statuses has no user-id column, so the key is the verified email.
// Never deploy this function with --no-verify-jwt.

const requiredEnv = (name: string) => {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
};

function serviceClient() {
  return createClient(requiredEnv('SUPABASE_URL').replace(/\/$/, ''), requiredEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function loadBillingStatus(supabase: SupabaseClient, user: { id: string; email: string }) {
  const key = billingLookupKey(user);
  const { data, error } = await supabase
    .from('billing_statuses')
    .select('premium_active, current_period_end')
    .eq(key.column, key.value)
    .maybeSingle();

  if (error) {
    throw new Error('billing lookup failed');
  }

  return publicBillingStatus({
    premium_active: data?.premium_active,
    current_period_end: data?.current_period_end,
  });
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin');
  try {
    const supabase = serviceClient();
    return await handleBillingRequest(request, {
      verify: async (token) => {
        const { data, error } = await supabase.auth.getUser(token);
        if (error || !data.user) {
          return null;
        }
        return {
          id: data.user.id,
          email: data.user.email ?? null,
          emailConfirmedAt: data.user.email_confirmed_at ?? null,
        };
      },
      load: (user) => loadBillingStatus(supabase, user),
    });
  } catch (error) {
    console.error('billing-status failed', error instanceof Error ? error.name : 'unknown');
    const headers = corsHeadersFor(origin);
    headers.set('Content-Type', 'application/json');
    return new Response(JSON.stringify({ error: 'Failed to fetch billing status' }), { status: 500, headers });
  }
});
