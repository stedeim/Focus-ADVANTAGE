import { useEffect, useState } from 'react';
import type { AuthChangeEvent, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured, signOutSupabase } from '../lib/supabaseClient';

export function useSupabaseSession() {
  const [ready, setReady] = useState(!isSupabaseConfigured());
  const [user, setUser] = useState<User | null>(null);
  const [authEvent, setAuthEvent] = useState<AuthChangeEvent | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setReady(true);
      return;
    }

    let cancelled = false;

    // getSession is an initial restore, not a sign-out. A null session
    // here (expired access token, offline, or 5xx on refresh) must not
    // be reported as SIGNED_OUT; the refresh token may still be stored.
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled) {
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
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!cancelled) {
        setAuthEvent(event);
        setUser(session?.user ?? null);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  return {
    ready,
    user,
    authEvent,
    configured: isSupabaseConfigured(),
    signOut: signOutSupabase,
  };
}
