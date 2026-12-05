// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Single source of truth for farm facts. The landing site, web app and mobile app
// all read from here — change a number once, it updates everywhere.
//
// TODO(Bharath): fill in every value marked TODO before going live.

export const farm = {
  name: "Ahalya Organics",
  tagline: "Farm to Family",
  promise: ["Natural Farming", "Honest Marketing"],

  farmer: {
    name: "Bharath Puttaswamy",
    yearsFarming: 8,
  },

  // TODO: village / taluk / district, e.g. "Hosahalli, Mandya, Karnataka"
  location: "Karnataka, India",

  // The web ordering app (apps/mobile's web build), its own Vercel project.
  // Change this one line if the app moves (e.g. to app.<custom-domain>).
  appUrl: "https://ahalyaorganics-app.vercel.app",

  contact: {
    // TODO: real WhatsApp number in international format, digits only (91 + 10 digits)
    whatsapp: "919999999999",
    // TODO: real phone number for tel: links
    phone: "+91 99999 99999",
    // TODO: real email, or leave empty to hide
    email: "hello@ahalyaorganics.in",
    // TODO: Instagram handle without @, or leave empty to hide
    instagram: "ahalyaorganics",
  },
} as const;

export function whatsappLink(message = "Hi Bharath! I'd like to order from Ahalya Organics.") {
  return `https://wa.me/${farm.contact.whatsapp}?text=${encodeURIComponent(message)}`;
}
