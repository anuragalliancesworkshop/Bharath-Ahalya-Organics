# Ahalya Organics: rules for working in this repo

Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

## Hard rules

1. **Free only.** Never create, enable, upgrade or use anything paid: Supabase plan upgrades or add-ons, paid email or SMS providers, Vercel Pro, paid EAS builds, Google Cloud billing, or any metered API. If an action might cost money, stop and ask Anurag first.
2. **Don't change the landing site** (`apps/landing`) unless explicitly asked. It's live on Vercel and deploys from `main`, so anything pushed there goes live.
3. **Credit on every file.** New source files start with:
   ```
   // Ahalya Organics · Farm to Family
   // Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in
   ```
   The visible "Designed, developed & maintained by…" credit appears **only on the landing site**, never in the app (mobile or web): no credit line, name or link on any app screen.

## Decisions already made

- No payments in any app. Customers pay Bharath on delivery; he confirms the final amount after weighing.
- Order flow: **Place order** saves the order in Supabase with status `placed` ("Awaiting confirmation"). Bharath accepts it in the app's Farm tab; only then does the customer get a **Chat with Bharath** button with the order typed out. Status updates reach both sides live (Supabase Realtime).
  - The button is the app's own dark green with the WhatsApp logo, and says just "Chat with Bharath" (Bharath's request, 2026-12-07: the WhatsApp green looked out of place, and the logo already says it's WhatsApp).
- **Partial delivery, in the same order** (Bharath's request, 2026-12-07). While an order is being harvested, Farm → Orders shows each item with − / +: − keeps one step of it (250 g, a bunch…) for a later delivery, + brings it back. A whole item can be kept back.
  - The customer sees it straight away on their order: "Coming today" and "Coming later" (or "Coming on Tue 9 Dec" for a chosen later date). The WhatsApp message uses the same parts.
  - **Mark delivered** with something kept back makes it **Partly delivered**, a new status: "Delivered" and "Coming later" on the order, still the same order number. Then **Harvest the rest** starts the next round, which can be split again. **Close** (two taps) ends it without the rest, which then shows as "Not delivered". A partly delivered order can't be cancelled.
  - Stored on each item in `orders.items`: `later` (kept back from this delivery), `done` (delivered already), and `actual` (the real weighed amount, see below); `qty` stays what was ordered. The database's `orders_before_update` checks every change: only `later` and `actual` can change while harvesting, in whole steps for `later`, never more than what's still to come; a delivery can't go out empty. It also works out `done` and the partly delivered status itself. Code: `lib/partial.ts`, `components/harvest-editor.tsx`.
  - The Farm card shows a price estimate for each part ("This delivery ≈ ₹…"), for collecting payment.
- **Weighing, and three kinds of produce** (Bharath's request, 2026-12-08; the owner chose the options). Code: `lib/pricing.ts`.
  - Every product is **solo** (one big piece: Papaya, Coconut, Banana Stem, Banana Flower), **group** (many at a time: Banana, Wood Apple, Naati Onions, Mushroom, Kopra) or **leaf** (greens: Curry Leaves). `products.kind`; set from the names once, then admins change it in Farm → Products.
  - **Everything but greens is sold by weight, never by the piece** (owner's request, 2026-12-08 afternoon: "I don't want it piece wise, I want it gram wise only"; it replaced that morning's pieces priced by the kilo, whose weight-of-one-piece columns are dropped). Customers pick 250 g at a time; solo and group products can only be kg or g (`products_sold_by_weight` in the database; Edit product offers only those). Greens (leaf) can be sold any way and are never weighed.
  - While harvesting, every solo and group item has an **Actual** box (kg; "455" or "3751" are read as grams). Greens never do. A weight under half or over double what's expected says "please check".
  - **The bill shows a range until it's weighed**: ± `app_settings.weigh_margin` (owner's choice: 10 % for everything; Farm → Settings → Weighing). Then "Your amount may vary from ₹… to ₹…. Bharath will weigh your produce at harvest and update this bill as per the weight." Once weighed, the line is exact. Ranges are in whole rupees (down and up), so lines add up to the total. What wasn't delivered when an order was closed isn't charged.
  - Each order item keeps how it's weighed from when it was placed (`kind`, `vary`, copied by `orders_before_insert`), so changing a setting never changes a placed order. Orders from before have none: their kg items count as ±10 %. An item an order has by the piece (placed while Papaya, Wood Apple and Coconut were sold by the piece, e.g. #51–#53) stays priced each, with no Actual box.
  - On a split order, each delivery's weight moves to `done_actual` / `done_weighed` when it's delivered (`orders_before_update`), so the next delivery starts unweighed and the bill keeps both. − / + on an item clears its typed weight (it was for a different amount).
  - Prices are Bharath's to set; Claude doesn't make them up. Papaya, Wood Apple and Coconut went back to the kilo at the prices they had (₹34, ₹42 and ₹57 per kg, as before the morning's switch to pieces).
  - **What was chosen stays next to what was weighed** (owner's request, 2026-12-08). On order cards, a weighed item shows the weight it came to, with "You chose 500 g" under it ("500 g of your 1 kg" for one delivery of a split order).
    - The Bill: **You chose** (each item as chosen and its price), then **Actual, after weighing** once anything is weighed (every item; weighed ones at their weight, with "You chose …" and their + / −; the rest "Not weighed yet"). A split order shows its deliveries there instead. Then the sum: You chose, Weighing + / − ("Weighed so far" while some isn't weighed), Not delivered −, Delivery, TOTAL. Once nothing is left to weigh, the rows add up to the total to the paisa (`billSum` in `lib/pricing.ts`). The whole bill scrolls, with Close fixed below.
- **Contact details are never hard-coded.** The WhatsApp number, phone, email, location, Instagram handle and YouTube channel live in the database's single `app_settings` row. Any admin edits them in the app's Farm → Settings.
  - Both the app and the landing site read that row with `select=*`, so a column that isn't on the live database yet (like `youtube`, see Status) is simply missing, never an error. The app's YouTube field appears only once the column exists.
  - The app reads them live.
  - The landing site reads them when it's built (`apps/landing/src/lib/contact.ts`), so it shows a change only after its next deploy. If they can't be read, its build fails on purpose and Vercel keeps the last good version live.
  - `packages/brand/src/farm.ts` holds only fixed facts: name, farmer, and `appUrl`, the web app address that the landing site's **Order Now** buttons link to.
- **The farmer is just "Bharath"** everywhere (site, app, docs): the owner asked on 2026-12-06 to drop the surname.
- **The landing site's produce list is the app's list** (owner's request, 2026-12-06): `apps/landing/src/lib/products.ts` reads `products` and `categories` when the site is built, the same way as the contact details (a failed read fails the build). It shows no prices or stock, since the site is only rebuilt now and then. The hero's "Vegetables, fruits, greens and dry goods…" sentence is built from the same categories.
- **Logo:** the vector redraw in `packages/brand/logo` is the source of truth (the original picture was blurry when zoomed; see the README there). The website's nav and footer use `ahalya-logo-round.svg`. The app's icon, adaptive icon, splash, sign-in logo and web favicon, and the website's share picture (`og-image.jpeg`), are PNG/JPEG exports of it.
- Hosting: two Vercel projects, both built from this repo's `main` branch.
  - The landing site's project (root directory `apps/landing`) serves https://ahalyaorganics.vercel.app.
  - `ahalyaorganics-app` (root directory `apps/mobile`, build settings in `apps/mobile/vercel.json`) serves the web app at https://ahalyaorganics-app.vercel.app.
  - There's no custom domain. A real subdomain like `app.<domain>` needs a bought domain, which costs money (rule 1).
- Backend: Supabase project **`topqxalgidpzynjwbsyn`** ("Ahalya Organics Mumbai"), free plan, region **Mumbai (`ap-south-1`)**.
  - Its URL and publishable key live in **`packages/brand/src/backend.ts`**, the one place the app, its Android build, the landing site and the e2e test read them from. No `.env` and no Vercel environment variables are involved.
  - It replaced the Sydney project `fagihltvubqoaigltrbe` on 2026-12-06, because every request to Sydney took about 1 s from India (see Status).
  - The schema is in `supabase/schema.sql`, which can safely be run again, and the auth settings are in `supabase/config.jsonc` (`config push`). Test schema changes locally before asking for them to be run (see "Testing the schema" below).
- **Login is by mobile number only:** no email, no password for customers, no SMS/OTP (SMS costs money, rule 1). No Google sign-in.
  - One screen: enter the number. If it has an account, the customer is signed straight in. If not, they enter a name to create the account.
  - Under the hood, each number is a Supabase email account `<10 digits>@phone.ahalyaorganics.app` with a password derived from the number (`lib/phoneAuth.ts`). The `login_kind` database function tells the screen which case it is.
  - Supabase → Authentication → Email must stay **enabled** with **Confirm email off**, or sign-in breaks.
  - Trade-off, accepted by the owner: anyone who knows a customer's number can sign in as them.
- **Sessions:** the phone app stays signed in until **Sign out**. The web app keeps the session in memory only, so a reload signs you out (`persistSession` in `lib/supabase.ts`).
- **Admins** (the owner chose 3 farmer accounts): mobile number **plus a password of their own**.
  - Admin powers need both `profiles.is_admin` and `profiles.password_set`; `is_admin()` checks both.
  - A newly made admin sees the Farm tab, which first asks them to set a password.
  - Only admins can have a password (a database trigger blocks it for anyone else). Removing an admin clears their password, which is also how to reset a forgotten one: remove them, then add them again.
  - The first admin is made in SQL; after that, admins add and remove each other in Farm → Settings → Admins.
- **Prices show only on the shop's product lists** (and the ⓘ info). Cart, checkout, My orders and the WhatsApp message show quantities only (owner's request).
  - The Farm tab's order cards do show prices and the estimate, for the farm's own use.
  - The delivery fee is shown at checkout.
- **Shop home** is category tiles ("All" first), with no page heading, then **"Everything we have"**: every product with its price (owner's request, 2026-12-06). On a laptop the tiles share one row across the full width and products go two to a row. On a phone (owner's request, 2026-12-06), "All" is one big dark tile across the screen, with the categories' emojis peeking at its top right, and the other categories go two to a row below it. Categories live in the `categories` table, and admins manage them in Farm → Categories. A category with no products is hidden from customers.
- **Delivery fees** live in the `delivery_zones` table: each area has `fee` (the usual delivery) and `scheduled_fee` (when the customer picks the date & time). Admins edit both per area in Farm → Settings → Delivery. Values from the owner (latest rule, 2026-12-06):
  - Channapatna and Ramanagara: free; **₹25 with a chosen date & time**.
  - Bangalore: ₹200; ₹300 with a chosen date & time.
  - `deliveryFee` in `lib/delivery.ts` picks one of the two; `orders_before_insert` does the same when the order is saved.
  - `app_settings.scheduled_delivery_fee` (one date-and-time fee for every paying area, with free areas staying free) is the earlier rule and is **no longer used**. It's kept only so the app version that's live until the next push still loads, and can be dropped after that.
  - The owner asked that the UI never say "always free" or similar.
  - The database computes the fee and rebuilds every order's items and prices from `products` (`orders_before_insert`); nothing money-related is trusted from the app.
- **Checkout** (owner's request, 2026-12-06): the customer must pick both a delivery area and "When" (usual delivery or a date & time). Nothing is preselected, and Place order refuses until both are picked. The area tiles are all the same size, and show each area's fee for the "When" picked (the usual fee until "Choose a date & time" is picked). The fee reads "₹0" for a free area (and before an area is picked), never a dash.
- **Quantity steps are fixed by unit** (owner's rule, 2026-12-06): 250 g at a time for anything sold by the kilo (250 g, 500 g, 750 g, 1 kg, 1.25 kg…), whole bunches (never half), one at a time for dozens, pieces and packs.
  - `UNIT_STEP` in `apps/mobile/src/lib/types.ts`; the database has the same table (`unit_step`) and rejects orders that aren't in whole steps.
  - Admins no longer set a step per product. `products.step` is kept equal to the unit's step.
  - Quantities under 1 kg read as grams everywhere ("750 g").
  - **A product can have a minimum** (`products.min_qty`, in whole steps; Edit product → Minimum order). **Papaya: 1 kg** (owner's rule, 2026-12-08: one papaya is never 250 or 500 g). The first Add puts the minimum in the cart (1 kg), + adds 250 g (1.25, 1.5…), − under the minimum takes it out. The shop says "Minimum 1 kg" under the price. The database refuses orders under it ("Papaya starts at 1 kg") and minimums that aren't whole steps (`products_min_qty_steps`). Code: `lib/quantity.ts` (the shop's cart and Farm → Users → Create account).
- **Light by default, whatever the phone's setting** (owner's request, 2026-12-06): the phone's dark mode never darkens the app or the websites.
  - Web app: `apps/mobile/public/index.html` (Expo's page template, plus `color-scheme: only light`).
  - Landing site: the same in `Base.astro` and `global.css`.
  - Android: `userInterfaceStyle: light` in `app.json`, plus `plugins/with-light-only.js` against phones that force dark mode on apps.
  - **App: the customer's own Dark mode switch** (owner's request, 2026-12-06): a sun / moon switch at the top right of the Account tab, remembered on the device. How it works, and the rule for new screens (`themed()` instead of `StyleSheet.create`): `apps/mobile/README.md` → "Dark mode".
  - **Landing site: a designed night view, for Samsung Internet and Mi Browser only** (owner's request, 2026-12-06, after a screenshot of Samsung's forced dark mode). Chrome, Edge, Firefox and Safari respect `only light`; those two browsers darken every page anyway. So for them, while the phone is in dark mode, `Base.astro`'s first script marks the page `data-night` and `styles/night.css` repaints it: deep greens, the sun becomes a moon (in the hero, smaller and up in the top-right sky, clear of the headline), stars, lit windows, fireflies. Samsung leaves an already-dark page alone. Sources: Chrome's auto dark theme (developer.chrome.com/blog/auto-dark-theme), Samsung's dark mode post (developer.samsung.com/internet/blog/en/2020/12/15/dark-mode-in-samsung-internet).
- **Account tab:** the mobile number is the account's ID. It's shown in a "Your ID" card, not above the title (owner's request, 2026-12-06).
- **Neighbouring farmers (landing site only, owner's requests 2026-12-06):** after Bharath's quote, the farmer section has a short intro, then a tile each for **Prakash** (dark green, left) and **Shashikumar** (cream, right), styled like the app's category tiles.
  - A tile shows only the name and "Neighbouring farmer", never crops. Tapping it opens a card (a `<dialog>`, a bottom sheet on phones) with a few lines, their crops and a Call button with their number.
  - The data is in `apps/landing/src/data/farmers.ts`. It's an exception to "contact details live in `app_settings`": these are the farmers' own numbers, which the owner asked to show on the site.
  - The neighbours are not part of Ahalya Organics; the site says so and only helps them reach people. They're not in the app.
  - Shashikumar's list also said "Coco": left out until the owner confirms what it is.
- **Bharath's own number (8431816924) is on the landing site only as the footer's "WhatsApp Bharath" and "Call Bharath" buttons**, which open WhatsApp or the phone's dialler. The number itself is never shown (owner's request, 2026-12-06). It's also in `farmers.ts`.
  - **Every WhatsApp and call link goes to Bharath's number** (owner's request, 2026-12-07). `app_settings.whatsapp_number` and `contact_phone` now hold 8431816924 (updated on the live database on 2026-12-07 with the owner's explicit OK; previously 9535001169).
  - **The owner's personal testing number must never appear anywhere** (owner's request, 2026-12-07): not in the app, the websites, `app_settings`, code, tests or docs. Test data uses 9000000xxx numbers; format examples use 9876543210. It was removed from a code comment and the schema test that day; the live database had no copy of it.
- **No ordering on WhatsApp from the landing site** (owner, 2026-12-06): no "Order on WhatsApp" button, and the produce tiles are for show only (no link, no "Ask availability"). Orders go through the app (the **Order now** buttons in the nav, the hero and the app section). What Bharath grows himself (naati onions, mushrooms) is in the app's product list, not written on the site.
- **Landing site, other owner's choices (2026-12-06):**
  - The farmer picture is a cute little kid (about four: big round face, black hair with a side fringe and nothing standing up, mustard T-shirt, green dungarees, brown shoes) waving from the fields with a small basket. Third version (2026-12-06): the owner asked for "normal Indian" wheatish skin, not bright colours, and real hands: the waving hand has four fingers and a thumb, the basket hand is a closed fist. The owner found the first kid ugly.
  - The hero has an **Order now** button (to the web app) next to "Meet the farmer", and above it on a phone. The nav's Order Now stays at the top right.
  - The app section says the Android app is built (no "coming soon"); the phone picture stays.
  - The footer has no "Channapatna, Karnataka". It has a row of Gmail, Instagram and YouTube logos in their own colours, in that order, each shown once it's set in `app_settings`.
- **Products:** admins add, edit and delete them in Farm → Products. Products now show Bharath's real photos (uploaded to Supabase Storage bucket `product-photos`; `products.photo_url` holds the public URL). The emoji is the fallback when no photo is set. Admin photo upload from the app is not yet implemented; to add or replace a photo, upload to the `product-photos` bucket via CLI and update `photo_url` in the DB (changing live: only with the owner's OK).
    - Upload a small copy (320 px wide JPEG, quality about 80; `sharp` is in the root `node_modules`), not the camera original: the shop loads every photo on mobile data. The shop's photos are in `product-photos/small/<name>-320.jpg`.
    - Upload command (run it from the folder that holds the file: the CLI reads a `C:\…` path as a web address): `npx --prefix "<repo>" supabase storage cp <file name> ss:///product-photos/small/<file name> --experimental --yes --remote=topqxalgidpzynjwbsyn --workdir "<repo>" --content-type image/jpeg --cache-control "max-age=604800"`. It needs `--experimental`, and `--yes` because it changes live.
  - **Shown in the shop** (owner's request, 2026-12-06): besides "in stock", each product has a switch to hide it, e.g. a fruit out of season until next year. `products.shown`: the database's read rule gives hidden products to admins only, so they vanish from the app and the website (after its next deploy), and it refuses orders for them. Out of stock = greyed out; hidden = not there at all.
  - **The ⓘ is exactly three bullet points, never a paragraph** (owner's rule, 2026-12-06): `products.points`, a text array that the database insists has 3 non-blank points of at most 140 characters each. Admins edit them as Point 1 / 2 / 3. Claude wrote the starter points for the 10 products (from what they are); Bharath should check them. `products.description` is no longer used.
- **Harvest place on Google Maps** (owner's link, 2026-12-06): https://maps.app.goo.gl/RJaq5qXMZ8BmVdaw6 (Sogalapalya), in `app_settings.harvest_map_url` (https:// only), editable in Farm → Settings. The ⓘ's "Grown and harvested at Sogalapalya" opens it, and the landing site's farmer section shows a "See it on Google Maps" card (plus `hasMap` in its search-engine data).
- **Pin code for every customer** (Bharath's request, 2026-12-07): a separate 6-digit Pin code box at sign-up, in Account, at checkout and in Farm → Users → Create account, which refuse to go on without it. Kept in `profiles.pincode` and, per order, in `orders.pincode`.
  - **It must start with 56** (owner's rule, 2026-12-07: Bangalore to Channapatna). Every pin code box starts with "56" filled in, and the customer types the last four digits; typing the whole pin code after the 56 ("56562160") still gives 562160 (`cleanPincode` in `lib/location.ts`).
  - The database checks the format (`^56[0-9]{4}$` on `profiles` and `orders`; sign-up drops anything else) and leaves the column optional: accounts made before pin codes have none yet, and a deleted account has none. When the 56 rule went live, every saved pin code (6 accounts, 17 orders) already started with 56.
- **The customer's home on Google Maps** (same request): in Account a customer can paste a Google Maps link to their home pin. It's optional, and kept in `profiles.location_url`.
  - The app picks the link out of whatever is pasted. The database accepts only https Google Maps links (maps.app.goo.gl, goo.gl/maps, google.…/maps, maps.google.…), at most 1000 characters.
  - Each order copies it from the profile when it's placed (never from the app).
  - The Farm tab shows only a location button that opens Google Maps, never the link. The app never reads the phone's location.
- **Deleting an account switches it off** (owner's rule, 2026-12-07; chosen over "switch off, keep everything", since Google Play doesn't count a switched-off account as deleted): `profiles.deleted`, 0 = in use, 1 = deleted. Only the database sets it.
  - **Delete my account** (`delete_my_account`) sets 1 and erases everything but the mobile number: name, address, area, pin code, map link, what was given at sign-up, admin rights, the password and every order. The app then signs out on every device; a device still signed in signs out when it next loads the account, and the database refuses orders from a deleted account.
  - **Coming back:** with no password, the number can't sign in. `login_kind` says 'new', so the sign-in screen asks for a name and pin code as for a new number, and `restore_account` brings back the same account (0), empty, before signing in. Farm → Users → Create account does the same for someone who comes back in person.
  - Farm → Users leaves deleted accounts out, and they can't be made admins.
  - The privacy policy and the public Delete-your-account page (both linked from Google Play) say exactly this: details and orders erased, only the number kept, marked deleted, so they can come back. Change both if this rule changes.
- **Farm → Users** (same request), next to Orders, Products and Categories. Two parts:
  - **Territories:** every account, grouped by pin code.
    - Territories live in the `territories` table (name, pin codes, order), which only admins can read or change. Admins add, edit and delete them there.
    - It was seeded, in this order, with Sogalapalya (562138, the harvest point), Channapatna (562160, 562108), Ramanagara (562159, 562109) and Bangalore (560, meaning every 560xxx pin).
    - A pin entry has 3 to 6 digits; the longest match wins. Accounts whose pin isn't in any territory, or that have no pin yet, are under "Not in a territory".
    - Each person shows name, address and pin, a call button and, if they added one, the location button.
    - Pin sources: villageinfo.in/pincode/562138 (Sogala; the same pin covers nearby villages such as Honganur, Akkur and Neralur), /562160, /562159, /562109, and getswipe.in/pincode/562108.
  - **Create account,** for someone Bharath meets in person (a neighbour on a delivery round): name, mobile number and pin code, plus an optional "What do they want?".
    - "What do they want?" is a compact list of every product, by category, with −/+ buttons, and a delivery area.
    - It makes a real account, the same as signing up with that number in the app. They later sign in with the number alone and add their address.
    - If products are picked, it places their order as them (usual delivery, the chosen area; the database checks and prices it like any order) and accepts it, so it's in Orders straight away. That's the only way to record "what they want", since the cart lives on the customer's own device.
    - A number that already has an account is refused: that customer signs in and orders in the app.
    - How it works: `lib/farmAccounts.ts` signs the new customer up on a second Supabase client that never saves its session, so the admin stays signed in. It uses the publishable key only.
- Mobile app: Expo (React Native) in `apps/mobile` → Google Play. The same code runs on the web (`npm run app:web`).

## Status (as of 2026-12-08)

- **Gram-wise only, Papaya from 1 kg (2026-12-08 afternoon, owner's request): pushed by the owner (about 1:35 pm), and the database change is live** (`schema.sql` re-run on Mumbai at about 1:40 pm with the owner's explicit OK: "Go ahead and update whatever you want in the database"; no errors). See Decisions (weighing; quantity steps).
  - What `schema.sql` did on live: dropped `products.piece_min_g` / `piece_max_g` and their rule (never set on any product); put Papaya, Wood Apple and Coconut ("piece" since that morning) back on the kilo at ₹34, ₹42 and ₹57, Papaya with a 1 kg minimum; added `products_sold_by_weight` (solo and group: kg or g only) and `products_min_qty_steps`; and made `orders_before_insert` refuse less than a product's minimum (it only ever checked steps; the minimum was the app's alone) and stop pricing pieces by the kilo. Read back after the run: every product but Curry Leaves (bunch) on kg in 0.25 steps, Papaya's minimum 1 and no other, both rules there, the piece columns gone.
  - The app: no piece-weight fields or notes anywhere; Edit product puts Kind first and offers kg / g only for Solo and Group (switching to them from a bunch picks kg); the minimum is checked in whole steps; the shop and Farm → Products show "Minimum 1 kg"; Farm → Users → Create account follows the minimum too (`lib/quantity.ts`).
  - Open orders placed while those three were sold by the piece (#51, #52, #53, harvesting) keep their pieces, priced each, with no Actual box. New orders are by weight.
  - A cart saved with papaya by the piece loses it, with a note to add it again, as soon as the shop loads the products (`sync`: the unit changed). Only a cart sent without that reload would go in as kg ("2 pieces" as 2 kg).
  - Checked locally: the schema test (200 checks, all passed: live's morning data converted on a re-run, the piece columns gone, the new rules, papaya under 1 kg refused, minimums kept on re-runs); tsc. Not checked in a browser: the owner tests it.

- **Weighing and the three kinds of produce (2026-12-08, Bharath's request): app changes not yet pushed. The database change is live** (`schema.sql` re-run on Mumbai on 2026-12-08 with the owner's explicit OK; no errors; the owner tests it). See Decisions. (Its pieces priced by the kilo were replaced that afternoon: see above.)
  - **Chosen vs weighed on orders and the Bill (owner's request, same day): not yet pushed. No DB change.** Checked: tsc, and the Bill's sums on made-up orders (plain, partly weighed, split, closed without the rest, a piece priced by the kilo, an order from before), all adding up. Not checked in a browser: the owner tests it.
  - `schema.sql` adds `products.kind` (set once from the names), `products.piece_min_g` / `piece_max_g` (both or neither, pieces only, not greens; dropped again that afternoon), `app_settings.weigh_margin` (10, 0–50), what each new order item keeps (`orders_before_insert`, and its estimate at the middle weight), and moving a delivery's weight to `done_actual` / `done_weighed` (`orders_before_update`).
  - Either can go live first. The new app against the old database: no kind or piece-weight fields, no Weighing card, and every kg item counts as ±10 %. The old app against the new database: items keep the new keys (the database still accepts its changes), and no piece can have a weight until the new app is out.
  - Checked locally: the schema test (192 checks, all passed, new ones for weighing); tsc; lint (the same 19 older problems); the web build; and a browser check at 360 and 412 px with made-up orders and product details that existed only in the test browser (`weigh-check.mjs` in the session's scratchpad, the throwaway customer 9000000302, deleted again): the shop's "₹34 per kg / about 700–900 g each"; Actual boxes for everything but greens, lined up with the − / +; typing "455" saves 455 g, once; "25" kg of a 250 g order says "please check"; − clears a typed weight; the Bill's ranges, total and note (as Farm and as the customer); an all-weighed bill exact with no note; a partly delivered order's weighed part exact and the rest a range; an order from before; Products' kind and Edit product's fields; Settings → Weighing. No page errors.
  - Live has two delivered test orders with odd weights (#34: 750 typed as kg for 250 g of banana; #45: 12 kg for 750 g of mushroom); their bills show those amounts.

- **Harvesting rows, the shop's − / + and unit changes (2026-12-08, Bharath's reports): not yet pushed. No DB change.**
  - **Farm → Orders while harvesting:** each item takes two lines: the name with − / +, then "Ordered …" with the Actual box. The − / + and the box are both 152 px wide, in one column on the right, so every item lines up on a phone. At 360–412 px they didn't: "Actual kg:" wrapped, the − / + floated between the lines, and a "2 bunches" − / + was wider than the rest. An empty Actual box shows today's amount as a pale hint. "This delivery ≈" now uses the actual weights typed in. Code: `components/harvest-editor.tsx`.
  - **The shop's − / + missed taps on phones** ("+ takes 10 seconds", 2026-12-08): browsers ignore `hitSlop`, so the 30 px circle was the only target. Measured in a browser at phone speed, each tap that lands is handled in about 40–50 ms: + was never slow, the taps were missing it. Now each end of the pill is the button (40 × 46 px, `Stepper` in `components/ui.tsx`); the pill is still 132 px wide.
  - **A product whose unit changes leaves the cart,** with "Removed from your cart: Papaya (now sold by the piece: please add it again)". Before, 4 kg silently became 4 pieces when Papaya changed from kg to pieces on 2026-12-08 (the owner saw "kg" and "piece" mixed in the cart).
  - Checked locally at 360 and 412 px, with made-up orders and a throwaway customer (9000000301/302, deleted again):
    - the rows, in screenshots;
    - taps at the pill's ends and just above the circle, and quick taps;
    - the product rows still fitting;
    - the unit-change notice;
    - tsc and the web build.
  - The customer and Farm layout tests weren't re-run: they place real orders.
  - **Smaller product photos: live** (2026-12-08, with the owner's OK). The shop loaded 1024 px PNGs of about 0.9 MB each, 9 MB on mobile data. Now 320 px JPEGs of 5–12 KB each (about 83 KB for all 10), in `product-photos/small/<name>-320.jpg`, and every `products.photo_url` points at them (all 10 links checked: 200). The originals are still in the bucket. The landing site doesn't use `photo_url`. No app change was needed.

- **Pin codes start with 56, and deleting an account switches it off (2026-12-07, owner's rules): app changes not yet pushed. The database side is live** (`schema.sql` re-run on Mumbai with the owner's explicit OK, after the schema test passed). See Decisions.
  - Checked afterwards (read-only): the `deleted` column (every account 0), the 56 rule on `profiles` and `orders`, that customers can't set `deleted`, that signed-out visitors can run only `restore_account`, and the new functions. Products, categories, delivery areas, settings, territories, the 23 orders, the 6 accounts and their logins are byte-for-byte unchanged (compared with a snapshot taken just before); the order counter was still at 45.
  - Then, against the changed database: the customer test (all 23 steps, including deleting and coming back) and the Farm layout test passed, with no page errors. They used order numbers #46 to #48 and left three throwaway rows, 9000000301, 9000000302 and 9000000304: deleted, with no name, pin code or orders (deleting no longer removes the row).
  - **Push soon.** Until then, the live app's Delete my account already switches the account off (it calls the same database function), but its Account text, privacy policy and Delete-your-account page still say everything is deleted and nothing is kept. And someone coming back with a deleted number gets "User already registered" until the new app is live.

- **Farm orders and delivery, second round (2026-12-07, Bharath's requests): app changes not yet pushed. No DB change.** Checked with tsc, and the customer and Farm layout tests above ran with these changes in.
  - Order cards price each item at its actual weight (Farm side too), and the estimate adds up the actual amounts.
  - The WhatsApp button follows the order's status pill, not the next-step button: Confirmed sends the items and the estimate (as before); Harvesting, Out for delivery and Delivered send a short note with no items, bill or total (`openCustomerUpdate` in `lib/whatsapp.ts`).
  - Orders: a "Filters" link (replaces "Show all") opens chips: Open (the default: not delivered or cancelled), Pending, Accepted, Harvesting, Out for delivery, Delivered, All.
  - After Mark as delivered, the order stays in the Open list (pill Delivered, its WhatsApp sends the delivered note) with a green **Completed** button that removes it. This is remembered on that device only, until the page reloads; after that the order is under Filters → Delivered (WhatsApp there, no Completed button).
  - Delivery: a **Summary** chip shows "N orders out for delivery today" and each product's combined quantity (using actual weights), for harvesting.
  - The bottom tab bar's labels were cut off on phone web: the bar is taller and the labels smaller.

- **Product photos (Bharath's request, 2026-12-07): done. Photos in Supabase Storage; DB updated; app shows them. Not yet pushed.**
  - 11 photos uploaded to `product-photos` bucket (public). All 10 current products now have `photo_url` set. Photo 5 (spinach) has no product yet.
  - `ProductThumb` shows photo with `contentFit: 'contain'` and a cream50 background; falls back to emoji. No background removal was done (white-bg product shots look clean on cream cards).
  - Admin photo upload from the app is not yet implemented. To update a photo: upload to the `product-photos` bucket and run `UPDATE products SET photo_url = '...' WHERE id = N`.

- **Farm → Delivery tab (Bharath's request, 2026-12-07): implemented, not yet pushed. No DB change needed.**
  - New "Delivery" tab between Orders and Products in Farm admin.
  - Shows all `out_for_delivery` orders (sorted oldest first). Zone filter chips (using `delivery_zones.sort_order` nearest first: Channapatna → Ramanagara → Bangalore). Each chip shows the count for that zone. Live updates via Realtime.
  - Each order card shows customer name, address, PIN, note, call + map buttons.

- **Actual weight entry (Bharath's request, 2026-12-07): implemented, not yet pushed. The DB trigger change is live** (it's in `schema.sql`, re-run in full on Mumbai on 2026-12-07 with the 56 pin code change).
  - During harvesting, Bharath can type the actual weighed amount (in the item's unit) for weight-unit products (kg / g). Stored in `orders.items[n].actual`.
  - Customer sees "Actual: 400 g" on their order when it differs from what was ordered. Bill uses the actual amount for the price calculation.
  - `lib/partial.ts`: added `withActual(items, index, actual)`. (`actualQty` was replaced by `lib/pricing.ts` on 2026-12-08.)
  - **DB trigger** (`orders_before_update`): step 1 allows `actual` to change alongside `later`. Live, see above.

- **Bill button on orders, partial delivery and the dark green "Chat with Bharath" button (2026-12-07, Bharath's requests): app changes not yet pushed. The database change IS on live** (applied 2026-12-07, owner's explicit OK). See Decisions.
  - `schema.sql` adds the `partly_delivered` status and the `orders_before_update` rules (checked with `pg_trigger`; constraint includes partly_delivered). Also updated `app_settings.whatsapp_number = '918431816924'` and `contact_phone = '+91 84318 16924'` (Bharath's number; previously 9535001169). The landing site shows the new contact details after its next deploy.
  - 9 orders, 10 products and 5 profiles are untouched.
  - **Bill button (Bharath's request, 2026-12-07):** a small "Bill" pill next to `Order #N` in every order card opens a farm-branded receipt showing what was ordered with prices, the delivery fee, and the grand total. For a partial delivery order, the receipt splits into sections (Delivered, Coming later / Not delivered) with a subtotal per section. Cancelled orders show "Order cancelled · Nothing to pay".
  - Checked locally: the schema test (all passed, with 22 new checks for partial delivery); app tsc; the web build; the farm layout test (6/6, including 2 "Bill" buttons on the customer side).
  - The app shows an unknown status plainly instead of crashing (`StatusPill`), so a browser tab still open on an older version survives a partly delivered order.
- **Pin codes, the customer's map link and Farm → Users (2026-12-07, Bharath's request): app changes not yet pushed. The database side is live** (`schema.sql` re-run on Mumbai with the owner's explicit OK, 2026-12-07). See Decisions for what each does.
  - It added `profiles.pincode` and `location_url`, `orders.pincode` and `location_url`, the `territories` table (seeded with the four territories), the sign-up trigger keeping the pin, and the order trigger copying pin and map link.
  - Checked afterwards (read-only): the columns, their checks, the four territories in order, RLS "admins only" with no access for anon, the column grants and both triggers. The products, categories, delivery areas, settings, the 6 orders and 5 accounts are byte-for-byte unchanged (compared with a snapshot taken just before), and the order counter was still at 18.
  - The live app (until the push) ignores the new columns. The accounts made before this have no pin yet: Account and checkout will ask them for one after the push. In the meantime they're under "Not in a territory → No pin code yet".
  - The new app, against a database without the change, hides the pin and map fields (it checks whether the profile has the column), and Farm → Users → Territories says it needs the database update.
  - Checked locally before the change: the schema test (all passed, with new checks for pins, map links, orders and territories); app tsc; the web build.
  - Then, against the changed database: the customer test (all 22 steps) and the Farm layout test (with Users → Create account making a real throwaway account and order) passed. Both cleaned up after themselves: no test accounts are left, and the 6 orders and 5 accounts are unchanged.
  - Their first run found a real bug, now fixed: Account's form reset itself from the profile whenever it was refreshed, so a refresh landing just after a save could wipe what the customer was typing. The form now follows the profile only while it has no unsaved edits.
  - Still to tell Bharath: Create account refuses numbers that already have an account; there's no "order for an existing customer" yet.

- **Database moved to Mumbai (2026-12-06, owner's decision; pushed and live the same day):**
  - Measured from India first: about 0.8–1.5 s per request to Sydney, against 0.1–0.2 s to Mumbai.
  - **Cost checked on 2026-12-06** through Supabase's management API: the organization "Ahalya Organics" is on the **free** plan, and neither project has a paid add-on. To check by hand: Supabase dashboard → organization → Billing. A free organization can run at most 2 projects at once (it now has 2), so pausing Sydney frees a slot.
  - Mumbai was set up with `schema.sql` and `config push` (Confirm email off). The products, categories, delivery areas and settings were copied over exactly, ids included. The owner's account ("Anurag") was created there and made admin; its password isn't set yet.
  - The e2e test passed on Mumbai; its waits went from 0.5–3.5 s to 0.1–0.9 s.
  - Accounts weren't copied. After the switch, "Bharath" and "Bharath P" signed up again on Mumbai.
  - Checked after the push: the live web app uses Mumbai, and Sydney got no orders.
  - **Sydney (`fagihltvubqoaigltrbe`) is still running.** Next: pause it (Supabase dashboard → project → Pause), only with the owner's OK. That stops an old open tab or an old Android build from ordering there unseen, and frees the second free-project slot.
  - Vercel's app project still has `EXPO_PUBLIC_SUPABASE_*` variables from before. They're now ignored and can be deleted.
  - `apps/mobile/.env` and `.env.example` are no longer read. The classifier blocked Claude from deleting them, so the owner can delete them.
- **Shop home layout (2026-12-06):** tiles, then every product (see Decisions). Live.
  - **Alignment fix, not yet pushed:** on phones the last, lone tile was wider than the others (its blank partner had no padding). Now every tile and product sits in an identical bare cell.
  - Product rows now give the name the full width (ⓘ right after it), with price and Add / stepper on the line below.
  - The e2e test now checks that tiles and products are equal widths at 360 px, 412 px and 1366 px.
- **Landing site and logo update (2026-12-06, owner's request), not yet pushed:**
  - The "Bharath's photo goes here" placeholder is now an animated illustration (a little kid waving from the fields with a small basket of produce, redrawn since; sun, clouds, birds, swaying sprouts, a butterfly). It's an inline SVG in `Farmer.astro`; all motion stops for visitors who ask for reduced motion.
  - "Puttaswamy" removed everywhere (`farm.ts`, `humans.txt`, README). Checked: the database had no copies of it.
  - The farmer heading breaks after the name: "Hi, I'm Bharath." / "I grow your food."
  - The produce section, the hero sentence and the app teaser's preview now come from the app's products and categories. The old sample list (`packages/brand/src/produce.ts`) is deleted.
  - The logo was redrawn as a vector (see Decisions), and the app's icons and logos were re-exported from it. They ship with Android build 5.
  - Checked locally: the site builds, every section renders on a laptop and a 390 px phone with no page errors, the logos are sharp at 4× zoom, and the wave pivots at the shoulder. Pushing redeploys the landing site, which also picks up the contact details.
- **Checkout, quantities, account, light mode and neighbouring farmers (2026-12-06, owner's requests), not yet pushed.** See the Decisions above for what each does.
  - **The live database has the matching change (applied 2026-12-06, owner's explicit OK):** `schema.sql` was re-run on Mumbai, giving the new `orders_before_insert` (free areas stayed free with a chosen date & time, since replaced by the ₹25 rule; whole steps only), `unit_step`, and every product's step (now 0.25 for all 9 kg products, 1 for Curry Leaves).
    - Checked afterwards: the new rules are in place, and the 10 products, 3 delivery areas and the one real order are untouched.
    - The app still shown on the live website is the old one, which steps by 0.5 kg. Those orders still pass: 0.5 kg is a whole number of 250 g steps.
  - Checked locally: tsc, the web build, the customer test (19 steps), the Farm layout test, and the landing build. Also: under forced dark mode (Edge's automatic dark mode for websites), the live web app turns dark but the new build and landing site stay light. The neighbours' cards open one at a time on a laptop and a 390 px phone.
  - The Android plugin was checked with `npx expo config --type introspect`: the app theme gets `android:forceDarkAllowed=false`. It ships with build 5.
- **Landing site, second round (2026-12-06, owner's requests), not yet pushed.** See Decisions: no WhatsApp ordering, display-only produce, neighbour tiles, Bharath's number only in the footer buttons, the kid picture, the app section, the footer logos and the credit alignment (the name now starts under "Designed" when it wraps on a phone).
  - The "How it works" step 1 now says to order in the app (it said WhatsApp).
  - Checked locally: the site builds; on a laptop and a 390 px phone every change renders, both tiles open their card and close with × or a tap outside, and the page logs no errors. App tsc passes.
  - **`app_settings.youtube` is on the live database** (`schema.sql` re-run on Mumbai with the owner's explicit OK, 2026-12-06). Checked afterwards: the column exists, the website and signed-in users can read it, admins can update it, and the 10 products, 4 categories, 3 delivery areas, the one order and the contact details are untouched. The owner then gave the handles, and Claude saved them in `app_settings`: email **ahalyaorganicfarm@gmail.com** (was ahalyaorganics@gmail.com) and YouTube **AhalyaOrganicFarm** (→ youtube.com/@AhalyaOrganicFarm). Instagram stays **ahalyaorganics** (no new handle given). The app shows them at once; the landing site does after its next deploy. Checked in a local build: the footer's Gmail, Instagram and YouTube logos sit in one row, in that order, with these links.
  - Third round, same day, not yet pushed: the hero's Order now button and the redrawn kid (see Decisions). Checked on a laptop and a 390 px phone: Order now sits left of Meet the farmer, above it on a phone, and goes to the web app; no page errors.
- **₹25 for a chosen date & time in Channapatna and Ramanagara (2026-12-06, owner's rule).** App changes not yet pushed; **the database side is live** (`schema.sql` re-run on Mumbai with the owner's explicit OK: "Run it now").
  - Checked afterwards: the areas read Channapatna ₹0 / ₹25, Ramanagara ₹0 / ₹25, Bangalore ₹200 / ₹300; the new order rule is in place; the products, categories, the real order and contact details are untouched.
  - Then the customer test (all 19 steps) and the Farm layout test passed against it.
  - Until the push, the live web app's checkout still shows ₹0 for Channapatna and Ramanagara with a chosen date & time, while the order is saved with ₹25. The owner accepted that gap.
- **Shop flicker fix (2026-12-06), not yet pushed. Push soon.** The owner sent two videos (laptop and phone) of the web app's shop home flickering: the "Can't reach the farm right now" notice kept appearing and vanishing, moving everything up and down.
  - Cause: `providers/shop.tsx` made new `refresh`/`reload` functions on every render. The shop home reloads in `useFocusEffect`, which re-runs whenever `reload` changes, so it reloaded nonstop.
  - Measured on the live site: 152 requests in 5 s on an idle shop home (products and categories, about 15 a second each). Every open shop page does this until the push, which also wears on the free plan's limits.
  - Fixed with `useCallback`/`useMemo`: 0 requests in 5 s. The customer test now checks this ("Shop home sits still").
- **Landing credit space (2026-12-06), not yet pushed:** the footer read "maintained byAnurag" on a laptop: Astro drops the line break before the link, and the margin that hid it was removed for the phone alignment. Now an explicit space (`{" "}`). Checked: "by Anurag" on a laptop; at 390 and 360 px the wrapped name still starts under "Designed".
- **Order numbers:** a real order, #1, was placed and delivered on 2026-12-06. The customer test's runs used #2 to #5 and #7 to #14. Order #6 (Channapatna, a chosen date & time, placed 22:47 IST) is real and was saved with the new ₹25 fee, while the live app's checkout still showed ₹0 (the accepted gap until the push); it was cancelled afterwards. Orders #15 to #18 are real (placed on live on 2026-12-06/07; #16 confirmed, the others cancelled). The test runs on 2026-12-07 used #19 to #33 and #35 to #36. #37 to #45 were used before the 56 pin code and deleted-accounts change, whose test runs used #46 to #48, so the next order is #49. (Setting the counter back needs changing SQL on live: only with the owner's OK.)
- **Farm tab overlap fix (2026-12-06), not yet pushed:** the owner reported, with screenshots, that the section buttons (Orders, Products, Categories, Settings) were cut off and covered by the section below, on phone and web.
  - The heading and buttons no longer shrink when the section below is tall. On a laptop they sit in the same centred column as the cards; a desktop scrollbar no longer shifts the cards off it.
  - Farm → Products rows now use two lines: photo and name on top, then price and stock switch across the card. On a 360 px phone the name was squeezed and "Vegetables" broke mid-word.
  - Checked by `e2e/farm-layout.mjs` (see "Testing the app"). It failed on the live site before the fix and passes locally after it.
- **Mobile-number login, categories, delivery fees, admin product editing:** **live since 2026-12-06.**
  - Schema applied. Clean start done: all old test accounts and orders deleted, products kept, order numbers reset to start at #1. Contact details filled in.
  - Tested live through the app's own API calls: sign-up, sign-in by number, the fees (₹200 / free / ₹300), prices rebuilt by the database, and that customers can't change prices, their number or admin rights, or set a password. The test accounts were deleted afterwards.
  - Claude runs changing SQL on the live database only when the owner explicitly asks.
- **Loading states and a crash fix (pushed and live on the web, 2026-12-06):**
  - Every wait in the app shows a loading label (added while the database was in Sydney), and some saves send their requests together instead of one by one.
  - Fixed a crash: placing a second order, or opening Farm → Orders a second time, could blank the whole app. Realtime channel names are now unique per screen visit (`liveTopic` in `lib/supabase.ts`).
  - The customer journey passed in a browser against the live database, both locally and on the deployed website (see "Testing the app"). The test accounts and orders were deleted, and the order counter was reset to start at #1 again.
- **Admin:** one account so far, the owner's (name "Anurag"). Its own password is **not set yet**, so admin powers stay off until it is set in the Farm tab. The other two farmers still need to sign up and be added in Farm → Settings → Admins. Two "Bharath P" accounts were made on Sydney; if he's one of the farmers, he signs up again on Mumbai and an admin adds his number.
- **Landing site:** live on Vercel. Its **Order Now** buttons (top nav and phone menu) go to the web app. The live version still has the hero's "Order on WhatsApp" button and per-product WhatsApp links, removed in the unpushed second round. It needs a redeploy to pick up the contact details: its build fails on purpose without them, and they were only filled in on 2026-12-06.
- **Web app:** live at https://ahalyaorganics-app.vercel.app (new version), including the public `/privacy` and `/delete-account` pages that Google Play links to.
- **Android app:** **not published yet**.
  - EAS build settings are in `apps/mobile/eas.json`. Expo account: `bharathsogalapalya`.
  - **Next build: versionCode 5**, once the shop alignment, Farm tab, new-logo and checkout/quantity/light-mode changes are pushed (the Mumbai move already is). Upload that one. Builds 2–4 point at the old Sydney project: don't upload them. (Build 4, id `a7f84892-18f3-4871-8cfb-ffc38d1b0391`, finished 2026-12-06 but predates the move.) EAS numbers each production build by itself (`autoIncrement`).
  - It will be published from the owner's existing Google account. Steps: `apps/mobile/README.md` → "Publish to Google Play".
- **Harvest place:** the owner said produce is harvested at **Sogalapalya**. It's stored in `app_settings.harvest_place` and shown in each product's ⓘ. Its Google Maps link: see Decisions.
- **Show/hide toggle, three ⓘ points, the map link, phone tiles, the app's Dark mode switch, the landing night view and the third kid (2026-12-06, owner's requests): app and website changes not yet pushed.** See Decisions for what each does.
  - **The database side is live** (`schema.sql` re-run on Mumbai with the owner's explicit OK, 2026-12-06: "go ahead, run all the queries"). It added `products.shown` (all 10 shown), `products.points` (Claude's starter points, 3 per product) and `app_settings.harvest_map_url` (the owner's link), and the read and order rules for hidden products.
    - Checked afterwards: the columns, the three-points rule, the read rule (`shown or is_admin()`) and the order rule are in place. Signed out, the API gives all 10 products with 3 points each, the place and the map link. Products, prices, stock, the 4 categories, the fees, the 2 orders, the 4 accounts and the contact details are untouched.
    - The app version live until the push ignores the new columns, so nothing changes for customers yet. After the push, Farm → Products gets the show/hide switch and Point 1 / 2 / 3, and Farm → Settings gets the map link field.
    - A local landing build now has the map card from the real data. The live site shows it after its next deploy.
    - Then, against the changed database: the customer test (all 21 steps, both orders placed; the ⓘ shows each product's own points) and the Farm layout test passed.
  - Checked locally before the database change: the schema test (all passed, with new checks for hidden products, the points and the map link); app tsc; the customer test (21 steps, against live, which doesn't have the change yet); the Farm layout test; the landing build; and a browser check of the night view (Samsung's user agent in dark mode → night view; Samsung in light, Chrome on a phone and a laptop in dark → light; the hero's moon clear of the text at 1024–1920 px wide; Chrome's forced darkening leaves the night page as it is; the map card, from a test build that pretends the link is in the database). Phone and laptop screenshots looked right.

## Testing the schema

`supabase/tests/schema-test.mjs` runs `supabase/schema.sql` on an in-memory Postgres (PGlite), with small stand-ins for Supabase's `auth` and `storage` schemas. It never touches the live database; how to run it is at the top of the file.

- It runs the schema twice, then checks: sign-in kinds, the password rules, admin add/remove, the RLS column grants, category rename/delete, order fees (each area's own date-and-time fee: Channapatna and Ramanagara ₹25, Bangalore ₹300; filled in once and kept on re-runs) and validation, including whole quantity steps (no half bunch, no 300 g) and the step update, and that only an admin can set the YouTube channel. Also hidden products (customers and visitors don't get them, can't order them, can't unhide them), the ⓘ points (exactly three, none blank, at most 140 characters; an admin's points and hidden products survive a re-run) and the map link (https only). Also pin codes (kept from sign-up, 6 digits only, nobody can change another's), the customer's map link (Google Maps https links only; `javascript:`, http, other sites and look-alike hosts refused), orders copying pin and map link (never the link from the app; old accounts without a pin can still order), and territories (seeded once, admins only; anon gets "permission denied"; bad pins, duplicate and blank names refused; an admin's edits and deletions survive a re-run). Also partial delivery: only an admin, only while harvesting, only `later`, in whole steps, never more than what's still to come; no empty delivery; "delivered" with something kept back → partly delivered with the right `done`, a second round split again, then delivered; closing without the rest; no cancelling a partly delivered order; a new order can't arrive with `later`/`done`; plain orders untouched. Also pin codes starting with 56 (sign-up drops others; profiles and orders refuse them) and deleted accounts: `delete_my_account` erases everything but the number (orders, password, sign-up data, admin rights) and `login_kind` then says 'new'; customers can't set `deleted`; a deleted account can't order or be made an admin; `restore_account` brings back only a deleted account (with a name and a 56 pin code, nothing from before, number-only sign-in again); a re-run keeps both. Also weighing: every starting product's kind (solo, group, leaf), no other kind, customers can't change it; everything but greens sold by weight (a new database: Papaya from 1 kg, Wood Apple and Coconut by the kilo; a re-run on live's morning data, with Papaya, Wood Apple and Coconut by the piece and the weight-of-one-piece columns, puts them back on the kilo at their prices, Papaya from 1 kg, keeps other minimums and greens' units, and drops those columns; solo or group by the piece or bunch, a new product by the dozen, and greens made group refused; greens by the piece and by the gram allowed); minimums (not whole steps or 0 refused; 750 g and 250 g of papaya refused, "Papaya starts at 1 kg"; 1.25 kg accepted; a 500 g minimum on banana); the margin (10 to start, 0–50, admins only); what an order item keeps (kind and `vary`, nothing from the app) and its estimate; a margin change affecting new orders only; each delivery's weight moving to `done_actual` / `done_weighed` (a weighed and an unweighed delivery; admins can't write those); plain orders keeping `actual`; a re-run keeping kinds, minimums (even one cleared) and margin.
- Last run, 2026-12-08 (afternoon): all 200 passed.
- Add a check there for every schema change.

## Testing the app

`npm run app:e2e` (Node 22+) builds the web app and runs `apps/mobile/e2e/customer.mjs` in headless Edge. It runs against the **live** database.

- **What it covers:** sign-up with a throwaway number (9000000301; refused without a pin code), the shop home (tiles, every product listed; left alone for 5 s it makes no requests, i.e. no reload loop; on a laptop width, tiles in one row and products in two columns; at 360 and 412 px, a big All tile alone, then the other tiles two to a row, all one width), prices and ⓘ (the harvest place and exactly three points), the cart (250 g steps), checkout (area tiles one size, nothing preselected, ₹0 before an area, Place order refused without an area or a "When"), two orders (Bangalore ₹200 usual delivery; Bangalore with a chosen time shows ₹300, the area tiles then read ₹25 / ₹25 / ₹300, and Channapatna with a chosen day and slot shows ₹25; the pin code is filled in from sign-up and refused when blank), the Account tab's "Your ID", saving account details, the pin code and the home's map link (a non-Google link refused; a pasted "text + link" saved as the bare link), the Dark mode switch (dark, then light again), sign out and back in, the reload sign-out on the web, the privacy page, deleting the account, and coming back with the same number (the pin code box starts with 56 and the last four digits are enough; the same account, emptied).
- **What it checks besides that:** that every wait shows its loading label, how long each wait took, and that the page logs no errors.
- **Cleanup:** it deletes the account at the end, which deletes its orders; the number stays, marked deleted (deleting no longer removes the row), and the next run brings it back. The orders still use up order numbers, so if no real orders exist yet, reset the counter afterwards (changing SQL on live: only with the owner's OK):
  ```sql
  select setval('public.orders_id_seq', 1, false) where not exists (select 1 from public.orders);
  ```
- **Testing the deployed website instead:** set `E2E_URL=https://ahalyaorganics-app.vercel.app`, then run `node e2e/customer.mjs` from `apps/mobile` (no local build needed).
- **Last run, 2026-12-07 (evening), locally against Mumbai, after the 56 pin code and deleted-accounts change went live:** all 23 steps passed, including deleting the account and coming back. The run before (pin codes and the home's map link): all 22 steps passed (the idle shop home: 0 requests in 5 s). Typical waits from India: 0.1–1 s (0.5–3.5 s on Sydney). The counter wasn't reset: real orders exist (see Status).
- The test checks only what checkout shows; what the database charges is checked by the schema test.
- **Farm tab layout:** `node e2e/farm-layout.mjs` from `apps/mobile`, after a web build (or with `E2E_URL`).
  - It checks at 360 px, 412 px and 1366 px:
    - every section button can be clicked and is never covered;
    - each product's price and stock switch sit on one line, on screen, with its "shown in the shop" switch on screen below;
    - in Settings → Delivery, each area's two fee boxes (usual delivery, chosen date & time) sit side by side, on screen;
    - on a laptop, heading and cards line up;
    - Users' two tabs (Territories, Create account) sit side by side, on screen;
    - partial delivery, with two made-up orders added to the orders the test browser reads (never saved): at 360 px, Farm → Orders has − / + for each item being harvested, on screen, and lists what's coming later; "Harvest the rest" and "Close" sit side by side; My orders shows "Coming today" / "Coming later" / "Delivered" without prices, and "Chat with Bharath" in the app's dark green. Nothing is tapped: the server refuses this test admin's changes.
  - It signs up a throwaway customer (9000000302) and, **in the test browser only**, rewrites the profile reply to "admin with a password". The server still treats it as a customer, so security rules hide other people's data and refuse saves. No admin is created on live.
  - Then, on a 412 px phone, Users → Create account makes a real second throwaway account (9000000304, "E2E Neighbour", pin 562160) with an order (250 g Banana, Channapatna), checks both through the API as that customer, and checks the admin is still signed in. The fake admin can't accept the order (the server knows it isn't one), so the order stays "placed". That order uses up an order number.
  - Both accounts are deleted at the end (and before the run, in case an earlier run stopped halfway), which deletes the order. Their numbers stay, marked deleted; the next run's Create account brings the neighbour's back.
  - Last run, 2026-12-07 (evening), after the 56 pin code and deleted-accounts change went live: passed (Create account made 9000000304 with order #48, then deleted it).
  - Last run, 2026-12-07: passed locally (9 product rows tidy, since a hidden product doesn't show for the fake admin; Users' tabs side by side; Delivery read ₹0 / ₹25, ₹0 / ₹25, ₹200 / ₹300; the neighbour's account and order #23 checked, then deleted). The fake admin can't read territories (admins only), so its Territories list shows only "Not in a territory".
- Shared setup for both tests (which app, the local `dist/` server, the live project, PASS / FAIL steps) is in `e2e/common.mjs`; the browser driver is `e2e/cdp.mjs`.
- **Not covered yet:** the Farm (admin) side's actions (accepting orders, saving products, settings, admins). Those need a real admin account with a password, and creating a test admin on live needs the owner's explicit OK.

## Setting up on a new machine

1. `npm ci` (Node 20+; Node 22+ for the e2e test). No config file is needed: the Supabase URL and publishable key are committed in `packages/brand/src/backend.ts`. Never put the secret / service_role key anywhere.
2. For the Supabase CLI: `npx supabase login`. Then pass `--remote=topqxalgidpzynjwbsyn` on each command, or link once with `npx supabase link --project-ref topqxalgidpzynjwbsyn`.

Checks: `npm run app:typecheck`. Run the app with `npm run app` (Expo Go on an Android phone) or `npm run app:web`.

## Next up (rough priority order)

1. **Finish going live** (see Status): the owner sets their admin password; then test the admin side in the app, which so far is tested only locally:
   - accept an order;
   - add a product and a category;
   - change a fee;
   - add and remove an admin.

   Then redeploy the landing site, and add the other two farmers.
2. **Keep Supabase awake.** Free projects pause after 7 days with no activity. Add a daily ping as a free GitHub Action (promised in `supabase/README.md`, not done yet).
3. **Google Play.**
   - Build with EAS and submit, following `apps/mobile/README.md`.
   - New personal developer accounts need 12 testers for 14 days in closed testing before going to production.
4. **Smaller app fixes:**
   - The "Order sent" notice stays on the Orders tab.
   - `npx expo lint` reports 5 errors, all older code: the fetch-on-load pattern in `useEffect` (`react-hooks/set-state-in-effect`), plus a missing display name for the tab icons. They aren't bugs, but they keep lint from passing.
5. **Optional: redeploy the landing site automatically when contact details change.** A free Vercel deploy hook, called by a Supabase database webhook on `app_settings` updates, would do it. Until then, after editing contact details, redeploy the landing project in Vercel.

## Layout

- `apps/landing`: Astro static site (Vercel)
- `apps/mobile`: Expo ordering app (Android + web)
- `packages/brand`: shared colours, farm facts, the Supabase address (`src/backend.ts`) and the logo (`logo/`)
- `supabase/`: database schema, its local test (`tests/`), config and setup notes
- `docs/ARCHITECTURE.md`: how the pieces fit together; `apps/mobile/README.md`: screens and code map
