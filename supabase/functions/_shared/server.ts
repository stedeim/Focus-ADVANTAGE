import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.115.0';
export const env = (name: string) => {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Server configuration missing: ${name}`);
  return value;
};
export const adminClient = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
export const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export async function stripe(path: string, method = 'GET', body?: URLSearchParams) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, { method,
    headers: { Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY') || env('STRIPE_API_KEY')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body, signal: AbortSignal.timeout(15_000) });
  const data = await response.json();
  if (!response.ok) throw new Error('Billing provider could not complete the request. Please try again.');
  return data;
}
