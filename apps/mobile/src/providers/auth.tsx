// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { registerForPushNotifications } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

interface AuthState {
  /** true until we know whether someone is signed in */
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  /** made an admin (shows the Farm tab); powers work only once they've set a password */
  isAdminAccount: boolean;
  /** full admin: flagged and has set a password */
  isAdmin: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      return;
    }
    // Every column ("*"), so the app still loads on a database without the newer ones (pin code and
    // map link, 2026-12-06): they're simply missing, and the screens leave those fields out.
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    // Deleted on another phone or browser while still signed in here: sign out here too.
    if ((data as Profile | null)?.deleted === 1) {
      await supabase.auth.signOut({ scope: 'local' });
      setProfile(null);
      return;
    }
    setProfile(data as Profile | null);
  }, [userId]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  // Once signed in, make sure this phone can receive push notifications (order status updates,
  // and for admins the daily harvest/delivery summary). Quietly does nothing on web or Expo Go.
  useEffect(() => {
    if (userId) registerForPushNotifications(userId);
  }, [userId]);

  // This device only. The default ('global') would also sign the person out on their other
  // devices, e.g. signing out on the website would log their phone app out.
  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
    setProfile(null);
  }, []);

  const isAdminAccount = !!profile?.is_admin;
  const isAdmin = isAdminAccount && !!profile?.password_set;

  return (
    <AuthContext.Provider value={{ loading, session, profile, isAdminAccount, isAdmin, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
