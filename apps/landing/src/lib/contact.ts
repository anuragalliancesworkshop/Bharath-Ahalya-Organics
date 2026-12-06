// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The farm's contact details, read from the database (app_settings) when the site is built.
// Admins change them in the app (Farm → Settings); the site shows the change after its next deploy.
// If they can't be read, the build fails on purpose, so Vercel keeps the last good version live
// instead of publishing a site with missing or wrong numbers.

import { backend } from "@ahalya/brand/backend";

// Shared with the app: packages/brand/src/backend.ts. The key is public by design (the app ships
// it too); the database's security rules decide what it can do.
const SUPABASE_URL = backend.supabaseUrl;
const SUPABASE_KEY = backend.supabaseKey;

export interface Contact {
  /** digits with country code, for wa.me links, e.g. 919876543210 */
  whatsapp: string;
  /** as shown on the site, e.g. +91 98765 43210 */
  phone: string;
  email: string;
  /** handle without @ */
  instagram: string;
  /** the YouTube channel's full link, or "" */
  youtube: string;
  location: string;
  /** where the produce is grown, e.g. "Sogalapalya", or "" */
  harvestPlace: string;
  /** a Google Maps link to it (https://), or "" */
  harvestMap: string;
}

/** A handle ("ahalyaorganics") → its channel link; a full link stays as it is. */
function youtubeUrl(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://www.youtube.com/@${v.replace(/^@/, "")}`;
}

async function loadContact(): Promise<Contact> {
  // Every column ("*"), so a column the database doesn't have yet (youtube, added 2026-12-06) just
  // comes back missing instead of failing the build.
  const res = await fetch(`${SUPABASE_URL}/rest/v1/app_settings?id=eq.1&select=*`, {
    headers: { apikey: SUPABASE_KEY },
  });
  if (!res.ok) {
    throw new Error(`Couldn't read contact details from Supabase (HTTP ${res.status}): ${await res.text()}`);
  }
  const [row] = (await res.json()) as Record<string, string | null>[];
  if (!row?.whatsapp_number || !row?.contact_phone) {
    throw new Error("Contact details are missing: set the WhatsApp and phone numbers in the app (Farm → Settings), then redeploy.");
  }
  return {
    whatsapp: row.whatsapp_number,
    phone: row.contact_phone,
    email: row.contact_email ?? "",
    instagram: (row.instagram ?? "").replace(/^@/, ""),
    youtube: youtubeUrl(row.youtube),
    location: row.location ?? "",
    harvestPlace: (row.harvest_place ?? "").trim(),
    // Only a web link goes on the page (the database also insists on https://).
    harvestMap: /^https:\/\//i.test(row.harvest_map_url ?? "") ? row.harvest_map_url! : "",
  };
}

export const contact = await loadContact();
