// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Pin codes, Google Maps links and territories (owner's requests, 2026-12-06). The database checks
// the same rules (supabase/schema.sql: profiles, orders, territories).

import type { Profile, Territory } from './types';

/** "562 160", "562160 " → "562160". null unless it's a 6-digit Indian pin code. */
export function cleanPincode(input: string | null | undefined): string | null {
  const d = (input ?? '').replace(/\D/g, '');
  return /^[1-9]\d{5}$/.test(d) ? d : null;
}

// Google Maps' own addresses only, so a link Bharath taps always opens Google Maps.
const MAPS_LINK = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+\/maps)[/?]\S*$/i;

/**
 * What the customer pasted (Google Maps' "Share → Copy link" often comes with the place's name in
 * front) → the link itself, or null if there's no Google Maps link in it. "" stays "" (no link).
 */
export function mapsLink(input: string): string | null {
  const text = input.trim();
  if (!text) return '';
  const found = text.match(/(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+\/maps)[/?]\S*/i);
  if (!found) return null;
  const url = found[0].replace(/^http:\/\//i, 'https://').replace(/^(?!https:\/\/)/i, 'https://');
  return MAPS_LINK.test(url) && url.length <= 1000 ? url : null;
}

/** A territory's pin codes as typed ("562160, 562108 560") → the list, or null if one isn't 3 to 6 digits. */
export function parsePincodes(input: string): string[] | null {
  const parts = input.split(/[\s,;]+/).filter(Boolean);
  if (parts.some((p) => !/^[1-9]\d{2,5}$/.test(p))) return null;
  return [...new Set(parts)];
}

/**
 * The territory a pin code falls in: the one with the longest pin code it starts with (a full
 * 562160 beats a short 562), or the earlier territory on a tie. null if none.
 */
export function territoryOf(pincode: string | null | undefined, territories: Territory[]): Territory | null {
  if (!pincode) return null;
  let best: Territory | null = null;
  let bestLen = 0;
  for (const t of territories) {
    for (const p of t.pincodes) {
      if (pincode.startsWith(p) && p.length > bestLen) {
        best = t;
        bestLen = p.length;
      }
    }
  }
  return best;
}

/** Everyone, sorted into territories (in their order), then the rest. */
export function byTerritory(people: Profile[], territories: Territory[]) {
  const groups = new Map<number, Profile[]>(territories.map((t) => [t.id, []]));
  const otherPins: Profile[] = [];
  const noPin: Profile[] = [];
  for (const p of people) {
    const t = territoryOf(p.pincode, territories);
    if (t) groups.get(t.id)!.push(p);
    else if (p.pincode) otherPins.push(p);
    else noPin.push(p);
  }
  return { groups, otherPins, noPin };
}
