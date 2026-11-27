import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { getSupabaseClient, signOutSupabase } from '../lib/supabaseClient';

export function useSupabaseSession(supabase = getSupabaseClient()) {
  const [ready, setReady] = useState(!supabase);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }

    let cancelled = false;
    let authChanged = false;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled && !authChanged) {
          setUser(data.session?.user ?? null);
        }
      })
      .catch((error) => {
        console.warn('Failed to restore session', error);
      })
      .finally(() => {
        if (!cancelled) {
          setReady(true);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      authChanged = true;
      if (!cancelled) {
        setUser(session?.user ?? null);
        setReady(true);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [supabase]);

  return {
    ready,
    user,
    configured: Boolean(supabase),
    signOut: () => signOutSupabase(supabase),
  };
}
