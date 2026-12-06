// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { backend } from '@ahalya/brand/backend';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { storage } from './storage';

// Public values only, kept in packages/brand/src/backend.ts (shared with the landing site).
// Row Level Security in supabase/schema.sql decides what the key can do.
export const supabase = createClient(backend.supabaseUrl, backend.supabaseKey, {
  auth: {
    storage,
    autoRefreshToken: true,
    // Phone app: stay signed in until "Sign out". Website: the sign-in lives only in memory,
    // so reloading or closing the page signs you out (handy on shared computers).
    persistSession: Platform.OS !== 'web',
    detectSessionInUrl: false,
  },
});

let topicSeq = 0;
/**
 * A fresh Realtime channel name for each subscription. supabase-js hands back an existing channel
 * with the same name, and removeChannel() finishes later; so a screen that unmounts and mounts again
 * would get its old, already-subscribed channel, and adding a listener to that throws (blank screen).
 */
export const liveTopic = (name: string) => `${name}-${++topicSeq}`;

// Only refresh the session while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
