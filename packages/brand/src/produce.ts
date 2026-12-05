// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Sample produce list — shown on the landing page today, and the seed data
// for the products table when the ordering app (apps/web) is built.
//
// TODO(Bharath): replace with what actually grows on the farm and when.

export type Category = "Vegetables" | "Greens" | "Fruits" | "Grains & Pulses";

export interface Produce {
  id: string;
  name: string;
  emoji: string;
  category: Category;
  season: string;
  note: string;
}

export const categories: Category[] = ["Vegetables", "Greens", "Fruits", "Grains & Pulses"];

export const produce: Produce[] = [
  { id: "tomato", name: "Country Tomatoes", emoji: "🍅", category: "Vegetables", season: "Year-round", note: "Sun-ripened on the vine, not in a truck." },
  { id: "brinjal", name: "Brinjal", emoji: "🍆", category: "Vegetables", season: "Monsoon – Winter", note: "Tender, seed-light, picked young." },
  { id: "chilli", name: "Green Chillies", emoji: "🌶️", category: "Vegetables", season: "Year-round", note: "Proper heat. You've been warned." },
  { id: "carrot", name: "Carrots", emoji: "🥕", category: "Vegetables", season: "Winter", note: "Pulled the morning they're packed." },
  { id: "spinach", name: "Palak", emoji: "🥬", category: "Greens", season: "Winter", note: "Leafy, dark, washed in well water." },
  { id: "methi", name: "Methi", emoji: "🌿", category: "Greens", season: "Winter", note: "Bitter in the best way." },
  { id: "coriander", name: "Coriander", emoji: "🌱", category: "Greens", season: "Year-round", note: "Roots on, so it lasts longer." },
  { id: "banana", name: "Bananas", emoji: "🍌", category: "Fruits", season: "Year-round", note: "Ripened naturally — no carbide, ever." },
  { id: "mango", name: "Mangoes", emoji: "🥭", category: "Fruits", season: "Summer", note: "Worth the whole year of waiting." },
  { id: "coconut", name: "Coconuts", emoji: "🥥", category: "Fruits", season: "Year-round", note: "Tender for drinking, mature for cooking." },
  { id: "ragi", name: "Ragi", emoji: "🌾", category: "Grains & Pulses", season: "Post-harvest", note: "Finger millet, cleaned by hand." },
  { id: "toor", name: "Toor Dal", emoji: "🫘", category: "Grains & Pulses", season: "Post-harvest", note: "Unpolished. Tastes like dal used to." },
];
