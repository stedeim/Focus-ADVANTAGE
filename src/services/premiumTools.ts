import { getSupabaseClient } from '../lib/supabaseClient';

export async function premiumAction<T>(userId: string, action: string, fields: Record<string, unknown> = {}): Promise<T> {
  const client = getSupabaseClient();
  const config = import.meta.env;
  const session = (await client?.auth.getSession())?.data.session;
  if (!session || session.user.id !== userId) throw new Error('Sign in again to open this Premium tool.');
  const response = await fetch(`${config.VITE_SUPABASE_URL}/functions/v1/premium-tools`, {
    method: 'POST',
    headers: { apikey: config.VITE_SUPABASE_ANON_KEY ?? '', Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...fields, action }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(typeof data?.error === 'string' && response.status !== 404
      ? data.error : 'This Premium tool is currently unavailable. Please try again.');
  }
  return data as T;
}
