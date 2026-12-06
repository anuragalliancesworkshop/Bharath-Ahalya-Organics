// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The Supabase project behind the app (Android and web) and the landing site's contact details.
// The one place to change if the database ever moves: the web app, the landing site and the Android
// build all read it from here, so no hosting settings need updating.
//
// Both values are public by design: the app ships them to every phone and browser, and the
// database's security rules (supabase/schema.sql) decide what they can do.
// Never put the secret / service_role key here, or anywhere in this repo.

export const backend = {
  // Mumbai (ap-south-1), the region closest to the farm and its customers. Moved from Sydney
  // (project fagihltvubqoaigltrbe) on 2026-12-06: each request went from about 1 s to about 0.2 s.
  projectRef: "topqxalgidpzynjwbsyn",
  supabaseUrl: "https://topqxalgidpzynjwbsyn.supabase.co",
  /** Publishable key (Supabase → Project Settings → API Keys). */
  supabaseKey: "sb_publishable_eRmQnHhNDg8HD-rQ6DD0OA_EYGhCPqV",
} as const;
