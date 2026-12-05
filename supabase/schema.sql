-- Ahalya Organics · Farm to Family
-- Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in
--
-- Complete database setup. Paste this whole file into
-- Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run more than once.
--
-- Tables
--   products  – what Bharath sells (edit in Table Editor; anyone can read)
--   profiles  – one row per customer, created automatically on sign-up
--   orders    – a copy of every order placed in the app (then sent via WhatsApp)

-- ─────────────────────────────────────────────────────────────
-- 1. Products
-- ─────────────────────────────────────────────────────────────
create table if not exists public.products (
  id          bigint generated always as identity primary key,
  name        text          not null,
  category    text          not null default 'Vegetables',
  unit        text          not null default 'kg'
              check (unit in ('kg', 'g', 'bunch', 'dozen', 'piece', 'litre', 'pack')),
  price       numeric(10,2) not null check (price >= 0),          -- ₹ per unit
  step        numeric(10,2) not null default 1 check (step > 0),  -- how much one "+" tap adds
  available   boolean       not null default true,                -- false = "Out of stock"
  emoji       text,                                               -- shown when there is no photo
  photo_url   text,                                               -- from the product-photos bucket
  note        text,                                               -- short line under the name
  sort_order  int           not null default 0,                   -- lower shows first
  created_at  timestamptz   not null default now(),
  updated_at  timestamptz   not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- 2. Customer profiles
-- ─────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  address     text,
  area        text,
  is_admin    boolean not null default false,   -- true for Bharath only (see bottom)
  created_at  timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- 3. Orders (snapshot of the cart at the moment "Place order" is tapped)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.orders (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  items           jsonb not null,            -- [{product_id, name, unit, qty, price}]
  total_estimate  numeric(10,2) not null default 0,
  status          text not null default 'placed'
                  check (status in ('placed', 'confirmed', 'harvesting', 'out_for_delivery', 'delivered', 'cancelled')),
  delivery_name   text,
  phone           text,
  address         text,
  note            text,
  created_at      timestamptz not null default now()
);

create index if not exists orders_user_id_idx on public.orders (user_id, created_at desc);

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────

-- Is the signed-in user an admin (Bharath)?
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- Keep products.updated_at fresh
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

-- Create a profile automatically when someone signs up.
-- The app passes full_name and phone as sign-up metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- "Delete my account" button (required by Google Play).
-- Removes the login, profile and order history.
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Security: Row Level Security
-- ─────────────────────────────────────────────────────────────
alter table public.products enable row level security;
alter table public.profiles enable row level security;
alter table public.orders   enable row level security;

-- Products: anyone can browse; only admins can change.
drop policy if exists "products: anyone can read" on public.products;
create policy "products: anyone can read" on public.products
  for select to anon, authenticated using (true);

drop policy if exists "products: admin can write" on public.products;
create policy "products: admin can write" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Profiles: customers see and edit only their own; admins see everyone.
drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Customers may only edit these columns (so nobody can make themselves admin).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone, address, area) on public.profiles to authenticated;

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
-- App settings (one row): the farm's public contact details, editable by any admin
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

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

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
-- Realtime: customers see status changes instantly, Bharath sees new orders instantly.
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
-- Starting product list (only added when the table is empty).
-- ─────────────────────────────────────────────────────────────
insert into public.products (name, category, unit, price, step, available, emoji, note, sort_order)
select * from (values
  ('Wood Apple',     'Fruits',     'kg',    42::numeric,  0.5::numeric, true, '🌰', 'Bael / belada hannu',          10),
  ('Banana',         'Fruits',     'kg',    27,           0.5,          true, '🍌', 'Naturally ripened',            20),
  ('Papaya',         'Fruits',     'kg',    34,           0.5,          true, '🍈', 'Farm-ripened',                 30),
  ('Coconut',        'Fruits',     'kg',    57,           0.5,          true, '🥥', 'Fresh coconut',                40),
  ('Naati Onions',   'Vegetables', 'kg',    120,          0.5,          true, '🧅', 'Country onions',               50),
  ('Banana Stem',    'Vegetables', 'kg',    50,           0.5,          true, '🎋', 'Tender inner stem',            60),
  ('Banana Flower',  'Vegetables', 'kg',    18,           0.5,          true, '🌺', 'Fresh banana blossom',         70),
  ('Mushroom',       'Vegetables', 'kg',    200,          0.25,         true, '🍄', 'Fresh mushrooms',              80),
  ('Curry Leaves',   'Greens',     'bunch', 16,           1,            true, '🌿', 'Sold per bunch (kattu)',       90),
  ('Kopra',          'Dry Goods',  'kg',    350,          0.25,         true, '🥥', 'Dried coconut',               100)
) as v(name, category, unit, price, step, available, emoji, note, sort_order)
where not exists (select 1 from public.products);

-- ─────────────────────────────────────────────────────────────
-- After Bharath creates his account in the app, make him admin
-- (replace the email and run this line on its own):
--
--   update public.profiles set is_admin = true
--   where id = (select id from auth.users where email = 'bharath@example.com');
-- ─────────────────────────────────────────────────────────────
