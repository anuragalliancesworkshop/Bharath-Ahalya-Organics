-- Ahalya Organics · Farm to Family
-- Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in
--
-- Complete database setup. Paste this whole file into
-- Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run more than once: it adds what's missing and keeps the farm's data. (Two one-time
-- changes, 2026-12-08: it dropped the never-used columns for the weight of one piece, and put the
-- products sold by the piece, other than greens, on the kilo. See "Weighing".)
--
-- Tables
--   categories      – shop tiles (Vegetables, Fruits…); admins add/rename/reorder them in the app
--   products        – what the farm sells; admins add/edit them in the app; anyone can read the
--                     ones shown in the shop (admins can hide one, e.g. out of season)
--   profiles        – one row per account, created automatically on sign-up
--   orders          – every order placed in the app
--   delivery_zones  – delivery areas and their fees (usual delivery, and a chosen date & time); admins edit them in the app
--   territories     – groups of pin codes (Sogalapalya, Channapatna…); Farm → Users groups customers by them; admins only
--   app_settings    – one row: contact details and harvest place
--
-- Sign-in: by mobile number only (no SMS, which would cost money). Each number is an internal
-- Supabase email account, <10 digits>@phone.ahalyaorganics.app, never shown to anyone.
--   • Customers: the password is derived from the number, so the number alone signs them in.
--   • Admins: must set their own password in the app before admin powers switch on.
--     Only admins can have a password; removing an admin clears it again.
-- Keep Authentication → Email enabled and "Confirm email" off, or sign-in stops working.

-- ─────────────────────────────────────────────────────────────
-- 1. Categories (the tiles on the shop's home screen)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.categories (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  emoji       text,                                    -- shown on the tile
  sort_order  int  not null default 0,                 -- lower shows first
  created_at  timestamptz not null default now()
);

insert into public.categories (name, emoji, sort_order)
select * from (values
  ('Vegetables', '🥕', 10),
  ('Fruits',     '🍌', 20),
  ('Greens',     '🌿', 30),
  ('Dry Goods',  '🥥', 40)
) as v(name, emoji, sort_order)
where not exists (select 1 from public.categories);

-- ─────────────────────────────────────────────────────────────
-- 2. Products
-- ─────────────────────────────────────────────────────────────
create table if not exists public.products (
  id          bigint generated always as identity primary key,
  name        text          not null,
  category    text          not null default 'Vegetables',
  unit        text          not null default 'kg'
              check (unit in ('kg', 'g', 'bunch', 'dozen', 'piece', 'litre', 'pack')),
  price       numeric(10,2) not null check (price >= 0),          -- ₹ per unit
  step        numeric(10,2) not null default 1 check (step > 0),  -- one "+" tap: always unit_step(unit), see below
  available   boolean       not null default true,                -- false = "Out of stock"
  emoji       text,                                               -- shown when there is no photo
  photo_url   text,                                               -- from the product-photos bucket
  note        text,                                               -- short line under the name
  sort_order  int           not null default 0,                   -- lower shows first
  created_at  timestamptz   not null default now(),
  updated_at  timestamptz   not null default now()
);

-- Longer text behind the ⓘ button. No longer used (2026-12-06): the ⓘ shows `points` (below,
-- after the starting product list). Kept for app versions from before then.
alter table public.products add column if not exists description text;

-- false = hidden from the shop: customers (and the website) don't see it at all, and it can't be
-- ordered. For something out of season for months, e.g. wood apple till next December (owner's
-- request, 2026-12-06). "Out of stock" (available = false) is for a short gap: it stays listed, greyed.
alter table public.products add column if not exists shown boolean not null default true;

-- Minimum order quantity: customers cannot order less than this (e.g. papaya = 1 kg minimum: one
-- papaya is never 250 or 500 g). null means no minimum beyond one step. Set in Farm → Products → edit
-- product; always whole steps (1, 1.25 kg…, see "Weighing" below), and orders_before_insert refuses less.
alter table public.products add column if not exists min_qty numeric check (min_qty > 0);

-- Every product's category must be a real category (renaming a category renames it on its products).
insert into public.categories (name, sort_order)
select distinct category, 100 from public.products
on conflict (name) do nothing;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_category_fkey') then
    alter table public.products
      add constraint products_category_fkey foreign key (category)
      references public.categories (name) on update cascade;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- 3. Profiles (one per account)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  phone       text,                              -- the 10-digit mobile number they sign in with
  address     text,
  area        text,
  is_admin    boolean not null default false,   -- farm admins (up to the farm; set in the app)
  created_at  timestamptz not null default now()
);

-- true once the account has its own password (set by the database, never by the app).
-- Admin powers only work when this is true.
alter table public.profiles add column if not exists password_set boolean not null default false;

-- Pin code (owner's rule, 2026-12-06: every customer needs one; the app asks for it at sign-up,
-- in Account and at checkout) and, if the customer adds it, a Google Maps link to their home so
-- Bharath can find it. Admins see both in Farm → Users and on each order.
-- A pin code is 6 digits starting with 56 (owner's rule, 2026-12-07: Bangalore to Channapatna);
-- the drop/add puts that rule on databases made before it (the first rule took any 6 digits).
alter table public.profiles add column if not exists pincode text check (pincode ~ '^56[0-9]{4}$');
alter table public.profiles drop constraint if exists profiles_pincode_check;
alter table public.profiles add constraint profiles_pincode_check check (pincode ~ '^56[0-9]{4}$');
alter table public.profiles add column if not exists location_url text check (
  char_length(location_url) <= 1000
  and location_url ~* '^https://(maps\.app\.goo\.gl|goo\.gl/maps|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+/maps)[/?][^[:space:]]*$');

-- Deleted accounts (owner's rule, 2026-12-07): 0 = in use, 1 = deleted by its owner with "Delete my
-- account". Only the database sets it (delete_my_account, restore_account), never the app.
alter table public.profiles add column if not exists deleted smallint not null default 0 check (deleted in (0, 1));

-- ─────────────────────────────────────────────────────────────
-- 4. Delivery areas and fees
-- ─────────────────────────────────────────────────────────────
create table if not exists public.delivery_zones (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  fee         numeric(10,2) not null default 0 check (fee >= 0),   -- ₹, 0 = free
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);

insert into public.delivery_zones (name, fee, sort_order)
select * from (values
  ('Channapatna', 0::numeric,   10),
  ('Ramanagara',  0::numeric,   20),
  ('Bangalore',   200::numeric, 30)
) as v(name, fee, sort_order)
where not exists (select 1 from public.delivery_zones);

-- Each area's fee when the customer picks their own date & time (owner's rule, 2026-12-06):
-- Channapatna and Ramanagara ₹25, Bangalore ₹300. Filled in below, once app_settings exists.
alter table public.delivery_zones add column if not exists scheduled_fee numeric(10,2) check (scheduled_fee >= 0);

-- ─────────────────────────────────────────────────────────────
-- 4b. Territories (owner's request, 2026-12-06): Farm → Users groups customers by these.
-- A customer belongs to the territory with the longest pin code that theirs starts with, so a full
-- pin code (562160) is one area and a short one (560) covers every pin code that starts with it
-- (all of Bangalore). Admins add territories and change their pin codes in the app; admins only.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.territories (
  id          bigint generated always as identity primary key,
  name        text not null unique check (name ~ '\S' and char_length(name) <= 40),
  pincodes    text[] not null default '{}'
              check (array_position(pincodes, null) is null
                     and array_to_string(pincodes, ',') ~ '^([1-9][0-9]{2,5}(,[1-9][0-9]{2,5})*)?$'),
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);

-- The owner's four (2026-12-06), first time only: the harvest place first. Pin codes from India Post's
-- directory: 562138 is Sogala post office (Sogalapalya, with Honganur, Akkur and the villages
-- around); 562160 Channapatna town, 562108 the rest of Channapatna taluk (Bevur, Makali…);
-- 562159 Ramanagara town, 562109 Bidadi; every Bengaluru pin code starts with 560.
insert into public.territories (name, pincodes, sort_order)
select * from (values
  ('Sogalapalya', array['562138'],           10),
  ('Channapatna', array['562160', '562108'], 20),
  ('Ramanagara',  array['562159', '562109'], 30),
  ('Bangalore',   array['560'],              40)
) as v(name, pincodes, sort_order)
where not exists (select 1 from public.territories);

-- ─────────────────────────────────────────────────────────────
-- 5. Orders (snapshot of the cart at the moment "Place order" is tapped)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.orders (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  items           jsonb not null,            -- [{product_id, name, emoji, unit, qty, price, later?, done?}]
  total_estimate  numeric(10,2) not null default 0,   -- kept for records; not shown in the app
  status          text not null default 'placed'
                  check (status in ('placed', 'confirmed', 'harvesting', 'out_for_delivery', 'partly_delivered', 'delivered', 'cancelled')),
  delivery_name   text,
  phone           text,
  address         text,
  note            text,
  created_at      timestamptz not null default now()
);

alter table public.orders add column if not exists delivery_zone text;
alter table public.orders add column if not exists delivery_fee  numeric(10,2) not null default 0;
alter table public.orders add column if not exists delivery_date date;   -- set = customer chose date & time
alter table public.orders add column if not exists delivery_slot text;   -- e.g. "9 – 11 am"
-- The delivery pin code (sent by the app; else the customer's own) and the customer's Google Maps
-- link, copied from their profile when the order is placed (orders_before_insert), so Bharath has
-- both on the order.
alter table public.orders add column if not exists pincode text check (pincode ~ '^56[0-9]{4}$');
alter table public.orders drop constraint if exists orders_pincode_check;
alter table public.orders add constraint orders_pincode_check check (pincode ~ '^56[0-9]{4}$');
alter table public.orders add column if not exists location_url text;
-- partly_delivered (Bharath's request, 2026-12-07): part of the order has been delivered and the
-- rest comes later, in the same order (see orders_before_update).
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('placed', 'confirmed', 'harvesting', 'out_for_delivery', 'partly_delivered', 'delivered', 'cancelled'));

-- Delivered orders stay on every admin's shared "Open" list (so there's time to notify the customer
-- first), until any admin taps "Completed" (owner's rule, 2026-12-08: it was a local, per-phone
-- thing before, so one admin's phone could still show it after another's had already completed it).
-- Cleared by orders_before_update whenever the order leaves 'delivered' (e.g. Undo), so a re-delivery
-- shows up to be completed again.
alter table public.orders add column if not exists completed_at timestamptz;

create index if not exists orders_user_id_idx on public.orders (user_id, created_at desc);

-- ─────────────────────────────────────────────────────────────
-- 6. App settings (one row): the farm's public contact details, editable by any admin
-- in the app's Farm → Settings. The app reads them live; the landing site reads them
-- when it is built (so its build fails, keeping the last good version live, if they're missing).
-- ─────────────────────────────────────────────────────────────
create table if not exists public.app_settings (
  id               int primary key default 1 check (id = 1),
  whatsapp_number  text,                      -- digits with country code, e.g. 919876543210
  updated_at       timestamptz not null default now()
);

alter table public.app_settings add column if not exists contact_phone text;  -- as shown, e.g. +91 98765 43210
alter table public.app_settings add column if not exists contact_email text;
alter table public.app_settings add column if not exists location      text;  -- e.g. Channapatna, Karnataka
alter table public.app_settings add column if not exists instagram     text;  -- handle without @
alter table public.app_settings add column if not exists youtube       text;  -- channel handle without @, or a full youtube.com link
-- Where the produce is grown, shown in each product's ⓘ info, e.g. "Sogalapalya, Channapatna".
alter table public.app_settings add column if not exists harvest_place text;
-- No longer used (2026-12-06): it was one date-and-time fee for every area that charged for
-- delivery; now each area has its own (delivery_zones.scheduled_fee). Kept so app versions from
-- before that still load; it can be dropped once they're gone.
alter table public.app_settings add column if not exists scheduled_delivery_fee numeric(10,2) not null default 300;
-- How much produce sold by the kilo may weigh more or less than ordered, ± percent (owner's choice,
-- 2026-12-08: 10 for everything). Until Bharath weighs it at harvest, the bill shows 500 g of bananas
-- as 450–550 g. Each order keeps the value it was placed with (orders_before_insert). Admins change
-- it in Farm → Settings.
alter table public.app_settings add column if not exists weigh_margin int not null default 10;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_settings_weigh_margin') then
    alter table public.app_settings add constraint app_settings_weigh_margin check (weigh_margin between 0 and 50);
  end if;
end $$;

-- The farm's UPI ID ("virtual payment address"), e.g. 9535001169@upi (Bharath's request, 2026-12-08):
-- shown as a QR code in Account (admins only), and on the "Out for delivery" / "Delivered" WhatsApp
-- messages, so a customer can pay straight into it from their own UPI app. No payment gateway and
-- nothing charged by the app: the QR and the link only open the customer's own UPI app, filled in.
alter table public.app_settings add column if not exists upi_id text check (upi_id ~ '^[A-Za-z0-9.+_-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,64}$');
alter table public.app_settings drop constraint if exists app_settings_upi_id_check;
alter table public.app_settings add constraint app_settings_upi_id_check check (upi_id ~ '^[A-Za-z0-9.+_-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,64}$');

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- A Google Maps link to the harvest place: the website's farmer section links to it, and the app's
-- ⓘ "Grown and harvested at …" opens it. Set to the owner's link (Sogalapalya, 2026-12-06) when the
-- column is added; admins change it in Farm → Settings. Only web links (https://).
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'app_settings' and column_name = 'harvest_map_url') then
    alter table public.app_settings add column harvest_map_url text check (harvest_map_url ~ '^https://');
    update public.app_settings set harvest_map_url = 'https://maps.app.goo.gl/RJaq5qXMZ8BmVdaw6' where id = 1;
  end if;
end $$;

-- Fill in each area's date-and-time fee the first time (rows where it's still empty): the owner's
-- ₹25 for Channapatna and Ramanagara; elsewhere what the old single setting charged (free areas
-- stay free). From then on admins set them in Farm → Settings → Delivery.
update public.delivery_zones z
   set scheduled_fee = case when z.name in ('Channapatna', 'Ramanagara') then 25
                            when z.fee > 0 then coalesce((select s.scheduled_delivery_fee from public.app_settings s where s.id = 1), z.fee)
                            else 0 end
 where z.scheduled_fee is null;
alter table public.delivery_zones alter column scheduled_fee set default 0;
alter table public.delivery_zones alter column scheduled_fee set not null;

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────

-- Is the signed-in user a farm admin? Only once they've set their own password, so knowing an
-- admin's (public) phone number is never enough.
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select is_admin and password_set from public.profiles where id = auth.uid()), false);
$$;

-- How much one "+" adds, by unit, the same for every product (owner's rule, 2026-12-06):
-- 250 g at a time by weight; whole bunches, dozens, pieces and packs. The app has the same
-- table (UNIT_STEP in apps/mobile/src/lib/types.ts); orders must come in these steps.
create or replace function public.unit_step(p_unit text)
returns numeric
language sql immutable
as $$
  select (case p_unit when 'kg' then 0.25 when 'g' then 250 when 'litre' then 0.5 else 1 end)::numeric;
$$;

-- An amount as the app writes it (qtyLabel in apps/mobile/src/lib/format.ts), for messages:
-- "500 g", "1.25 kg", "2 bunches", "1 dozen".
create or replace function public.qty_label(p_qty numeric, p_unit text)
returns text
language sql immutable
as $$
  select case
    when p_unit = 'kg' and p_qty < 1 then trim_scale(p_qty * 1000) || ' g'
    when p_unit = 'g' and p_qty >= 1000 then trim_scale(p_qty / 1000) || ' kg'
    when p_qty <> 1 and p_unit = 'bunch' then trim_scale(p_qty) || ' bunches'
    when p_qty <> 1 and p_unit in ('piece', 'pack', 'litre') then trim_scale(p_qty) || ' ' || p_unit || 's'
    else trim_scale(p_qty) || ' ' || p_unit
  end;
$$;

-- Keep updated_at fresh
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- Create a profile automatically when someone signs up. The phone number comes from the
-- account itself (not from what the app sends), so nobody can claim someone else's number.
-- The pin code comes from the sign-up form (kept only if it's a valid one: 6 digits, starting with 56).
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, pincode)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.email like '%@phone.ahalyaorganics.app'
         then split_part(new.email, '@', 1)
         else new.raw_user_meta_data ->> 'phone' end,
    case when new.raw_user_meta_data ->> 'pincode' ~ '^56[0-9]{4}$'
         then new.raw_user_meta_data ->> 'pincode' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Is this password hash the one derived from the phone number (i.e. "no password of their own")?
create or replace function public.is_phone_password(p_email text, p_hash text)
returns boolean
language plpgsql stable set search_path = public
as $$
begin
  if p_hash is null or p_hash = '' then
    return false;
  end if;
  return p_hash = extensions.crypt('ahalya-phone-' || split_part(p_email, '@', 1), p_hash);
exception when others then
  return false;   -- not a hash crypt() understands
end;
$$;

revoke all on function public.is_phone_password(text, text) from public, anon, authenticated;

-- Only farm admins may have a password of their own. Without this, anyone who signs in with a
-- customer's number could set a password and lock the customer out of their account.
create or replace function public.guard_own_password()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(new.encrypted_password, '') <> ''
     and not public.is_phone_password(new.email, new.encrypted_password)
     and not coalesce((select is_admin from public.profiles where id = new.id), false) then
    raise exception 'Only farm admins can set a password.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_own_password on auth.users;
create trigger guard_own_password before update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.guard_own_password();

-- When an account's password changes, record whether it's now its own password (admins) or
-- still the one derived from the phone number (customers; also what a reset puts back).
create or replace function public.sync_password_set()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.profiles
     set password_set = coalesce(new.encrypted_password, '') <> ''
       and not public.is_phone_password(new.email, new.encrypted_password)
   where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_password_change on auth.users;
create trigger on_auth_password_change after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.sync_password_set();

-- Sign-in screen: what to do with a mobile number.
--   'invalid'  not a 10-digit Indian mobile number
--   'new'      no account yet, or a deleted one → create one (signing up brings a deleted one back)
--   'phone'    customer → signs in with the number alone
--   'password' has its own password (admin) → ask for it
create or replace function public.login_kind(p_phone text)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  uid uuid;
  has_password boolean;
  gone boolean;
begin
  if p_phone is null or p_phone !~ '^[6-9][0-9]{9}$' then
    return 'invalid';
  end if;
  select u.id, coalesce(p.password_set, false), coalesce(p.deleted, 0) = 1 into uid, has_password, gone
    from auth.users u
    left join public.profiles p on p.id = u.id
   where u.email = p_phone || '@phone.ahalyaorganics.app';
  if uid is null or gone then
    return 'new';
  end if;
  return case when has_password then 'password' else 'phone' end;
end;
$$;

revoke all on function public.login_kind(text) from public;
grant execute on function public.login_kind(text) to anon, authenticated;

-- Farm → Settings → Admins: an admin makes another account an admin (or removes one).
-- Removing an admin also clears their password, so they sign in with their number alone again.
-- (That's also how to reset an admin's forgotten password: remove them, then add them again.)
create or replace function public.set_admin(p_phone text, p_make boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  target uuid;
begin
  if not public.is_admin() then
    raise exception 'Only farm admins can do this.';
  end if;
  select id into target from public.profiles where phone = p_phone and deleted = 0;
  if target is null then
    raise exception 'No account with mobile number %. Ask them to sign up in the app first.', p_phone;
  end if;
  if not p_make and target = auth.uid() then
    raise exception 'You can''t remove yourself as an admin.';
  end if;
  update public.profiles set is_admin = p_make where id = target;
  if not p_make then
    update auth.users
       set encrypted_password = extensions.crypt('ahalya-phone-' || p_phone, extensions.gen_salt('bf'))
     where id = target and email = p_phone || '@phone.ahalyaorganics.app';
  end if;
end;
$$;

revoke all on function public.set_admin(text, boolean) from public, anon;
grant execute on function public.set_admin(text, boolean) to authenticated;

-- "Delete my account" button (required by Google Play). Owner's rule, 2026-12-07: the account is
-- switched off (deleted = 1), not removed. Everything but the mobile number is erased: name, address,
-- area, pin code, map link, what was given at sign-up, admin rights, the password and every order.
-- With no password nobody can sign in to it; signing up again with the number brings it back
-- (restore_account).
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  delete from public.orders where user_id = me;
  update public.profiles
     set deleted = 1, full_name = '', address = null, area = null, pincode = null, location_url = null, is_admin = false
   where id = me;
  update auth.users set encrypted_password = '', raw_user_meta_data = '{}'::jsonb where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Signing up with the number of a deleted account brings that same account back (deleted = 0), with
-- the name and pin code just given and the password derived from the number, so it then signs in
-- like any customer. It never touches an account in use. Returns whether it brought one back.
create or replace function public.restore_account(p_phone text, p_full_name text, p_pincode text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid;
begin
  if p_phone is null or p_phone !~ '^[6-9][0-9]{9}$' then
    return false;
  end if;
  select p.id into uid
    from public.profiles p
    join auth.users u on u.id = p.id
   where u.email = p_phone || '@phone.ahalyaorganics.app' and p.deleted = 1;
  if uid is null then
    return false;
  end if;
  if coalesce(btrim(p_full_name), '') = '' then
    raise exception 'Please tell us your name.';
  end if;
  if p_pincode is null or p_pincode !~ '^56[0-9]{4}$' then
    raise exception 'Please enter your 6-digit pin code. It starts with 56.';
  end if;
  update public.profiles set deleted = 0, full_name = btrim(p_full_name), pincode = p_pincode where id = uid;
  update auth.users
     set encrypted_password = extensions.crypt('ahalya-phone-' || p_phone, extensions.gen_salt('bf'))
   where id = uid;
  return true;
end;
$$;

revoke all on function public.restore_account(text, text, text) from public;
grant execute on function public.restore_account(text, text, text) to anon, authenticated;

-- Every new order is checked and completed here, never trusted from the app:
-- items rebuilt from the products table (name, unit, price), quantities checked (in the unit the
-- product is sold by now, whole steps of unit_step, and at least the product's min_qty), delivery
-- fee taken from the farm's own areas and settings.
-- Each item also keeps how it will be weighed at harvest (Bharath's request, 2026-12-08), for the
-- bill's range until then (apps/mobile/src/lib/pricing.ts):
--   kind:  solo, group or leaf (see "Weighing" below);
--   vary:  sold by weight (everything but greens): ± percent (app_settings.weigh_margin);
--   none:  greens: exact.
create or replace function public.orders_before_insert()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  clean jsonb := '[]'::jsonb;
  item  jsonb;
  prod  public.products%rowtype;
  qty   numeric;
  zone_fee numeric;
  zone_scheduled_fee numeric;
  prof_pin text;
  prof_loc text;
  margin int;
  weighing jsonb;
begin
  select s.weigh_margin into margin from public.app_settings s where s.id = 1;
  margin := coalesce(margin, 10);

  -- A deleted account can't order, e.g. from a phone still signed in after it was deleted on another.
  if exists (select 1 from public.profiles where id = new.user_id and deleted = 1) then
    raise exception 'This account was deleted. Sign in again with your number to bring it back.';
  end if;

  if jsonb_typeof(new.items) is distinct from 'array' or jsonb_array_length(new.items) = 0 then
    raise exception 'Your cart is empty.';
  end if;

  for item in select * from jsonb_array_elements(new.items) loop
    select * into prod from public.products where id = (item ->> 'product_id')::bigint;
    if not found or not prod.available or not prod.shown then
      raise exception 'Sorry, % is no longer available. Please check your cart.', coalesce(prod.name, item ->> 'name', 'an item');
    end if;
    -- Sold another way since it went in the cart (by the kg, not by the piece): its amount meant
    -- something else ("2 pieces" isn't 2 kg, 500 g isn't 500 kg), so it's added again. The app sends
    -- the unit it showed (2026-12-08); older versions send none, and aren't checked.
    if item ->> 'unit' is not null and item ->> 'unit' <> prod.unit then
      raise exception '% is sold % now: please add it again.', prod.name,
        case prod.unit when 'g' then 'by weight' else 'by the ' || prod.unit end;
    end if;
    qty := (item ->> 'qty')::numeric;
    -- At least one step, in whole steps: 250 g, 500 g…; 1, 2 bunches… (never half a bunch).
    if qty is null or qty <= 0 or qty % public.unit_step(prod.unit) <> 0 then
      raise exception 'Please check the quantity of %.', prod.name;
    end if;
    -- Never less than the product's minimum: papaya from 1 kg (owner's rule, 2026-12-08).
    if qty < coalesce(prod.min_qty, 0) then
      raise exception '% starts at %. Please check your cart.', prod.name, public.qty_label(prod.min_qty, prod.unit);
    end if;
    weighing := case
      when prod.kind = 'leaf' then '{}'::jsonb
      when prod.unit in ('kg', 'g') then jsonb_build_object('vary', margin)
      else '{}'::jsonb end;
    clean := clean || (jsonb_build_object(
      'product_id', prod.id, 'name', prod.name, 'emoji', prod.emoji,
      'unit', prod.unit, 'qty', qty, 'price', prod.price, 'kind', prod.kind) || weighing);
  end loop;

  new.items := clean;
  new.total_estimate := (select coalesce(sum((x ->> 'price')::numeric * (x ->> 'qty')::numeric), 0)
                           from jsonb_array_elements(clean) x);
  new.created_at := now();

  select fee, scheduled_fee into zone_fee, zone_scheduled_fee from public.delivery_zones where name = new.delivery_zone;
  if not found then
    raise exception 'Please choose a delivery area.';
  end if;

  if new.delivery_date is not null then
    if new.delivery_date < (now() at time zone 'Asia/Kolkata')::date then
      raise exception 'Please choose a delivery date from today onwards.';
    end if;
    -- A chosen date & time costs the area's own date-and-time fee (owner's rule, 2026-12-06:
    -- Channapatna and Ramanagara ₹25, Bangalore ₹300).
    new.delivery_fee := zone_scheduled_fee;
  else
    new.delivery_slot := null;
    new.delivery_fee := zone_fee;
  end if;

  -- Pin code: the one given at checkout, else the customer's own; their map link, always from
  -- their profile (never from the app).
  select p.pincode, p.location_url into prof_pin, prof_loc from public.profiles p where p.id = new.user_id;
  new.pincode := coalesce(nullif(new.pincode, ''), prof_pin);
  new.location_url := prof_loc;

  return new;
end;
$$;

drop trigger if exists orders_check on public.orders;
create trigger orders_check before insert on public.orders
  for each row execute function public.orders_before_insert();

-- Partial delivery (Bharath's request, 2026-12-07). While harvesting, an admin can keep part of an
-- item back for a later delivery: 250 g of a 500 g banana, or all of it. It stays the same order,
-- with the same number. Besides what was ordered (qty), an item can carry:
--   later: kept back from the delivery being harvested now;
--   done:  already delivered, in an earlier delivery.
-- This delivery = qty − done − later. "Mark delivered" with anything kept back makes the order
-- partly_delivered; "Start harvesting" then brings the rest, which can be split again. From
-- partly_delivered, "delivered" closes the order without the rest (it isn't coming).
--   actual:       what this delivery weighed, typed by Bharath while harvesting (kg; grams for
--                 something sold by the gram).
-- Once a split order's delivery is made, its weight moves to what's delivered, so the next delivery
-- starts unweighed and the bill keeps both (2026-12-08):
--   done_actual:  what the deliveries made so far weighed, of those that were weighed;
--   done_weighed: how much of `done` that covers (in the item's own unit: kg, pieces…).
-- Plain orders are never touched: their items stay exactly as placed (plus `actual`).
create or replace function public.orders_before_update()
returns trigger
language plpgsql set search_path = public
as $$
declare
  i          int;
  o          jsonb;
  n          jsonb;
  qty        numeric;
  done       numeric;
  later      numeric;
  actual     numeric;
  item_fixed jsonb;
  fixed      jsonb := '[]'::jsonb;
  this_delivery numeric;
  kept       numeric := 0;
begin
  -- 0. "Completed" (orders.completed_at) only means something for a delivered order, shared across
  -- every admin's phone. Leaving 'delivered' (e.g. Undo) clears it, so a re-delivery of the same
  -- order shows up to be completed again, instead of vanishing from the Open list at once.
  if new.status is distinct from 'delivered' then
    new.completed_at := null;
  end if;

  -- 1. Only `later` and `actual` can change while harvesting; everything else is locked.
  if new.items is distinct from old.items then
    if old.status <> 'harvesting' or new.status <> 'harvesting' then
      raise exception 'Part of an order can only be kept for later while it''s being harvested.';
    end if;
    if jsonb_typeof(new.items) is distinct from 'array' or jsonb_array_length(new.items) <> jsonb_array_length(old.items) then
      raise exception 'Items can''t be added to or taken off an order, only kept for later.';
    end if;
    for i in 0 .. jsonb_array_length(old.items) - 1 loop
      o := old.items -> i;
      n := new.items -> i;
      if (n - ARRAY['later', 'actual']) is distinct from (o - ARRAY['later', 'actual']) then
        raise exception 'Only the amount kept for later (or the actual weight) can change.';
      end if;
      qty    := (o ->> 'qty')::numeric;
      done   := coalesce((o ->> 'done')::numeric, 0);
      later  := coalesce((n ->> 'later')::numeric, 0);
      actual := (n ->> 'actual')::numeric;
      if later < 0 or later > qty - done or later % public.unit_step(o ->> 'unit') <> 0 then
        raise exception 'Please check how much % is kept for later.', o ->> 'name';
      end if;
      if actual is not null and actual < 0 then
        raise exception 'Actual weight for % cannot be negative.', o ->> 'name';
      end if;
      -- Build fixed item from old: apply later, then actual.
      item_fixed := case when later = 0 then o - 'later' else o || jsonb_build_object('later', later) end;
      item_fixed := case when actual is null then item_fixed - 'actual' else item_fixed || jsonb_build_object('actual', actual) end;
      fixed := fixed || item_fixed;
    end loop;
    new.items := fixed;
  end if;

  -- 2. Every delivery takes something.
  if new.status = 'out_for_delivery' and old.status = 'harvesting' then
    select coalesce(sum((x ->> 'qty')::numeric - coalesce((x ->> 'done')::numeric, 0) - coalesce((x ->> 'later')::numeric, 0)), 0)
      into this_delivery from jsonb_array_elements(new.items) x;
    if this_delivery <= 0 then
      raise exception 'Nothing is left for this delivery. Bring something back with +, or cancel the order.';
    end if;
  end if;

  -- 3. Delivered with something kept back: partly delivered, the rest still to come.
  if new.status = 'delivered' and old.status = 'out_for_delivery'
     and exists (select 1 from jsonb_array_elements(new.items) x where x ? 'later' or x ? 'done') then
    fixed := '[]'::jsonb;
    for n in select * from jsonb_array_elements(new.items) loop
      qty    := (n ->> 'qty')::numeric;
      done   := coalesce((n ->> 'done')::numeric, 0);
      later  := coalesce((n ->> 'later')::numeric, 0);
      actual := (n ->> 'actual')::numeric;
      item_fixed := ((n - 'later') - 'actual') || jsonb_build_object('done', qty - later);
      if actual is not null and qty - done - later > 0 then
        item_fixed := item_fixed || jsonb_build_object(
          'done_actual',  coalesce((n ->> 'done_actual')::numeric, 0) + actual,
          'done_weighed', coalesce((n ->> 'done_weighed')::numeric, 0) + (qty - done - later));
      end if;
      fixed := fixed || item_fixed;
      kept  := kept + later;
    end loop;
    new.items := fixed;
    if kept > 0 then
      new.status := 'partly_delivered';
    end if;
  end if;

  -- 4. Part of it reached the customer: it can be finished or closed, not cancelled.
  if old.status = 'partly_delivered' and new.status not in ('partly_delivered', 'harvesting', 'delivered') then
    raise exception 'Part of this order is delivered already: close it instead of cancelling it.';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_update_check on public.orders;
create trigger orders_update_check before update on public.orders
  for each row execute function public.orders_before_update();

-- ─────────────────────────────────────────────────────────────
-- Security: Row Level Security
-- ─────────────────────────────────────────────────────────────
alter table public.categories     enable row level security;
alter table public.products       enable row level security;
alter table public.profiles       enable row level security;
alter table public.orders         enable row level security;
alter table public.delivery_zones enable row level security;

-- Categories, products, delivery areas: anyone can read; only admins can change.
drop policy if exists "categories: anyone can read" on public.categories;
create policy "categories: anyone can read" on public.categories
  for select to anon, authenticated using (true);

drop policy if exists "categories: admin can write" on public.categories;
create policy "categories: admin can write" on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Products hidden from the shop are only for admins: customers, signed-out visitors and the
-- website's build never get them (so older app versions hide them too).
drop policy if exists "products: anyone can read" on public.products;
create policy "products: anyone can read" on public.products
  for select to anon, authenticated using (shown or public.is_admin());

drop policy if exists "products: admin can write" on public.products;
create policy "products: admin can write" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "delivery zones: anyone can read" on public.delivery_zones;
create policy "delivery zones: anyone can read" on public.delivery_zones
  for select to anon, authenticated using (true);

drop policy if exists "delivery zones: admin can write" on public.delivery_zones;
create policy "delivery zones: admin can write" on public.delivery_zones
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke insert, update, delete on public.categories, public.products, public.delivery_zones from anon;

-- Profiles: customers see and edit only their own; admins see everyone.
drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Customers may only edit these columns: not is_admin, not password_set, and not phone (it's their login).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, address, area, pincode, location_url) on public.profiles to authenticated;

-- Territories: admins only (customers never need them).
alter table public.territories enable row level security;

drop policy if exists "territories: admins only" on public.territories;
create policy "territories: admins only" on public.territories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.territories from anon;

-- Orders: customers create and see their own; admins see all and update status.
drop policy if exists "orders: insert own" on public.orders;
create policy "orders: insert own" on public.orders
  for insert to authenticated with check (user_id = auth.uid() and status = 'placed');

drop policy if exists "orders: read own or admin" on public.orders;
create policy "orders: read own or admin" on public.orders
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "orders: admin can update" on public.orders;
create policy "orders: admin can update" on public.orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Nobody can delete orders from the app; logged-out visitors can't touch them at all.
revoke insert, update, delete on public.orders from anon;
revoke delete on public.orders from authenticated;

-- ─────────────────────────────────────────────────────────────
-- Push notification tokens (one row per phone that's registered for push; Bharath's request,
-- 2026-12-11: a notification for every status change, customer and admin side, plus a daily
-- 6 am harvest/delivery summary for admins). Expo's push service needs just this token, free.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.push_tokens (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  token       text not null unique,
  created_at  timestamptz not null default now()
);

alter table public.push_tokens enable row level security;

drop policy if exists "push_tokens: own only" on public.push_tokens;
create policy "push_tokens: own only" on public.push_tokens
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.push_tokens from anon;

-- Sending a push happens outside PostgREST (an Edge Function, reading tokens with the service role,
-- which bypasses RLS), so customers and admins never see each other's tokens or anyone else's.

-- pg_net (call a URL from SQL) and pg_cron (run SQL on a schedule) are both included free on every
-- Supabase project; enabling them costs nothing. Wrapped so a local test database without them
-- (PGlite has neither) just skips this part instead of failing the whole file.
do $$
begin
  execute 'create extension if not exists pg_net with schema extensions';
exception when others then
  raise notice 'pg_net not available here (fine on a local test database): %', sqlerrm;
end $$;

do $$
begin
  execute 'create extension if not exists pg_cron with schema extensions';
exception when others then
  raise notice 'pg_cron not available here (fine on a local test database): %', sqlerrm;
end $$;

-- The Edge Functions below check this same secret on every call, so nothing but this database (and
-- whoever has the Supabase dashboard) can trigger a push. Its value is never put in this file — it's
-- set once, directly on live, with: select vault.create_secret('<a random string>', 'push_notify_secret');
-- and the same string is set as the PUSH_NOTIFY_SECRET env var on both Edge Functions.
create or replace function public.notify_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
begin
  if new.status is distinct from old.status then
    -- Never let a notification problem (pg_net/vault missing, as on a local test database, or the
    -- Edge Function being down) block the real status change underneath it.
    begin
      select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_notify_secret' limit 1;
      if secret is not null then
        perform net.http_post(
          url := 'https://topqxalgidpzynjwbsyn.functions.supabase.co/order-status-notify',
          headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret),
          body := jsonb_build_object('order_id', new.id, 'old_status', old.status, 'new_status', new.status)
        );
      end if;
    exception when others then
      raise notice 'order status push not sent (ok on a local test database): %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_notify_status on public.orders;
create trigger orders_notify_status after update on public.orders
  for each row execute function public.notify_order_status_change();

-- The 6 am summary: unschedule any earlier copy of the job first, so re-running this file never ends
-- up with two. 30 0 * * * (UTC) is 6:00 am IST. Both wrapped the same way, for the same reason.
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'daily-harvest-digest';
exception when others then null;
end $$;

do $$
begin
  perform cron.schedule(
    'daily-harvest-digest',
    '30 0 * * *',
    $cron$
      select net.http_post(
        url := 'https://topqxalgidpzynjwbsyn.functions.supabase.co/daily-harvest-digest',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_notify_secret' limit 1)
        )
      );
    $cron$
  );
exception when others then
  raise notice 'pg_cron not available here (fine on a local test database): %', sqlerrm;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Product photos (Storage bucket, publicly viewable, admin uploads)
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('product-photos', 'product-photos', true)
on conflict (id) do nothing;

drop policy if exists "product-photos: admin upload" on storage.objects;
create policy "product-photos: admin upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-photos' and public.is_admin());

drop policy if exists "product-photos: admin update" on storage.objects;
create policy "product-photos: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'product-photos' and public.is_admin());

drop policy if exists "product-photos: admin delete" on storage.objects;
create policy "product-photos: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'product-photos' and public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- App settings security
-- ─────────────────────────────────────────────────────────────
alter table public.app_settings enable row level security;

drop policy if exists "settings: anyone can read" on public.app_settings;
create policy "settings: anyone can read" on public.app_settings
  for select to anon, authenticated using (true);

drop policy if exists "settings: admin can update" on public.app_settings;
create policy "settings: admin can update" on public.app_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke insert, delete on public.app_settings from anon, authenticated;

drop trigger if exists app_settings_touch on public.app_settings;
create trigger app_settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Realtime: customers see status changes instantly, admins see new orders instantly.
-- (Row Level Security still applies to what each person receives.)
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Starting product list (only added when the table is empty). Papaya from 1 kg (owner's rule, 2026-12-08).
-- ─────────────────────────────────────────────────────────────
insert into public.products (name, category, unit, price, step, available, emoji, note, sort_order, min_qty)
select * from (values
  ('Wood Apple',     'Fruits',     'kg',    42::numeric,  0.25::numeric, true, '🌰', 'Bael / belada hannu',          10, null::numeric),
  ('Banana',         'Fruits',     'kg',    27,           0.25,          true, '🍌', 'Naturally ripened',            20, null),
  ('Papaya',         'Fruits',     'kg',    34,           0.25,          true, '🍈', 'Farm-ripened',                 30, 1),
  ('Coconut',        'Fruits',     'kg',    57,           0.25,          true, '🥥', 'Fresh coconut',                40, null),
  ('Naati Onions',   'Vegetables', 'kg',    120,          0.25,          true, '🧅', 'Country onions',               50, null),
  ('Banana Stem',    'Vegetables', 'kg',    50,           0.25,          true, '🎋', 'Tender inner stem',            60, null),
  ('Banana Flower',  'Vegetables', 'kg',    18,           0.25,          true, '🌺', 'Fresh banana blossom',         70, null),
  ('Mushroom',       'Vegetables', 'kg',    200,          0.25,          true, '🍄', 'Fresh mushrooms',              80, null),
  ('Curry Leaves',   'Greens',     'bunch', 16,           1,             true, '🌿', 'Sold per bunch (kattu)',       90, null),
  ('Kopra',          'Dry Goods',  'kg',    350,          0.25,          true, '🥥', 'Dried coconut',               100, null)
) as v(name, category, unit, price, step, available, emoji, note, sort_order, min_qty)
where not exists (select 1 from public.products);

-- Every product's step is its unit's (the app no longer lets admins set it). Brings older rows
-- (0.5 kg) into line; changes nothing on a re-run.
update public.products set step = public.unit_step(unit) where step is distinct from public.unit_step(unit);

-- ─────────────────────────────────────────────────────────────
-- What the ⓘ button shows: exactly three short bullet points per product, never a paragraph
-- (owner's rule, 2026-12-06). Admins write them in the app (Farm → Products → a product).
-- The first time this runs, every product gets three to start from: what it is, how it's grown,
-- and a tip; admins can change them. Later runs keep whatever the admins wrote.
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'products' and column_name = 'points') then
    alter table public.products add column points text[];

    update public.products p set points = v.points
    from (values
      ('Wood Apple',    array['Belada hannu, picked from the tree for your order.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Crack the hard shell and scoop out the pulp: lovely as juice or chutney.']),
      ('Banana',        array['Ripened the natural way, with nothing to speed it up.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Keep at room temperature; the fridge turns the skin black.']),
      ('Papaya',        array['Ripened on the farm, not in a ripening room.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Ready to eat when it gives a little to a gentle press.']),
      ('Coconut',       array['Fresh coconuts from the farm.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Keep whole in a cool, dry place; once opened, refrigerate and use within a few days.']),
      ('Naati Onions',  array['Naati (country) onions: small, with a stronger flavour than market onions.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Store in a dry, airy basket, away from potatoes.']),
      ('Banana Stem',   array['The tender inner stem, cut fresh from our banana plants.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Drop the chopped pieces into buttermilk or water so they stay white.']),
      ('Banana Flower', array['Fresh banana blossom from our banana plants.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Remove the outer petals and the hard stamen from each floret before cooking.']),
      ('Mushroom',      array['Fresh mushrooms, sent straight from the farm.',
                              'No chemical sprays.',
                              'Keep in a paper bag in the fridge and use within two or three days.']),
      ('Curry Leaves',  array['Sold by the bunch (kattu), cut fresh for your order.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Wrapped in a dry cloth in the fridge, they stay fresh for over a week.']),
      ('Kopra',         array['Dried coconut (kopra) from the farm.',
                              'Grown without synthetic pesticides or chemical fertilisers.',
                              'Keep in an airtight jar in a cool, dry place.'])
    ) as v(name, points)
    where p.name = v.name;

    -- Anything else gets the farm's three general points.
    update public.products set points = array[
      'Grown on our farm without synthetic pesticides or chemical fertilisers.',
      'Picked fresh for your order, never out of cold storage.',
      'Washed, sorted by hand and packed with as little plastic as we can.']
    where points is null;
  end if;
end $$;

-- A product added by an app version from before the rule gets the farm's general points.
alter table public.products alter column points set default array[
  'Grown on our farm without synthetic pesticides or chemical fertilisers.',
  'Picked fresh for your order, never out of cold storage.',
  'Washed, sorted by hand and packed with as little plastic as we can.'];
alter table public.products alter column points set not null;

-- Exactly three, none blank, each short enough to read as a bullet point.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_three_points') then
    alter table public.products add constraint products_three_points check (
      cardinality(points) = 3
      and coalesce(points[1] ~ '\S' and points[2] ~ '\S' and points[3] ~ '\S', false)
      and char_length(points[1]) <= 140 and char_length(points[2]) <= 140 and char_length(points[3]) <= 140);
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Weighing (Bharath's request, 2026-12-08). Every product is one of three kinds:
--   solo:  one big piece at a time: papaya, coconut, banana stem, banana flower;
--   group: many at a time: bananas, wood apple, onions, mushroom, kopra;
--   leaf:  greens, never weighed.
-- Solo and group produce is sold by weight (see products_sold_by_weight below) and weighed at
-- harvest: Farm → Orders has an Actual box for it, and until then the bill shows a range. Set from
-- the names the first time this runs (anything else is group, greens are leaf); later runs keep what
-- the admins chose in Farm → Products.
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'products' and column_name = 'kind') then
    alter table public.products add column kind text not null default 'group'
      constraint products_kind check (kind in ('solo', 'group', 'leaf'));
    update public.products set kind = case
      when name in ('Papaya', 'Coconut', 'Banana Stem', 'Banana Flower') then 'solo'
      when category = 'Greens' or name = 'Curry Leaves' then 'leaf'
      else 'group' end;
  end if;
end $$;

-- No pieces priced by the kilo any more (owner's request, 2026-12-08 afternoon: "I don't want it piece
-- wise, I want it gram wise only"). The weight of one piece (piece_min_g / piece_max_g, added that
-- morning) is gone; it was never set on any product, so nothing is lost.
alter table public.products drop constraint if exists products_piece_weight;
alter table public.products drop column if exists piece_min_g;
alter table public.products drop column if exists piece_max_g;

-- Everything but greens is sold by weight (same request): customers pick 250 g at a time (Papaya from
-- 1 kg), and Bharath types what it weighed at harvest. Greens (leaf) are sold by the bunch, or any
-- other way, and never weighed. Papaya, Wood Apple and Coconut had been switched to "by the piece"
-- that morning: they go back to the kilo at the price they had (₹ per kg before then), Papaya from
-- 1 kg. Only rows not sold by weight change, so a re-run keeps whatever the admins set since.
update public.products
   set unit = 'kg', step = public.unit_step('kg'), min_qty = case when name = 'Papaya' then 1 end
 where kind <> 'leaf' and unit not in ('kg', 'g');
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_sold_by_weight') then
    alter table public.products add constraint products_sold_by_weight check (kind = 'leaf' or unit in ('kg', 'g'));
  end if;
end $$;

-- A minimum is whole steps: 1, 1.25, 1.5 kg…; 2 bunches (never 1.1 kg or half a bunch), so the
-- shop's first "Add" is an amount an order can have. One set before this rule goes up to the next step.
update public.products
   set min_qty = ceil(min_qty / public.unit_step(unit)) * public.unit_step(unit)
 where min_qty % public.unit_step(unit) <> 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_min_qty_steps') then
    alter table public.products add constraint products_min_qty_steps check (min_qty is null or min_qty % public.unit_step(unit) = 0);
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- The first admin (after they've signed up in the app with their mobile number;
-- replace the number and run this line on its own). They then set their password in
-- the app's Farm tab, and from there can add other admins themselves (Farm → Settings → Admins).
--
--   update public.profiles set is_admin = true where phone = '9876543210';
-- ─────────────────────────────────────────────────────────────
