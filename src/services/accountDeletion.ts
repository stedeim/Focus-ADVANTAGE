import { getSupabaseClient, signOutSupabase } from '../lib/supabaseClient';
import { clearLocalAppData } from '../lib/localStore';

export type AccountDeletionResult = {
  authUserDeleted: boolean;
  appDataDeleted: boolean;
  error?: string;
  /** account-actions refused or failed. Nothing was deleted; do not fall through. */
  blocked?: boolean;
};

/** Existing flag from the account-services work. Unset or any value other than "true" is off. */
export const accountServicesEnabled = () => import.meta.env.VITE_ACCOUNT_SERVICES_ENABLED === 'true';

const deletionBlocked = (error: string): AccountDeletionResult => ({
  authUserDeleted: false,
  appDataDeleted: false,
  blocked: true,
  error,
});

async function deleteWithAccountActions(confirmCancelSubscription: boolean): Promise<AccountDeletionResult> {
  const supabase = getSupabaseClient();
  const baseUrl = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '');
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  if (!supabase || !baseUrl) {
    return deletionBlocked('Account deletion is not available in this build yet.');
  }

  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) {
    return deletionBlocked('Sign in again to delete your account.');
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/functions/v1/account-actions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'delete',
        confirm_cancel_subscription: confirmCancelSubscription === true,
      }),
    });
  } catch (fetchError) {
    console.warn('account-actions request failed', fetchError instanceof Error ? fetchError.name : 'unknown');
    return deletionBlocked('The account could not be deleted. Please try again.');
  }

  let payload: { code?: string; deleted?: unknown } = {};
  try {
    payload = (await response.json()) as { code?: string; deleted?: unknown };
  } catch {
    payload = {};
  }

  if (payload.code === 'failed_no_change') {
    return deletionBlocked('Nothing was removed. Please try again.');
  }
  if (payload.code === 'cancelled_not_deleted') {
    return deletionBlocked('Your account was not deleted. Your billing may have changed, and some of your data may have been removed. Try again, or email hello@focusadvantage.io.');
  }
  if (payload.code === 'partial_purge') {
    return deletionBlocked('Your account was not deleted, and some of your data may have been removed. Try again, or email hello@focusadvantage.io.');
  }
  if (payload.code === 'contact_support') {
    return deletionBlocked('We could not match this account to its billing record. Email support to finish deleting the account.');
  }
  if (payload.code === 'reauth_required') {
    return deletionBlocked('Sign in again, then delete your account within 10 minutes.');
  }
  if (response.status === 401) {
    return deletionBlocked('Sign in again to delete your account.');
  }
  if (response.status === 409) {
    return deletionBlocked('Confirm cancellation of the active subscription before the account can be deleted.');
  }
  if (!response.ok) {
    console.warn('account-actions failed', response.status);
    return deletionBlocked('The account could not be deleted. Please try again.');
  }

  const deleted = payload.deleted === true;
  if (!deleted) {
    return deletionBlocked('The account could not be deleted. Please try again.');
  }

  try {
    await signOutSupabase();
  } catch (signOutError) {
    console.warn('Sign out after deletion skipped', signOutError instanceof Error ? signOutError.name : 'unknown');
  }
  clearLocalAppData();
  return { authUserDeleted: true, appDataDeleted: true };
}

const deleteOwnedRows = async (userId: string) => {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return false;
  }

  const sessions = await supabase.from('focus_sessions').delete().eq('user_id', userId);
  const profile = await supabase.from('profiles').delete().eq('id', userId);

  if (sessions.error) {
    console.warn('Failed to delete focus sessions', sessions.error.message);
  }
  if (profile.error) {
    console.warn('Failed to delete profile', profile.error.message);
  }

  return !sessions.error && !profile.error;
};

export async function deleteSignedInAccount(options?: {
  confirmCancelSubscription?: boolean;
}): Promise<AccountDeletionResult> {
  if (accountServicesEnabled()) {
    return deleteWithAccountActions(options?.confirmCancelSubscription === true);
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    clearLocalAppData();
    return { authUserDeleted: false, appDataDeleted: true };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    clearLocalAppData();
    await signOutSupabase();
    return {
      authUserDeleted: false,
      appDataDeleted: true,
      error: 'No active session. Local data was cleared.',
    };
  }

  let authUserDeleted = false;

  try {
    const { error: functionError } = await supabase.functions.invoke('delete-account', {
      method: 'POST',
      body: {},
    });
    if (!functionError) {
      authUserDeleted = true;
    } else {
      console.warn('delete-account function failed', functionError.message);
    }
  } catch (error) {
    console.warn('delete-account function threw', error);
  }

  if (!authUserDeleted) {
    const { error: rpcError } = await supabase.rpc('delete_own_account');
    if (!rpcError) {
      authUserDeleted = true;
    } else {
      console.warn('delete_own_account RPC failed', rpcError.message);
    }
  }

  let appDataDeleted = authUserDeleted;
  if (!authUserDeleted) {
    appDataDeleted = await deleteOwnedRows(user.id);
  }

  try {
    await signOutSupabase();
  } catch (error) {
    console.warn('Sign out after deletion skipped', error);
  }
  clearLocalAppData();

  return {
    authUserDeleted,
    appDataDeleted: authUserDeleted || appDataDeleted,
    error: authUserDeleted || appDataDeleted ? undefined : 'Could not delete cloud data from this device.',
  };
}

export function deleteGuestData() {
  clearLocalAppData();
}
