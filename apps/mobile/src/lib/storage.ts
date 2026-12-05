// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Native: a localStorage backed by SQLite (Expo's recommended store for Supabase sessions).
import 'expo-sqlite/localStorage/install';

export const storage: Storage = globalThis.localStorage;
