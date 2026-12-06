// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { storage } from './storage';

// Public values only (see apps/mobile/.env). Row Level Security in supabase/schema.sql
// decides what this key can do.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY in apps/mobile/.env');
}

export const supabase = createClient(url, key, {
  auth: {
    storage,
    autoRefreshToken: true,
    // Phone app: stay signed in until "Sign out". Website: the sign-in lives only in memory,
    // so reloading or closing the page signs you out (handy on shared computers).
    persistSession: Platform.OS !== 'web',
    detectSessionInUrl: false,
  },
});

// Only refresh the session while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
