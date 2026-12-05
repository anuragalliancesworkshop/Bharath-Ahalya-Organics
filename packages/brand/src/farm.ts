// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Fixed farm facts shared by the landing site and the app.
//
// Contact details (WhatsApp, phone, email, Instagram, location) are NOT here: they live in the
// database (app_settings) so any admin can change them from the app's Farm → Settings.

export const farm = {
  name: "Ahalya Organics",
  tagline: "Farm to Family",
  promise: ["Natural Farming", "Honest Marketing"],

  farmer: {
    name: "Bharath Puttaswamy",
    yearsFarming: 8,
  },

  // The web ordering app (apps/mobile's web build), its own Vercel project.
  // Change this one line if the app moves (e.g. to app.<custom-domain>).
  appUrl: "https://ahalyaorganics-app.vercel.app",
} as const;
