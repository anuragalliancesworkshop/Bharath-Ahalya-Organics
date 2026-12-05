// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { defineConfig } from "astro/config";

// Static output — Vercel serves it from its CDN, no server, no cold starts, effectively free forever.
export default defineConfig({
  // TODO: change to the real domain once it's connected in Vercel
  site: "https://ahalyaorganics.vercel.app",
  output: "static",
});
