import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<ProtoProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSupabaseProfile = useCallback(async (userId: string) => {
    if (!supabase) return null;
    const { data, error: profErr } = await supabase
      .from('proto_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profErr) {
      if (profErr.code === '42P01' || profErr.message.includes('proto_profiles')) {
        throw new Error(
          'Prototyping database tables are not initialized yet. Run migration 0005_prototyping_logs.sql in Supabase first.',
        );
      }
      throw new Error(profErr.message);
    }

    if (!data) {
      await supabase.auth.signOut();
      throw new Error(
        'Access denied: this account is not registered in TechVue Prototyping (Sales accounts cannot access Prototyping).',
      );
    }

    const prof = data as ProtoProfile;
    if (!prof.is_active) {
      await supabase.auth.signOut();
      throw new Error('Your TechVue Prototyping account has been disabled.');
    }
    return prof;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const prof = await loadSupabaseProfile(session.user.id);
        setProfile(prof);
      } else {
        setProfile(null);
      }
      return;
    }
    const localUserId = localStorage.getItem(LOCAL_SESSION_KEY);
    if (localUserId) {
      const prof = protoService.localGetProfile(localUserId);
      setProfile(prof && prof.is_active ? prof : null);
    } else {
      setProfile(null);
    }
  }, [loadSupabaseProfile]);

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        await refreshProfile();
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Session error');
      } finally {
        if (mounted) setLoading(false);
      }
    }
    init();

    if (isSupabaseConfigured && supabase) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!mounted) return;
        if (session?.user) {
          try {
            const prof = await loadSupabaseProfile(session.user.id);
            if (mounted) setProfile(prof);
          } catch (err) {
            if (mounted) {
              setProfile(null);
              setError(err instanceof Error ? err.message : 'Unauthorized');
            }
          }
        } else {
          setProfile(null);
        }
      });
      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, [loadSupabaseProfile, refreshProfile]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    if (isSupabaseConfigured && supabase) {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authErr) throw new Error(authErr.message);
      if (!data.user) throw new Error('Authentication failed');
      const prof = await loadSupabaseProfile(data.user.id);
      if (!prof) throw new Error('Prototyping profile not found');
      await supabase
        .from('proto_profiles')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', data.user.id);
      setProfile(prof);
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
      await supabase.auth.signOut();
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
