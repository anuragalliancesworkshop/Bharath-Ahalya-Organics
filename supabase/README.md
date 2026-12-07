# Supabase setup

The backend for the Ahalya Organics app: database, sign-in and security rules. Free plan.

## Status

Live project: `topqxalgidpzynjwbsyn` ("Ahalya Organics Mumbai"; free plan, region Mumbai `ap-south-1`).

- **History:** the first project, `fagihltvubqoaigltrbe`, was in Sydney (`ap-southeast-2`). On 2026-12-06, `schema.sql` gained mobile-number sign-in, categories, delivery fees and in-app admin management, and was applied there, followed by a clean start: old test accounts and orders removed, products kept.
- **The move:** on 2026-12-06 the project moved to Mumbai, because every request to Sydney took about 1 s from India (about 0.2 s now). The move used `schema.sql`, then `config push` for the settings, then a copy of the products, categories, delivery areas and settings (identical, ids included). Accounts weren't copied: people sign up again with the same number.
- **The app's public config** (URL + publishable key) is in [`packages/brand/src/backend.ts`](../packages/brand/src/backend.ts), shared by the app, its Android build and the landing site.

## Sign-in, in short

- Customers sign in with their **mobile number only**: no email, no password, no SMS code (SMS costs money).
- Each number is a normal Supabase email account, `<10 digits>@phone.ahalyaorganics.app`, with a password derived from the number. Nobody sees it.
- Farm **admins** use their number **plus a password of their own**. Admin powers switch on only once that password is set, and only admins can have one.

Because of this, keep **Authentication → Sign In / Providers → Email** enabled, with **Confirm email off** (`config.jsonc`). With confirmation on, sign-up would try to email the made-up addresses.

## Working with the CLI

The CLI runs through `npx` (no install needed). Name the project on each command with `--remote=topqxalgidpzynjwbsyn` (or link it once: `npx supabase link --project-ref topqxalgidpzynjwbsyn`). Commands that change the live project also need `--yes`.

```bash
npx supabase db query --read-only --remote=topqxalgidpzynjwbsyn "select count(*) from public.orders"
npx supabase db query --remote=topqxalgidpzynjwbsyn --yes -f supabase/schema.sql   # re-apply schema (safe to re-run)
npx supabase config diff --remote=topqxalgidpzynjwbsyn                             # compare config.jsonc with the live project
npx supabase config push --remote=topqxalgidpzynjwbsyn --yes                       # apply config.jsonc changes
```

Before applying a schema change, run the local test (it never touches the live database). How to run it is at the top of [`tests/schema-test.mjs`](tests/schema-test.mjs).

## One-time setup (for a new project)

1. Create a project in **Mumbai (`ap-south-1`)**, the region closest to the customers: on [supabase.com](https://supabase.com), or `npx supabase projects create`. Check it's free first (rule 1 in CLAUDE.md).
2. Apply [`schema.sql`](schema.sql): `npx supabase db query --remote=<ref> --yes -f supabase/schema.sql` (or paste it into **SQL Editor** and **Run**). This creates the tables, the security rules and a starting product list.
3. Apply the settings: `npx supabase config push --remote=<ref> --yes`. Among other things, it turns **Confirm email** off.
4. **Project Settings → API Keys**: put the **Project URL** and the **publishable** key in [`packages/brand/src/backend.ts`](../packages/brand/src/backend.ts). The publishable key is safe to ship inside the app; the security rules decide what it can do. Never put the **secret** (service_role) key anywhere in the repo.
5. Make the first admin (below).

## Tables

| Table | Who can read | Who can change |
|---|---|---|
| `categories` | Everyone, even logged out | Admins (Farm → Categories) |
| `products` | Everyone, even logged out, but only products that are shown; admins see hidden ones too | Admins (Farm → Products) |
| `delivery_zones` | Everyone | Admins (Farm → Settings → Delivery) |
| `app_settings` (one row) | Everyone | Admins (Farm → Settings) |
| `profiles` | The customer themselves, and admins | The customer: name, address, area, pin code (6 digits, starting with 56) and their home's Google Maps link (https Google Maps links only) only. Not the phone (it's their login), not the admin flags, and not `deleted` (0 = in use, 1 = deleted with "Delete my account": everything but the number erased; signing up again with the number brings it back; set only by `delete_my_account` and `restore_account`) |
| `orders` | The customer themselves, and admins | Customers create (the database rebuilds items, prices and the delivery fee, and copies the pin code and map link from the profile); admins update the status, and while harvesting can keep part of an item for a later delivery (`items[].later`; the database checks it and works out `done` and "partly delivered") |
| `territories` | Admins only | Admins (Farm → Users → Territories). Groups accounts by pin code; seeded once with Sogalapalya, Channapatna, Ramanagara and Bangalore |

## Everyday use

Everything is in the app's **Farm** tab. No need for the Supabase dashboard:

- **Products:** add, edit, delete, prices, stock, shown or hidden (a hidden product, e.g. out of season, disappears from the shop and the website until it's shown again), and the ⓘ's three points (`products.points`: always exactly three, each up to 140 characters).
- **Categories:** the tiles on the shop's home screen; add, rename, reorder, delete (only when empty).
- **Users:** *Territories* lists every account grouped by pin code (`territories.pincodes`: 3 to 6 digits each, so `560` covers every Bangalore pin; the longest match wins), with call and Google Maps buttons; admins add, edit and delete territories there. *Create account* makes a real account for someone met in person (name, number, pin code) and, if products are picked, places and accepts their order.
- **Settings:** contact details, harvest place and its Google Maps link (`harvest_map_url`), delivery areas and fees, admins, your password.
  - The landing site shows changed contact details after its next deploy (Vercel → landing project → Deployments → Redeploy).

## Admins

**First admin:** after they've signed up in the app with their mobile number, run this in the SQL Editor or with `db query` (with their number):

```sql
update public.profiles set is_admin = true where phone = '9876543210';
```

They open the **Farm** tab, set a password, and from then on sign in with their number and that password.

**More admins:** in **Farm → Settings → Admins**, enter the number of someone who has already signed up. The next time they open the app, the Farm tab asks them to set a password.

**Forgotten password:** another admin removes them and adds them again in Farm → Settings → Admins. Removing clears the password, so they can sign in with their number alone and set a new one.

If there's no other admin, run this in the SQL Editor instead (with their number, in both places). It puts back the number-only sign-in; they stay an admin, and the Farm tab asks them for a new password:

```sql
update auth.users
set encrypted_password = extensions.crypt('ahalya-phone-9876543210', extensions.gen_salt('bf'))
where email = '9876543210@phone.ahalyaorganics.app';
```

## Keep the free project awake

Free projects pause after 7 days with no activity. Once the app is live, a daily scheduled ping (a free GitHub Action) keeps it awake. It hasn't been set up yet.

---
Developed & maintained by [Anurag Gurumurthy](https://anuraggurumurthy.in).
