import { getSupabaseClient } from '../lib/supabaseClient';
import type { EmailPreferences } from '../../supabase/functions/_shared/accountPolicy';
export { defaultPreferences } from '../../supabase/functions/_shared/accountPolicy';
export type { EmailPreferences };
export const accountFeaturesEnabled = () => import.meta.env.VITE_ACCOUNT_SERVICES_ENABLED === 'true';
export async function accountAction<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const client = getSupabaseClient();
  if (!client || !accountFeaturesEnabled()) throw new Error('Account services are not available in this build yet.');
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError || !sessionData.session) throw new Error('Sign in again to manage your account.');
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/account-actions`, {
    method: 'POST', headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
      Authorization: `Bearer ${sessionData.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, action }), signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The account action did not finish. Please try again.');
  return result as T;
}
