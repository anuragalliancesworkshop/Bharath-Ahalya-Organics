// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The "Meet the farmer" section's people (owner's request, 2026-12-06): Bharath's own number and
// what he grows, then two neighbouring farmers. Website only. The neighbours run their own farms
// and take their own orders; they aren't part of Ahalya Organics or its app, and the site only
// helps them reach people. (The farm's contact details, WhatsApp and the like, are elsewhere: they
// come from the database, see lib/contact.ts.)
//
// Numbers are 10 digits; the site shows them as "+91 98765 43210" and dials "tel:+919876543210".
// Write only what the farmers told us: no made-up stories or crops.

export interface Crop {
  name: string;
  emoji: string;
}

export interface Farmer {
  name: string;
  phone: string;
  /** a few words for the closed card, e.g. "Bananas, coconuts and more" */
  short: string;
  /** a line or two about them, shown when the card is opened */
  about: string;
  grows: Crop[];
}

export const bharath: Pick<Farmer, "name" | "phone" | "grows"> = {
  name: "Bharath",
  phone: "8431816924",
  grows: [
    { emoji: "🧅", name: "Small (naati) onions" },
    { emoji: "🍄", name: "Mushrooms" },
  ],
};

/** In this order on the site: Prakash first, then Shashikumar. */
export const neighbours: Farmer[] = [
  {
    name: "Prakash",
    phone: "9845947010",
    short: "Bananas, coconuts and more",
    about:
      "Prakash farms close to Bharath and grows bananas and coconuts, along with banana stem and flower, tender coconut, kopra and wood apple. Grown without chemicals and sold straight to families, with no middleman.",
    grows: [
      { emoji: "🍌", name: "Banana (pachbale)" },
      { emoji: "🥥", name: "Coconut" },
      { emoji: "🥥", name: "Kopra" },
      { emoji: "🥥", name: "Tender coconut" },
      { emoji: "🎋", name: "Banana stem" },
      { emoji: "🌺", name: "Banana flower" },
      { emoji: "🌰", name: "Wood apple" },
    ],
  },
  {
    name: "Shashikumar",
    phone: "9741700662",
    short: "Coconuts and papaya",
    about:
      "Shashikumar farms close to Bharath and grows coconuts and papaya. Grown without chemicals and sold straight to families, with no middleman.",
    // The owner's list also had "Coco": left out until it's confirmed what that is.
    grows: [
      { emoji: "🥥", name: "Coconut" },
      { emoji: "🍈", name: "Papaya" },
    ],
  },
];

/** "8431816924" → "+91 84318 16924" */
export const showPhone = (ten: string) => `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
/** "8431816924" → "tel:+918431816924" */
export const telLink = (ten: string) => `tel:+91${ten}`;
