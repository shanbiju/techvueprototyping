import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { protoService } from '@/services/protoService';
import type { ProtoProfile } from '@/types/domain';

const LOCAL_SESSION_KEY = 'techvue-prototyping-local-session';

interface AuthContextValue {
  profile: ProtoProfile | null;
  loading: boolean;
  isLocalPreview: boolean;
  error: string | null;
  /** Signed in, but the profile could not be loaded (usually no network). */
  needsRetry: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** The account itself was refused, as opposed to the server being unreachable. */
class AccessDeniedError extends Error {}

function friendlyMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  if (/failed to fetch|networkerror|load failed|took too long/i.test(err.message)) {
    return 'Cannot reach the TechVue server. Check your internet connection and try again.';
  }
  return err.message;
}

async function loadSupabaseProfile(userId: string): Promise<ProtoProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('proto_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    if (error.code === '42P01') {
      throw new Error(
        'Prototyping database tables are not initialized yet. Run migration 0005_prototyping_logs.sql in Supabase first.',
      );
    }
    throw new Error(error.message);
  }

  if (!data) {
    await supabase.auth.signOut();
    throw new AccessDeniedError(
      'Access denied: this account is not registered in TechVue Prototyping (Sales accounts cannot access Prototyping).',
    );
  }

  const prof = data as ProtoProfile;
  if (!prof.is_active) {
    await supabase.auth.signOut();
    throw new AccessDeniedError('Your TechVue Prototyping account has been disabled.');
  }
  return prof;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<ProtoProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsRetry, setNeedsRetry] = useState(false);
  const mounted = useRef(true);

  const applySession = useCallback(async (userId: string) => {
    try {
      const prof = await loadSupabaseProfile(userId);
      if (!mounted.current) return;
      setProfile(prof);
      setError(null);
      setNeedsRetry(false);
    } catch (err) {
      if (!mounted.current) return;
      setError(friendlyMessage(err, 'Session error'));
      if (err instanceof AccessDeniedError) {
        setProfile(null);
        setNeedsRetry(false);
      } else {
        // A network fault must not sign anyone out: keep the profile we already have
        setNeedsRetry(true);
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        await applySession(session.user.id);
      } else {
        setProfile(null);
        setNeedsRetry(false);
      }
      return;
    }
    const localUserId = localStorage.getItem(LOCAL_SESSION_KEY);
    const prof = localUserId ? protoService.localGetProfile(localUserId) : null;
    setProfile(prof?.is_active ? prof : null);
  }, [applySession]);

  useEffect(() => {
    mounted.current = true;
    refreshProfile()
      .catch((err) => setError(friendlyMessage(err, 'Session error')))
      .finally(() => {
        if (mounted.current) setLoading(false);
      });

    // Recover by itself once the connection is back
    const onOnline = () => void refreshProfile().catch(() => undefined);
    window.addEventListener('online', onOnline);

    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setNeedsRetry(false);
      } else if (event === 'SIGNED_IN' && session?.user) {
        const userId = session.user.id;
        // supabase-js holds its auth lock during this callback, so querying the database
        // here directly would deadlock every later request. Defer it.
        setTimeout(() => void applySession(userId), 0);
      }
    }).data.subscription;

    return () => {
      mounted.current = false;
      window.removeEventListener('online', onOnline);
      subscription?.unsubscribe();
    };
  }, [applySession, refreshProfile]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error: authErr } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (authErr) throw new Error(authErr.message);
        const prof = await loadSupabaseProfile(data.user.id);
        if (!prof) throw new Error('Prototyping profile not found');
        setProfile(prof);
        setNeedsRetry(false);
        // Informational only, so a failure here must not block the sign-in
        void supabase
          .from('proto_profiles')
          .update({ last_login_at: new Date().toISOString() })
          .eq('id', data.user.id)
          .then(() => undefined);
      } catch (err) {
        throw new Error(friendlyMessage(err, 'Unable to sign in'));
      }
      return;
    }

    const prof = protoService.localAuthenticate(email, password);
    if (!prof) {
      throw new Error('Invalid credentials or disabled Prototyping account');
    }
    localStorage.setItem(LOCAL_SESSION_KEY, prof.id);
    setProfile(prof);
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) {
      // "local" also works offline and leaves the user's other devices signed in
      await supabase.auth.signOut({ scope: 'local' });
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    }
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        isLocalPreview: !isSupabaseConfigured,
        error,
        needsRetry,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
