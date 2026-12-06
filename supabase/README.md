# Supabase setup

The backend for the Ahalya Organics app: database, sign-in and security rules. Free plan.

## Status

Live project: `fagihltvubqoaigltrbe` (free plan, region Sydney `ap-southeast-2`). Set up on 2026-12-05 with the Supabase CLI.

On 2026-12-06, `schema.sql` gained mobile-number sign-in, categories, delivery fees and in-app admin management. It was applied to the live project the same day, followed by a clean start: old test accounts and orders were removed, and the products kept.

The app's public config is in `apps/mobile/.env` (URL + publishable key).

## Sign-in, in short

- Customers sign in with their **mobile number only**: no email, no password, no SMS code (SMS costs money).
- Each number is a normal Supabase email account, `<10 digits>@phone.ahalyaorganics.app`, with a password derived from the number. Nobody sees it.
- Farm **admins** use their number **plus a password of their own**. Admin powers switch on only once that password is set, and only admins can have one.

Because of this, keep **Authentication → Sign In / Providers → Email** enabled, with **Confirm email off** (`config.jsonc`). With confirmation on, sign-up would try to email the made-up addresses.

## Working with the CLI

The CLI runs through `npx` (no install needed), and this repo is already linked to the project.

```bash
npx supabase db query --remote -f supabase/schema.sql   # re-apply schema (safe to re-run)
npx supabase config diff                                # compare config.jsonc with the live project
npx supabase config push                                # apply config.jsonc changes
```

Before applying a schema change, run the local test (it never touches the live database). How to run it is at the top of [`tests/schema-test.mjs`](tests/schema-test.mjs).

## One-time setup (for a new project)

1. Sign up at [supabase.com](https://supabase.com) and create a project. Save the database password somewhere safe.
2. **SQL Editor → New query**, paste all of [`schema.sql`](schema.sql) and click **Run**. This creates the tables, the security rules and a starting product list.
3. **Authentication → Sign In / Providers → Email**: keep Email enabled and turn **Confirm email** off.
4. **Project Settings → API Keys**: copy the **Project URL** and the **publishable** key into the app's `.env` file. The publishable key is safe to ship inside the app; the security rules decide what it can do. Never put the **secret** (service_role) key in the app.
5. Make the first admin (below).

## Tables

| Table | Who can read | Who can change |
|---|---|---|
| `categories` | Everyone, even logged out | Admins (Farm → Categories) |
| `products` | Everyone, even logged out | Admins (Farm → Products) |
| `delivery_zones` | Everyone | Admins (Farm → Settings → Delivery) |
| `app_settings` (one row) | Everyone | Admins (Farm → Settings) |
| `profiles` | The customer themselves, and admins | The customer: name, address, area only. Not the phone (it's their login), and not the admin flags |
| `orders` | The customer themselves, and admins | Customers create (the database rebuilds items, prices and the delivery fee); admins update the status |

## Everyday use

Everything is in the app's **Farm** tab. No need for the Supabase dashboard:

- **Products:** add, edit, delete, prices, stock, and the ⓘ description.
- **Categories:** the tiles on the shop's home screen; add, rename, reorder, delete (only when empty).
- **Settings:** contact details, harvest place, delivery areas and fees, admins, your password.
  - The landing site shows changed contact details after its next deploy (Vercel → landing project → Deployments → Redeploy).

## Admins

**First admin:** after they've signed up in the app with their mobile number, run this in the SQL Editor (with their number):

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
