import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient, signOutSupabase } from '../lib/supabaseClient';
import { clearLocalAppData } from '../lib/localStore';

export type AccountDeletionResult = {
  /** True only when the sign-in account itself is gone. */
  deleted: boolean;
  error?: string;
};

export type AccountDeletionDeps = {
  client: Pick<SupabaseClient, 'auth' | 'functions' | 'rpc'> | null;
  signOut: () => Promise<unknown>;
  clearLocal: () => void;
};

const defaultDeps = (): AccountDeletionDeps => ({
  client: getSupabaseClient(),
  signOut: signOutSupabase,
  clearLocal: clearLocalAppData,
});

const RETRY_MESSAGE =
  'We could not delete your account. Nothing was removed and you are still signed in. Check your connection and try again.';

/**
 * Deletes the signed-in account. The account is reported as deleted only when the server confirms it.
 * On any failure the session and the data on this device stay as they were, so the person can retry.
 */
export async function deleteSignedInAccount(deps: AccountDeletionDeps = defaultDeps()): Promise<AccountDeletionResult> {
  const { client, signOut, clearLocal } = deps;
  if (!client) {
    return { deleted: false, error: RETRY_MESSAGE };
  }

  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();
  if (userError || !user) {
    return { deleted: false, error: 'You are not signed in any more. Sign in again, then retry.' };
  }

  let deleted = false;

  try {
    const { error } = await client.functions.invoke('delete-account', { method: 'POST', body: {} });
    if (!error) {
      deleted = true;
    } else {
      console.warn('delete-account function failed', error.message);
    }
  } catch (error) {
    console.warn('delete-account function threw', error);
  }

  if (!deleted) {
    try {
      const { error } = await client.rpc('delete_own_account');
      if (!error) {
        deleted = true;
      } else {
        console.warn('delete_own_account RPC failed', error.message);
      }
    } catch (error) {
      console.warn('delete_own_account RPC threw', error);
    }
  }

  if (!deleted) {
    return { deleted: false, error: RETRY_MESSAGE };
  }

  try {
    await signOut();
  } catch (error) {
    console.warn('Sign out after deletion skipped', error);
  }
  clearLocal();
  return { deleted: true };
}

export function deleteGuestData() {
  clearLocalAppData();
}
