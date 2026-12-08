// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A UPI "pay me" deep link (Bharath's request, 2026-12-08): any UPI app (GPay, PhonePe, Paytm…) opens
// it straight to its own Pay screen, filled in with the farm's UPI ID. It's exactly what a printed
// shop QR encodes — nothing of ours sits in the middle, and the app never sees or handles the money.
// Shown as a QR in Account (admins only, components/qr-code.tsx) and sent as a tappable link in the
// "Out for delivery" / "Delivered" WhatsApp messages (lib/whatsapp.ts).

/** A plausible UPI ID ("virtual payment address"): name@bank, e.g. 9535001169@upi. Only checks the
 *  shape (same rule as the database's app_settings_upi_id_check) — not that it exists. */
export function looksLikeUpiId(v: string): boolean {
  return /^[A-Za-z0-9.+_-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,64}$/.test(v.trim());
}

/**
 * A upi://pay link. `amount` in rupees, to the paisa (omit it for a blank "pay what you like" link,
 * e.g. the Account QR for an in-person payment); `ref` makes a link otherwise identical to an earlier
 * one look different (the Account QR has no order of its own to make each showing unique).
 */
export function upiPayLink({ vpa, payee, amount, note, ref }: { vpa: string; payee: string; amount?: number; note?: string; ref?: string }): string {
  const parts = [`pa=${encodeURIComponent(vpa)}`, `pn=${encodeURIComponent(payee)}`, 'cu=INR'];
  if (amount != null) parts.push(`am=${amount.toFixed(2)}`);
  if (note) parts.push(`tn=${encodeURIComponent(note)}`);
  if (ref) parts.push(`tr=${encodeURIComponent(ref)}`);
  return `upi://pay?${parts.join('&')}`;
}

/** A short code with no meaning of its own, so the same QR doesn't look identical each time it's shown. */
export function freshRef(): string {
  return Math.random().toString(36).slice(2, 10).toUpperCase();
}
