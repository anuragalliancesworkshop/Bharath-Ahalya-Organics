// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in
//
// Local test for supabase/schema.sql: runs it (twice) on an in-memory Postgres with small
// stand-ins for Supabase's auth/storage schemas, then checks sign-in, admin rules, RLS and orders.
// Nothing touches the live database. PGlite isn't a project dependency, so run it from a scratch folder:
//
//   mkdir %TEMP%\pgtest && cd %TEMP%\pgtest && npm i @electric-sql/pglite@0.6
//   copy <repo>\supabase\tests\schema-test.mjs . && node schema-test.mjs <repo>\supabase\schema.sql

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';

const schema = readFileSync(process.argv[2], 'utf8');
const db = new PGlite({ extensions: { pgcrypto } });
let failures = 0;
const ok = (cond, label) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++; };
const q = async (sql, params) => (await db.query(sql, params)).rows;
async function throws(sql, label, match) {
  try { await db.exec(sql); ok(false, `${label} (expected an error)`); }
  catch (e) { ok(!match || String(e.message).includes(match), `${label} → "${e.message}"`); }
  finally { await db.exec('reset role'); }
}

// ── Supabase stand-ins ──
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  create schema extensions; create extension pgcrypto schema extensions;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique,
    encrypted_password text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text);
`);
try { await db.exec('create publication supabase_realtime'); } catch (e) { console.log('note: publications unsupported here:', e.message); }

// ── Run the schema twice ──
await db.exec(schema); ok(true, 'schema.sql runs on an empty database');
await db.exec(schema); ok(true, 'schema.sql runs a second time (safe to re-run)');

const cats = await q('select name from public.categories order by sort_order');
ok(cats.map((c) => c.name).join(',') === 'Vegetables,Fruits,Greens,Dry Goods', `categories seeded: ${cats.map((c) => c.name)}`);
ok((await q('select count(*)::int n from public.products'))[0].n === 10, '10 products seeded once');
const zones = await q('select name, fee::int fee, scheduled_fee::int sched from public.delivery_zones order by sort_order');
ok(JSON.stringify(zones) === JSON.stringify([{ name: 'Channapatna', fee: 0, sched: 25 }, { name: 'Ramanagara', fee: 0, sched: 25 }, { name: 'Bangalore', fee: 200, sched: 300 }]),
  `zones and their date-and-time fees (₹25, ₹25, ₹300): ${JSON.stringify(zones)}`);
ok((await q(`insert into public.delivery_zones (name, fee) values ('New area', 50) returning scheduled_fee::int f`))[0].f === 0, "a new area's date-and-time fee starts at 0");
await db.exec(`delete from public.delivery_zones where name = 'New area'`);
ok((await q(`select count(*)::int n from information_schema.columns where table_name = 'app_settings' and column_name = 'youtube'`))[0].n === 1, 'app_settings has a youtube column');

// ── Sign-up via a phone account ──
const signUp = async (phone, name, metaPhone = phone) => (await q(
  `insert into auth.users (email, encrypted_password, raw_user_meta_data)
   values ($1, extensions.crypt($2, extensions.gen_salt('bf')), jsonb_build_object('full_name', $3::text, 'phone', $4::text)) returning id`,
  [`${phone}@phone.ahalyaorganics.app`, `ahalya-phone-${phone}`, name, metaPhone]))[0].id;

const farmer = await signUp('9000000009', 'Farmer');
const customer = await signUp('9000000001', 'Customer', '9000000009' /* tries to claim the farmer's number */);
const prof = await q('select id, phone, password_set from public.profiles order by created_at');
ok(prof.find((p) => p.id === customer).phone === '9000000001', 'profile phone comes from the account, not app-supplied metadata');
ok(prof.every((p) => p.password_set === false), 'new accounts have password_set = false');

const kind = async (p) => (await q('select public.login_kind($1) k', [p]))[0].k;
ok(await kind('9000000001') === 'phone', "login_kind(customer) = 'phone'");
ok(await kind('9123456780') === 'new', "login_kind(unknown) = 'new'");
ok(await kind('12345') === 'invalid' && await kind('5123456789') === 'invalid', "login_kind(bad number) = 'invalid'");

const as = (uid) => `set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`;
const isAdmin = async (uid) => { await db.exec(as(uid)); const r = (await q('select public.is_admin() a'))[0].a; await db.exec('reset role'); return r; };

// Admin flag alone is not enough…
await db.exec(`update public.profiles set is_admin = true where phone = '9000000009'`);
ok(await isAdmin(farmer) === false, 'is_admin() false until the admin sets a password');
// …until they set their own password.
await db.exec(`update auth.users set encrypted_password = extensions.crypt('Farm#2026', extensions.gen_salt('bf')) where id = '${farmer}'`);
ok((await q(`select password_set from public.profiles where id = '${farmer}'`))[0].password_set === true, 'setting own password → password_set = true');
ok(await kind('9000000009') === 'password', "login_kind(admin with password) = 'password'");
ok(await isAdmin(farmer) === true, 'is_admin() true once password is set');
// A reset back to the phone-derived password switches it off again.
await db.exec(`update auth.users set encrypted_password = extensions.crypt('ahalya-phone-9000000009', extensions.gen_salt('bf')) where id = '${farmer}'`);
ok((await q(`select password_set from public.profiles where id = '${farmer}'`))[0].password_set === false, 'reset to phone-derived password → password_set = false');
await db.exec(`update auth.users set encrypted_password = extensions.crypt('Farm#2026', extensions.gen_salt('bf')) where id = '${farmer}'`);

// ── Customer permissions ──
await throws(`${as(customer)} update public.profiles set is_admin = true where id = '${customer}'`, 'customer cannot make themselves admin', 'permission denied');
await throws(`${as(customer)} update public.profiles set phone = '9000000009' where id = '${customer}'`, 'customer cannot change their login phone', 'permission denied');
await throws(`${as(customer)} update public.profiles set password_set = true where id = '${customer}'`, 'customer cannot set password_set', 'permission denied');
await db.exec(`${as(customer)} update public.profiles set full_name = 'C2', address = 'x', area = 'y' where id = '${customer}'`); await db.exec('reset role');
ok((await q(`select full_name from public.profiles where id = '${customer}'`))[0].full_name === 'C2', 'customer can edit name/address/area');
await throws(`${as(customer)} select public.set_admin('9000000001', true)`, 'customer cannot call set_admin', 'Only farm admins');
await throws(`${as(customer)} insert into public.categories (name) values ('Hack')`, 'customer cannot add categories');
await db.exec(`${as(customer)} update public.delivery_zones set fee = 0, scheduled_fee = 0; update public.products set price = 1`); await db.exec('reset role');
ok((await q(`select fee::int f, scheduled_fee::int s from public.delivery_zones where name = 'Bangalore'`)).every((z) => z.f === 200 && z.s === 300)
  && (await q(`select count(*)::int n from public.products where price = 1`))[0].n === 0, 'customer updates to fees, zones and prices change nothing');
await db.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false);`);
ok((await q('select count(*)::int n from public.products'))[0].n === 10 && (await q('select count(*)::int n from public.delivery_zones'))[0].n === 3, 'signed-out visitors can read products and zones');
await db.exec('reset role');
await throws(`set role anon; update public.products set price = 1`, 'signed-out visitors cannot change products', 'permission denied');
await throws(`set role anon; select public.set_admin('9000000001', true)`, 'signed-out visitors cannot call set_admin', 'permission denied');

await throws(`update auth.users set encrypted_password = extensions.crypt('mine', extensions.gen_salt('bf')) where id = '${customer}'`,
  'a customer account cannot be given its own password (no lock-out)', 'Only farm admins');
ok(await kind('9000000001') === 'phone', 'customer still signs in with the number alone');

// ── Admin powers ──
const second = await signUp('9000000002', 'Second farmer');
await db.exec(`${as(farmer)} select public.set_admin('9000000002', true)`); await db.exec('reset role');
ok((await q(`select is_admin from public.profiles where id = '${second}'`))[0].is_admin === true, 'admin can make another account admin');
await db.exec(`update auth.users set encrypted_password = extensions.crypt('Second#1', extensions.gen_salt('bf')) where id = '${second}'`);
ok(await kind('9000000002') === 'password' && await isAdmin(second) === true, 'new admin sets a password → admin powers on');
await db.exec(`${as(farmer)} select public.set_admin('9000000002', false)`); await db.exec('reset role');
ok(await kind('9000000002') === 'phone' && await isAdmin(second) === false, 'removing an admin clears their password → number-only sign-in again');
const resetOk = (await q(`select encrypted_password = extensions.crypt('ahalya-phone-9000000002', encrypted_password) ok from auth.users where id = '${second}'`))[0].ok;
ok(resetOk === true, 'removed admin can sign in with the number-derived password');
await throws(`${as(farmer)} select public.set_admin('9000000009', false)`, 'admin cannot remove themselves', 'yourself');
await throws(`${as(farmer)} select public.set_admin('9999999999', true)`, 'set_admin on unknown number explains', 'Ask them to sign up');
await db.exec(`${as(farmer)} insert into public.categories (name, emoji, sort_order) values ('Leaves', '🍃', 50)`); await db.exec('reset role');
await db.exec(`${as(farmer)} update public.categories set name = 'Veggies' where name = 'Vegetables'`); await db.exec('reset role');
ok((await q(`select count(*)::int n from public.products where category = 'Veggies'`))[0].n === 4, 'renaming a category renames it on its products');
await throws(`${as(farmer)} delete from public.categories where name = 'Fruits'`, 'cannot delete a category that still has products', 'foreign key');
await db.exec(`${as(farmer)} update public.products set price = 55, description = 'Harvested this morning.' where name = 'Banana'`); await db.exec('reset role');
ok((await q(`select price::int p from public.products where name = 'Banana'`))[0].p === 55, 'admin can change a price and description');
await db.exec(`${as(farmer)} update public.app_settings set youtube = 'ahalyaorganics' where id = 1`); await db.exec('reset role');
await db.exec(`${as(customer)} update public.app_settings set youtube = 'someone-else' where id = 1`); await db.exec('reset role');
ok((await q('select youtube from public.app_settings'))[0].youtube === 'ahalyaorganics', 'admin can set the YouTube channel; a customer cannot');
ok((await q('select harvest_map_url u from public.app_settings'))[0].u === 'https://maps.app.goo.gl/RJaq5qXMZ8BmVdaw6', 'the harvest place map link starts as the owner’s');
await throws(`${as(farmer)} update public.app_settings set harvest_map_url = 'javascript:alert(1)' where id = 1`, 'the map link must be a web link', 'check constraint');
await db.exec(`${as(farmer)} update public.app_settings set harvest_map_url = null where id = 1`); await db.exec('reset role');
await db.exec(schema);
ok((await q('select harvest_map_url u from public.app_settings'))[0].u === null, 're-running schema.sql keeps the map link as the admins left it (even cleared)');
await db.exec(`update public.app_settings set harvest_map_url = 'https://maps.app.goo.gl/RJaq5qXMZ8BmVdaw6' where id = 1`);

// ── Orders ──
const banana = (await q(`select id from public.products where name = 'Banana'`))[0].id;
const order = async (uid, extra) => {
  await db.exec(as(uid));
  try {
    return (await q(`insert into public.orders (user_id, items, delivery_zone, delivery_date, delivery_slot)
      values ($1, $2::jsonb, $3, $4, $5) returning id::int id, items, total_estimate::numeric t, delivery_fee::int fee, delivery_slot, created_at`,
      [uid, JSON.stringify(extra.items ?? [{ product_id: banana, qty: 1.5, price: 0, name: 'fake' }]), extra.zone ?? null, extra.date ?? null, extra.slot ?? null]))[0];
  } finally { await db.exec('reset role'); }
};
const o1 = await order(customer, { zone: 'Bangalore' });
ok(o1.fee === 200 && Number(o1.t) === 82.5 && o1.items[0].price === 55 && o1.items[0].name === 'Banana', `Bangalore order: fee ₹${o1.fee}, price rebuilt from products (₹${o1.items[0].price}), total ${o1.t}`);
const o2 = await order(customer, { zone: 'Channapatna', slot: '9 – 11 am' });
ok(o2.fee === 0 && o2.delivery_slot === null, 'Channapatna, no date: free, slot cleared');
const today = (await q(`select (now() at time zone 'Asia/Kolkata')::date::text d`))[0].d;
const o3 = await order(customer, { zone: 'Channapatna', date: today, slot: '9 – 11 am' });
ok(o3.fee === 25 && o3.delivery_slot === '9 – 11 am', `Channapatna, chosen date & time: ₹25 (₹${o3.fee})`);
const o4 = await order(customer, { zone: 'Ramanagara', date: today, slot: '5 – 7 pm' });
ok(o4.fee === 25, `Ramanagara, chosen date & time: ₹25 (₹${o4.fee})`);
const o5 = await order(customer, { zone: 'Bangalore', date: today, slot: '9 – 11 am' });
ok(o5.fee === 300, `Bangalore, chosen date & time: ₹300 instead of ₹200 (₹${o5.fee})`);
await db.exec(`update public.delivery_zones set scheduled_fee = 350 where name = 'Bangalore'`); // as an admin would
await db.exec(schema);
ok((await q(`select scheduled_fee::int f from public.delivery_zones where name = 'Bangalore'`))[0].f === 350, 're-running schema.sql keeps the date-and-time fees admins set');
const o5b = await order(customer, { zone: 'Bangalore', date: today, slot: '1 – 3 pm' });
ok(o5b.fee === 350, `the order uses the area's current date-and-time fee (₹${o5b.fee})`);
await db.exec(`update public.delivery_zones set scheduled_fee = 300 where name = 'Bangalore'`);

// ── Quantity steps: 250 g at a time, whole bunches ──
const steps = await q(`select unit, array_agg(distinct step::text) s from public.products group by unit order by unit`);
ok(JSON.stringify(steps) === JSON.stringify([{ unit: 'bunch', s: ['1.00'] }, { unit: 'kg', s: ['0.25'] }]), `every product's step is its unit's: ${JSON.stringify(steps)}`);
await db.exec(`update public.products set step = 0.5 where unit = 'kg'`); // as live had before 2026-12-06
await db.exec(schema);
ok((await q(`select count(*)::int n from public.products where step <> public.unit_step(unit)`))[0].n === 0, 're-running schema.sql brings old 0.5 kg steps to 250 g');
const curry = (await q(`select id from public.products where name = 'Curry Leaves'`))[0].id;
const o6 = await order(customer, { zone: 'Channapatna', items: [{ product_id: banana, qty: 0.75 }, { product_id: curry, qty: 2 }] });
ok(o6.items.length === 2, '750 g of banana and 2 bunches accepted');
for (const [extra, label, match] of [
  [{ zone: 'Bangalore', items: [{ product_id: curry, qty: 0.5 }] }, 'half a bunch rejected', 'quantity'],
  [{ zone: 'Bangalore', items: [{ product_id: curry, qty: 1.5 }] }, '1.5 bunches rejected', 'quantity'],
  [{ zone: 'Bangalore', items: [{ product_id: banana, qty: 0.3 }] }, '300 g (not a 250 g step) rejected', 'quantity'],
  [{ zone: 'Mysore' }, 'unknown delivery area rejected', 'delivery area'],
  [{ zone: null }, 'missing delivery area rejected', 'delivery area'],
  [{ zone: 'Bangalore', items: {} }, 'items that are not a list rejected', 'cart is empty'],
  [{ zone: 'Bangalore', items: [] }, 'empty cart rejected', 'cart is empty'],
  [{ zone: 'Bangalore', items: [{ product_id: banana, qty: -1 }] }, 'negative quantity rejected', 'quantity'],
  [{ zone: 'Bangalore', items: [{ product_id: 99999, qty: 1 }] }, 'unknown product rejected', 'no longer available'],
  [{ zone: 'Bangalore', date: '2020-01-01' }, 'past delivery date rejected', 'from today'],
]) {
  try { await order(customer, extra); ok(false, `${label} (expected an error)`); }
  catch (e) { ok(e.message.includes(match), `${label} → "${e.message}"`); }
}
await db.exec(`update public.products set available = false where id = ${banana}`);
try { await order(customer, { zone: 'Bangalore' }); ok(false, 'out-of-stock product rejected'); }
catch (e) { ok(e.message.includes('no longer available'), `out-of-stock product rejected → "${e.message}"`); }
await db.exec(`update public.products set available = true where id = ${banana}`);

// ── Shown in the shop (hide something out of season) ──
const visible = async (who) => {
  await db.exec(who ? as(who) : `set role anon; select set_config('request.jwt.claim.sub', '', false);`);
  try { return (await q(`select name from public.products`)).map((r) => r.name); } finally { await db.exec('reset role'); }
};
await db.exec(`${as(farmer)} update public.products set shown = false where name = 'Wood Apple'`); await db.exec('reset role');
const anonSees = await visible(null), customerSees = await visible(customer), adminSees = await visible(farmer);
ok(anonSees.length === 9 && !anonSees.includes('Wood Apple'), 'a hidden product: signed-out visitors (and the website) don’t get it');
ok(customerSees.length === 9 && !customerSees.includes('Wood Apple'), 'a hidden product: customers don’t get it');
ok(adminSees.length === 10 && adminSees.includes('Wood Apple'), 'a hidden product: admins still see it, to show it again');
const woodApple = (await q(`select id from public.products where name = 'Wood Apple'`))[0].id;
try { await order(customer, { zone: 'Bangalore', items: [{ product_id: woodApple, qty: 1 }] }); ok(false, 'hidden product rejected'); }
catch (e) { ok(e.message.includes('no longer available'), `a hidden product can't be ordered → "${e.message}"`); }
await db.exec(`${as(customer)} update public.products set shown = true`); await db.exec('reset role');
ok((await q(`select shown from public.products where id = ${woodApple}`))[0].shown === false, 'a customer cannot show a hidden product');

// ── The ⓘ points: exactly three short bullet points ──
const pts = await q(`select name, points from public.products order by sort_order`);
ok(pts.length === 10 && pts.every((p) => Array.isArray(p.points) && p.points.length === 3 && p.points.every((s) => s.trim())), 'every product starts with three ⓘ points');
ok(pts.find((p) => p.name === 'Curry Leaves').points[0].includes('kattu') && pts.find((p) => p.name === 'Banana').points[2].includes('fridge'), 'each starting product gets its own points');
for (const [points, label] of [
  [`array['One', 'Two']`, 'two points rejected'],
  [`array['One', 'Two', 'Three', 'Four']`, 'four points rejected'],
  [`array['One', '  ', 'Three']`, 'a blank point rejected'],
  [`array['One', null, 'Three']`, 'a missing point rejected'],
  [`array['One', '${'x'.repeat(141)}', 'Three']`, 'a point over 140 characters rejected'],
  [`null`, 'no points rejected'],
]) await throws(`${as(farmer)} update public.products set points = ${points} where name = 'Banana'`, label);
await db.exec(`${as(farmer)} update public.products set points = array['Picked this morning.', 'No chemicals.', 'Eat within a week.'] where name = 'Banana'`); await db.exec('reset role');
ok((await q(`select points from public.products where name = 'Banana'`))[0].points[0] === 'Picked this morning.', 'admin can write three points');
await db.exec(`${as(farmer)} insert into public.products (name, category, unit, price) values ('Old-app item', 'Fruits', 'kg', 10)`); await db.exec('reset role');
ok((await q(`select points from public.products where name = 'Old-app item'`))[0].points.length === 3, 'a product added by an older app version gets the farm’s three general points');
await db.exec(schema);
ok((await q(`select points from public.products where name = 'Banana'`))[0].points[0] === 'Picked this morning.'
  && (await q(`select shown from public.products where id = ${woodApple}`))[0].shown === false, 're-running schema.sql keeps admins’ points and hidden products');

// ── Pin codes and map links (owner's rules, 2026-12-06) ──
const signUpWith = async (phone, meta) => (await q(
  `insert into auth.users (email, encrypted_password, raw_user_meta_data)
   values ($1, extensions.crypt($2, extensions.gen_salt('bf')), $3::jsonb) returning id`,
  [`${phone}@phone.ahalyaorganics.app`, `ahalya-phone-${phone}`, JSON.stringify(meta)]))[0].id;
const pinOf = async (uid) => (await q(`select pincode from public.profiles where id = '${uid}'`))[0].pincode;
const pinned = await signUpWith('9000000003', { full_name: 'Pin person', pincode: '562160' });
ok(await pinOf(pinned) === '562160', 'sign-up keeps the pin code from the form');
const badPin = await signUpWith('9000000004', { full_name: 'Bad pin', pincode: '12ab' });
ok(await pinOf(badPin) === null, 'a bad pin code at sign-up is left out (the account is still made)');
// Pin codes start with 56 (owner's rule, 2026-12-07).
const farPin = await signUpWith('9000000007', { full_name: 'Far away', pincode: '400001' });
ok(await pinOf(farPin) === null, 'a pin code not starting with 56 at sign-up is left out (the account is still made)');
await db.exec(`${as(customer)} update public.profiles set pincode = '562138', location_url = 'https://maps.app.goo.gl/AbC123' where id = '${customer}'`); await db.exec('reset role');
ok(await pinOf(customer) === '562138', 'a customer can set their own pin code and map link');
for (const [pin, label] of [['12345', 'five digits'], ['0562160', 'seven digits'], ['062160', 'a leading 0'], ['56216a', 'a letter'], ['123456', 'a start other than 56'], ['570001', '57 (Mysuru)']]) {
  await throws(`${as(customer)} update public.profiles set pincode = '${pin}' where id = '${customer}'`, `pin code with ${label} rejected`, 'check constraint');
}
for (const url of ['https://www.google.com/maps/place/Sogala/@12.6,77.2,15z', 'https://maps.google.co.in/?q=12.6,77.2', 'https://goo.gl/maps/xyz', 'https://google.com/maps?q=1,2', 'https://maps.app.goo.gl/AbC123']) {
  await db.exec(`${as(customer)} update public.profiles set location_url = '${url}' where id = '${customer}'`); await db.exec('reset role');
  ok((await q(`select location_url u from public.profiles where id = '${customer}'`))[0].u === url, `Google Maps link accepted: ${url}`);
}
for (const [url, label] of [['javascript:alert(1)', 'a script'], ['http://maps.app.goo.gl/AbC', 'plain http'], ['https://evil.example.com/maps/x', 'another site'], ['https://maps.app.goo.gl.evil.com/x', 'a look-alike host'], ['https://maps.app.goo.gl/a b', 'a space']]) {
  await throws(`${as(customer)} update public.profiles set location_url = '${url}' where id = '${customer}'`, `map link rejected: ${label}`, 'check constraint');
}
await db.exec(`${as(customer)} update public.profiles set pincode = '560001' where id = '${pinned}'`); await db.exec('reset role');
ok(await pinOf(pinned) === '562160', "a customer can't change someone else's pin code");
// Orders: the pin code given at checkout, else the customer's own; the map link always from the profile.
const pinOrder = async (uid, pincode, loc) => {
  await db.exec(as(uid));
  try {
    return (await q(`insert into public.orders (user_id, items, delivery_zone, pincode, location_url) values ($1, $2::jsonb, 'Channapatna', $3, $4) returning pincode, location_url`,
      [uid, JSON.stringify([{ product_id: banana, qty: 1 }]), pincode, loc]))[0];
  } finally { await db.exec('reset role'); }
};
const po1 = await pinOrder(customer, null, null);
ok(po1.pincode === '562138' && po1.location_url === 'https://maps.app.goo.gl/AbC123', `an order gets the customer's pin code and map link (${po1.pincode}, ${po1.location_url})`);
const po2 = await pinOrder(customer, '560001', 'https://maps.app.goo.gl/Other');
ok(po2.pincode === '560001' && po2.location_url === 'https://maps.app.goo.gl/AbC123', 'the pin code from checkout wins; the map link never comes from the app');
const po3 = await pinOrder(badPin, null, null);
ok(po3.pincode === null && po3.location_url === null, 'an older account without a pin code can still order (until the app makes it required)');
await db.exec(as(customer));
try { await q(`insert into public.orders (user_id, items, delivery_zone, pincode) values ($1, $2::jsonb, 'Channapatna', '123')`, [customer, JSON.stringify([{ product_id: banana, qty: 1 }])]); ok(false, 'a bad pin code on an order rejected (expected an error)'); }
catch (e) { ok(e.message.includes('check constraint'), `a bad pin code on an order rejected → "${e.message}"`); }
finally { await db.exec('reset role'); }
await db.exec(as(customer));
try { await q(`insert into public.orders (user_id, items, delivery_zone, pincode) values ($1, $2::jsonb, 'Channapatna', '400001')`, [customer, JSON.stringify([{ product_id: banana, qty: 1 }])]); ok(false, 'an order with a pin code not starting with 56 rejected (expected an error)'); }
catch (e) { ok(e.message.includes('check constraint'), `an order with a pin code not starting with 56 rejected → "${e.message}"`); }
finally { await db.exec('reset role'); }

// ── Territories (Farm → Users) ──
const terr = async () => (await q(`select name, pincodes from public.territories order by sort_order, id`)).map((t) => `${t.name}:${t.pincodes.join('+')}`).join(', ');
ok(await terr() === 'Sogalapalya:562138, Channapatna:562160+562108, Ramanagara:562159+562109, Bangalore:560', `the four territories start with their pin codes: ${await terr()}`);
await db.exec(as(customer));
const custTerr = await q(`select * from public.territories`); await db.exec('reset role');
ok(custTerr.length === 0, "customers can't see territories");
await throws(`${as(customer)} insert into public.territories (name) values ('Mine')`, "customers can't add territories", 'row-level security');
await throws(`set role anon; select * from public.territories`, "signed-out visitors can't read territories", 'permission denied');
await db.exec('reset role');
await db.exec(`${as(farmer)} insert into public.territories (name, pincodes, sort_order) values ('Kanakapura', array['562117', '5621'], 50)`); await db.exec('reset role');
ok((await terr()).endsWith('Kanakapura:562117+5621'), 'an admin can add a territory (a full pin code and a short one)');
for (const [pins, label] of [[`array['56']`, 'two digits'], [`array['0562']`, 'a leading 0'], [`array['5621601']`, 'seven digits'], [`array['56a']`, 'a letter'], [`array['562160', null]`, 'a missing one']]) {
  await throws(`${as(farmer)} update public.territories set pincodes = ${pins} where name = 'Kanakapura'`, `territory pin code with ${label} rejected`, 'check constraint');
}
await throws(`${as(farmer)} insert into public.territories (name) values ('Bangalore')`, 'two territories with one name rejected', 'duplicate key');
await throws(`${as(farmer)} insert into public.territories (name) values ('  ')`, 'a territory needs a name', 'check constraint');
await db.exec(`${as(farmer)} update public.territories set pincodes = array['560', '562157'] where name = 'Bangalore'; delete from public.territories where name = 'Ramanagara'`); await db.exec('reset role');
await db.exec(schema);
ok(await terr() === 'Sogalapalya:562138, Channapatna:562160+562108, Bangalore:560+562157, Kanakapura:562117+5621', `re-running schema.sql keeps the admins' territories: ${await terr()}`);

// ── Partial delivery: part kept for later, the same order (Bharath's request, 2026-12-07) ──
const papaya = (await q(`select id from public.products where name = 'Papaya'`))[0].id;
const newOrder = async (items) => {
  await db.exec(as(customer));
  try {
    return (await q(`insert into public.orders (user_id, items, delivery_zone) values ($1, $2::jsonb, 'Channapatna') returning id`, [customer, JSON.stringify(items)]))[0].id;
  } finally { await db.exec('reset role'); }
};
const asAdmin = async (sql) => { await db.exec(`${as(farmer)} ${sql}`); await db.exec('reset role'); };
const got = async (id) => (await q(`select status, items, completed_at from public.orders where id = ${id}`))[0];
const setStatus = (id, ...statuses) => statuses.map((s) => `update public.orders set status = '${s}' where id = ${id};`).join(' ');
// What the app sends: the items as it read them, with "later" set on some.
const keep = (items, later) => `'${JSON.stringify(items.map((it, i) => {
  const { later: _old, ...rest } = it;
  return later[i] ? { ...rest, later: later[i] } : rest;
}))}'::jsonb`;
const doneOf = (items) => items.map((x) => `${x.done}/${x.qty}`).join(' ');

const p1 = await newOrder([{ product_id: banana, qty: 0.5 }, { product_id: curry, qty: 2 }, { product_id: papaya, qty: 1 }]);
let it1 = (await got(p1)).items;
await throws(`${as(farmer)} update public.orders set items = ${keep(it1, [0.25])} where id = ${p1}`, 'nothing can be kept for later before harvesting starts', 'being harvested');
await asAdmin(setStatus(p1, 'confirmed', 'harvesting'));
await db.exec(`${as(customer)} update public.orders set items = ${keep(it1, [0.25])} where id = ${p1}`); await db.exec('reset role');
ok(!(await got(p1)).items.some((x) => 'later' in x), "a customer can't keep anything back on their order");
await asAdmin(`update public.orders set items = ${keep(it1, [0.25, 2, 0])} where id = ${p1}`);
let g = await got(p1);
ok(g.status === 'harvesting' && g.items[0].later === 0.25 && g.items[1].later === 2 && !('later' in g.items[2]),
  'while harvesting, an admin keeps 250 g of the 500 g banana and all the curry leaves for later');
for (const [later, label] of [[[0.3], '300 g (not a 250 g step)'], [[0.75], 'more than was ordered'], [[-0.25], 'a negative amount'], [[0, 0.5], 'half a bunch']]) {
  await throws(`${as(farmer)} update public.orders set items = ${keep(it1, later)} where id = ${p1}`, `keeping back ${label} rejected`, 'Please check how much');
}
await throws(`${as(farmer)} update public.orders set items = '${JSON.stringify(it1.map((x, i) => (i === 0 ? { ...x, qty: 5 } : x)))}'::jsonb where id = ${p1}`,
  "an admin can't change what was ordered, only what's kept back", 'Only the amount');
await throws(`${as(farmer)} update public.orders set items = '${JSON.stringify(it1.map((x, i) => (i === 0 ? { ...x, price: 1 } : x)))}'::jsonb where id = ${p1}`,
  "an admin can't change a price this way", 'Only the amount');
await throws(`${as(farmer)} update public.orders set items = '${JSON.stringify(it1.slice(0, 2))}'::jsonb where id = ${p1}`, "an item can't be taken off the order", 'taken off');
await asAdmin(`update public.orders set items = ${keep(it1, [0.5, 2, 1])} where id = ${p1}`);
await throws(`${as(farmer)} ${setStatus(p1, 'out_for_delivery')}`, 'out for delivery with everything kept back rejected', 'Nothing is left');
await asAdmin(`update public.orders set items = ${keep(it1, [0.25, 2, 0])} where id = ${p1}; ${setStatus(p1, 'out_for_delivery')}`);
await throws(`${as(farmer)} update public.orders set items = ${keep(it1, [0.25])} where id = ${p1}`, 'nothing more can be kept back once it is out for delivery', 'being harvested');
await asAdmin(setStatus(p1, 'delivered'));
g = await got(p1);
ok(g.status === 'partly_delivered' && doneOf(g.items) === '0.25/0.5 0/2 1/1' && !g.items.some((x) => 'later' in x),
  `"Mark delivered" with something kept back → partly delivered, still order #${p1} (done/ordered: ${doneOf(g.items)})`);
await throws(`${as(farmer)} ${setStatus(p1, 'cancelled')}`, "a partly delivered order can't be cancelled", 'close it');
await db.exec(schema);
ok((await got(p1)).status === 'partly_delivered', 're-running schema.sql keeps a partly delivered order');
await asAdmin(setStatus(p1, 'harvesting'));
it1 = (await got(p1)).items;
await throws(`${as(farmer)} update public.orders set items = ${keep(it1, [0.5])} where id = ${p1}`, 'only what is still to come can be kept back (250 g of the banana is delivered)', 'Please check how much');
await asAdmin(`update public.orders set items = ${keep(it1, [0, 1])} where id = ${p1}; ${setStatus(p1, 'out_for_delivery', 'delivered')}`);
g = await got(p1);
ok(g.status === 'partly_delivered' && doneOf(g.items) === '0.5/0.5 1/2 1/1', `a second delivery can be split again (${doneOf(g.items)})`);
await asAdmin(setStatus(p1, 'harvesting', 'out_for_delivery', 'delivered'));
g = await got(p1);
ok(g.status === 'delivered' && doneOf(g.items) === '0.5/0.5 2/2 1/1', 'the rest delivered → delivered, everything done');

const p2 = await newOrder([{ product_id: banana, qty: 1 }, { product_id: curry, qty: 1 }]);
await asAdmin(setStatus(p2, 'confirmed', 'harvesting'));
await asAdmin(`update public.orders set items = ${keep((await got(p2)).items, [0, 1])} where id = ${p2}; ${setStatus(p2, 'out_for_delivery', 'delivered', 'delivered')}`);
g = await got(p2);
ok(g.status === 'delivered' && doneOf(g.items) === '1/1 0/1', 'closing a partly delivered order (the rest isn’t coming) keeps what wasn’t delivered');

const p3 = await newOrder([{ product_id: banana, qty: 1, later: 0.5, done: 1 }, { product_id: curry, qty: 1 }]);
const plain = JSON.stringify((await got(p3)).items);
ok(!plain.includes('later') && !plain.includes('done'), "a new order can't arrive with anything kept back or delivered");
await asAdmin(setStatus(p3, 'confirmed', 'harvesting', 'out_for_delivery', 'delivered'));
g = await got(p3);
ok(g.status === 'delivered' && JSON.stringify(g.items) === plain, 'a plain order goes all the way to delivered with its items untouched');

const p4 = await newOrder([{ product_id: banana, qty: 1 }]);
await asAdmin(`${setStatus(p4, 'confirmed', 'harvesting')} update public.orders set items = ${keep((await got(p4)).items, [0.5])} where id = ${p4};`);
await asAdmin(setStatus(p4, 'cancelled'));
ok((await got(p4)).status === 'cancelled', 'an order being harvested can still be cancelled');

// ── Deleted accounts (owner's rule, 2026-12-07): switched off, everything but the number erased ──
const profileOf = async (uid) => (await q(`select full_name, phone, address, area, pincode, location_url, is_admin, password_set, deleted from public.profiles where id = '${uid}'`))[0];
const ordersOf = async (uid) => (await q(`select count(*)::int n from public.orders where user_id = '${uid}'`))[0].n;
const orderAs = async (uid) => {
  await db.exec(as(uid));
  try { return (await q(`insert into public.orders (user_id, items, delivery_zone) values ($1, $2::jsonb, 'Channapatna') returning id::int id`, [uid, JSON.stringify([{ product_id: banana, qty: 1 }])]))[0].id; }
  finally { await db.exec('reset role'); }
};
const restore = async (phone, name, pin) => {
  await db.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false);`);
  try { return (await q('select public.restore_account($1, $2, $3) r', [phone, name, pin]))[0].r; }
  finally { await db.exec('reset role'); }
};

const leaver = await signUpWith('9000000005', { full_name: 'Leaver', pincode: '562160' });
ok((await profileOf(leaver)).deleted === 0, 'a new account is in use (deleted = 0)');
await db.exec(`${as(leaver)} update public.profiles set address = '1 Farm Road', area = 'Sogala', location_url = 'https://maps.app.goo.gl/Leaver' where id = '${leaver}'`); await db.exec('reset role');
await orderAs(leaver); await orderAs(leaver);
const othersBefore = (await q(`select count(*)::int n from public.orders where user_id <> '${leaver}'`))[0].n;
await throws(`${as(leaver)} update public.profiles set deleted = 1 where id = '${leaver}'`, "a customer can't set deleted themselves", 'permission denied');
await throws(`set role anon; select public.delete_my_account()`, "signed-out visitors can't call delete_my_account", 'permission denied');

await db.exec(`${as(leaver)} select public.delete_my_account()`); await db.exec('reset role');
const gone = await profileOf(leaver);
ok(gone.deleted === 1 && gone.phone === '9000000005', 'Delete my account: deleted = 1, the mobile number kept');
ok(gone.full_name === '' && gone.address === null && gone.area === null && gone.pincode === null && gone.location_url === null,
  `…name, address, area, pin code and map link erased: ${JSON.stringify(gone)}`);
ok(await ordersOf(leaver) === 0, '…their orders deleted');
ok((await q(`select count(*)::int n from public.orders where user_id <> '${leaver}'`))[0].n === othersBefore, "…everyone else's orders untouched");
const goneAuth = (await q(`select encrypted_password pw, raw_user_meta_data meta from auth.users where id = '${leaver}'`))[0];
ok(goneAuth.pw === '' && JSON.stringify(goneAuth.meta) === '{}' && gone.password_set === false, '…no password left, and nothing kept from the sign-up form');
ok(await kind('9000000005') === 'new', "login_kind(deleted account) = 'new' (they sign up again)");
await db.exec(as(leaver));
try { await q(`insert into public.orders (user_id, items, delivery_zone) values ($1, $2::jsonb, 'Channapatna')`, [leaver, JSON.stringify([{ product_id: banana, qty: 1 }])]); ok(false, "a deleted account can't order (expected an error)"); }
catch (e) { ok(e.message.includes('account was deleted'), `a deleted account can't order (a phone still signed in) → "${e.message}"`); }
finally { await db.exec('reset role'); }
await throws(`${as(farmer)} select public.set_admin('9000000005', true)`, "a deleted account can't be made an admin", 'No account with mobile number');

// Coming back: signing up again with the number brings back the same account.
const inUse = await profileOf(customer);
ok(await restore('9000000001', 'Taken over', '562160') === false && JSON.stringify(await profileOf(customer)) === JSON.stringify(inUse) && await kind('9000000001') === 'phone',
  'restore_account leaves an account in use alone');
ok(await restore('9123456780', 'Nobody', '562160') === false, 'restore_account: an unknown number → false (sign up instead)');
for (const [name, pin, label, match] of [['  ', '562160', 'without a name', 'tell us your name'], ['Back', '123456', 'with a pin code not starting with 56', 'starts with 56']]) {
  try { await restore('9000000005', name, pin); ok(false, `restore_account ${label} refused (expected an error)`); }
  catch (e) { ok(e.message.includes(match), `restore_account ${label} refused → "${e.message}"`); }
}
ok((await profileOf(leaver)).deleted === 1, '…and the account stays deleted');
ok(await restore('9000000005', '  Back again ', '562138') === true, 'restore_account (signed out) brings a deleted account back');
const back = await profileOf(leaver);
ok(back.deleted === 0 && back.full_name === 'Back again' && back.pincode === '562138' && back.phone === '9000000005' && back.address === null,
  `…the same account, with the new name and pin code and nothing from before: ${JSON.stringify(back)}`);
ok((await q(`select extensions.crypt('ahalya-phone-9000000005', encrypted_password) = encrypted_password ok from auth.users where id = '${leaver}'`))[0].ok === true
  && await kind('9000000005') === 'phone', '…it signs in with the number alone again');
ok(await ordersOf(leaver) === 0 && (await orderAs(leaver)) > 0, '…no old orders, and it can order again');

// An admin who deletes their account loses admin rights and their password.
const leavingAdmin = await signUp('9000000006', 'Leaving farmer');
await db.exec(`${as(farmer)} select public.set_admin('9000000006', true)`); await db.exec('reset role');
await db.exec(`update auth.users set encrypted_password = extensions.crypt('Leave#1', extensions.gen_salt('bf')) where id = '${leavingAdmin}'`);
ok(await isAdmin(leavingAdmin) === true, 'a second admin, with a password');
await db.exec(`${as(leavingAdmin)} select public.delete_my_account()`); await db.exec('reset role');
const goneAdmin = await profileOf(leavingAdmin);
ok(goneAdmin.deleted === 1 && goneAdmin.is_admin === false && goneAdmin.password_set === false && await isAdmin(leavingAdmin) === false,
  'an admin who deletes their account loses admin rights and their password');
ok(await restore('9000000006', 'Farmer again', '562160') === true && await kind('9000000006') === 'phone' && (await profileOf(leavingAdmin)).is_admin === false,
  '…and comes back as a customer (an admin can add them again)');

// Re-running the schema keeps deleted accounts deleted, restored ones in use, and the 56 rule.
await db.exec(`${as(farPin)} select public.delete_my_account()`); await db.exec('reset role');
await db.exec(schema);
ok((await profileOf(farPin)).deleted === 1 && (await profileOf(leaver)).deleted === 0, 're-running schema.sql keeps deleted accounts deleted and restored ones in use');
await throws(`${as(customer)} update public.profiles set pincode = '123456' where id = '${customer}'`, 'after a re-run, a pin code not starting with 56 is still rejected', 'check constraint');

// ── Weighing: solo, group and leaf; everything but greens sold by weight; the ± margin (Bharath's requests, 2026-12-08) ──
const kindOf = async (name) => (await q(`select kind from public.products where name = $1`, [name]))[0].kind;
const starters = ['Wood Apple', 'Banana', 'Papaya', 'Coconut', 'Naati Onions', 'Banana Stem', 'Banana Flower', 'Mushroom', 'Curry Leaves', 'Kopra'];
const kinds = {};
for (const name of starters) kinds[name] = await kindOf(name);
ok(JSON.stringify(kinds) === JSON.stringify({ 'Wood Apple': 'group', Banana: 'group', Papaya: 'solo', Coconut: 'solo', 'Naati Onions': 'group', 'Banana Stem': 'solo', 'Banana Flower': 'solo', Mushroom: 'group', 'Curry Leaves': 'leaf', Kopra: 'group' }),
  `every product starts in its group: ${JSON.stringify(kinds)}`);
ok(await kindOf('Old-app item') === 'group', 'a product added by an older app version is group');
await throws(`${as(farmer)} update public.products set kind = 'big' where name = 'Banana'`, 'a kind other than solo, group or leaf rejected', 'check constraint');
await db.exec(`${as(customer)} update public.products set kind = 'leaf' where name = 'Banana'`); await db.exec('reset role');
ok(await kindOf('Banana') === 'group', "a customer can't change a product's group");

// Sold by weight, Papaya from 1 kg (owner's rules, 2026-12-08 afternoon).
const soldAs = async () => Object.fromEntries((await q(`select name, unit, step::text s, price::text p, min_qty::text m from public.products
  where name in ('Papaya', 'Wood Apple', 'Coconut', 'Banana', 'Curry Leaves') order by name`)).map((r) => [r.name, `${r.unit} ${r.s} ₹${r.p} min ${r.m}`]));
const fresh = await soldAs();
ok(fresh.Papaya === 'kg 0.25 ₹34.00 min 1' && fresh['Wood Apple'] === 'kg 0.25 ₹42.00 min null' && fresh.Coconut === 'kg 0.25 ₹57.00 min null',
  `a new database sells them by the kilo, Papaya from 1 kg, Wood Apple from 250 g: ${JSON.stringify(fresh)}`);
// As live was on the morning of 2026-12-08: Papaya, Wood Apple and Coconut sold by the piece, the
// columns for the weight of one piece, and no rule yet. Banana has a minimum of its own.
await db.exec(`alter table public.products drop constraint products_sold_by_weight;
  alter table public.products add column piece_min_g int; alter table public.products add column piece_max_g int;
  alter table public.products add constraint products_piece_weight check ((piece_min_g is null and piece_max_g is null)
    or (piece_min_g is not null and piece_max_g is not null and unit = 'piece' and kind <> 'leaf'));
  update public.products set unit = 'piece', step = 1, min_qty = null where name in ('Papaya', 'Wood Apple', 'Coconut');
  update public.products set min_qty = 0.5 where name = 'Banana';
  update public.products set unit = 'piece', step = 1 where name = 'Curry Leaves'`);
await db.exec(schema);
const moved = await soldAs();
ok(moved.Papaya === 'kg 0.25 ₹34.00 min 1' && moved['Wood Apple'] === 'kg 0.25 ₹42.00 min null' && moved.Coconut === 'kg 0.25 ₹57.00 min null',
  `re-running schema.sql on live's data: Papaya, Wood Apple and Coconut back to the kilo at their prices, Papaya from 1 kg: ${JSON.stringify(moved)}`);
ok(moved.Banana === 'kg 0.25 ₹55.00 min 0.5' && moved['Curry Leaves'] === 'piece 1.00 ₹16.00 min null',
  `…something already sold by the kilo keeps its minimum, and greens keep their unit: ${moved.Banana}; ${moved['Curry Leaves']}`);
const cols = await q(`select column_name c from information_schema.columns where table_name = 'products' and column_name like 'piece%'`);
const cons = await q(`select conname c from pg_constraint where conname in ('products_piece_weight', 'products_sold_by_weight', 'products_min_qty_steps') order by conname`);
ok(cols.length === 0 && cons.map((r) => r.c).join(',') === 'products_min_qty_steps,products_sold_by_weight',
  `the weight of one piece is gone, the new rules are in (columns: ${cols.map((r) => r.c)}; rules: ${cons.map((r) => r.c)})`);
await db.exec(`update public.products set min_qty = null where name = 'Banana'; update public.products set unit = 'bunch', step = 1 where name = 'Curry Leaves'`);
for (const [sql, label] of [
  [`update public.products set unit = 'piece', step = 1 where name = 'Papaya'`, 'Papaya (solo) by the piece'],
  [`update public.products set unit = 'bunch', step = 1 where name = 'Banana'`, 'Banana (group) by the bunch'],
  [`update public.products set kind = 'group' where name = 'Curry Leaves'`, 'greens sold by the bunch made group'],
  [`insert into public.products (name, category, unit, price) values ('Eggs', 'Fruits', 'dozen', 90)`, 'a new product sold by the dozen, not greens'],
  [`update public.products set min_qty = 1.1 where name = 'Papaya'`, 'a minimum of 1.1 kg (not whole 250 g steps)'],
  [`update public.products set min_qty = 0 where name = 'Papaya'`, 'a minimum of 0'],
  [`update public.products set min_qty = 1.5 where name = 'Curry Leaves'`, 'a minimum of 1.5 bunches'],
]) await throws(`${as(farmer)} ${sql}`, `${label} rejected`, 'check constraint');
await asAdmin(`update public.products set unit = 'piece', step = 1 where name = 'Curry Leaves'; update public.products set unit = 'g', step = 250, min_qty = 500 where name = 'Mushroom'`);
ok((await soldAs())['Curry Leaves'].startsWith('piece') && (await q(`select unit, min_qty::int m from public.products where name = 'Mushroom'`))[0].m === 500,
  'greens can be sold by the piece; by the gram is by weight too (500 g minimum)');
await asAdmin(`update public.products set unit = 'bunch', step = 1 where name = 'Curry Leaves'; update public.products set unit = 'kg', step = 0.25, min_qty = null where name = 'Mushroom'`);
const coconut = (await q(`select id from public.products where name = 'Coconut'`))[0].id;
await asAdmin(`update public.products set shown = true where id = ${woodApple}`);
for (const [qty, label] of [[0.75, '750 g'], [0.25, '250 g']]) {
  try { await order(customer, { zone: 'Channapatna', items: [{ product_id: papaya, qty }] }); ok(false, `${label} of papaya rejected (expected an error)`); }
  catch (e) { ok(e.message.includes('Papaya starts at 1 kg'), `${label} of papaya rejected: it starts at 1 kg → "${e.message}"`); }
}
const pk = await order(customer, { zone: 'Channapatna', items: [{ product_id: papaya, qty: 1.25 }, { product_id: woodApple, qty: 0.25 }] });
ok(pk.items.map((it) => `${it.name} ${it.qty} ${it.unit}`).join(', ') === 'Papaya 1.25 kg, Wood Apple 0.25 kg', `1.25 kg of papaya and 250 g of wood apple accepted (${pk.items.map((it) => it.qty).join(', ')})`);
await asAdmin(`update public.products set min_qty = 0.5 where name = 'Banana'`);
try { await order(customer, { zone: 'Channapatna', items: [{ product_id: banana, qty: 0.25 }] }); ok(false, 'under a 500 g minimum rejected (expected an error)'); }
catch (e) { ok(e.message.includes('Banana starts at 500 g'), `250 g under a 500 g minimum rejected → "${e.message}"`); }
await asAdmin(`update public.products set min_qty = null where name = 'Banana'; update public.products set min_qty = 2 where name = 'Curry Leaves'`);
try { await order(customer, { zone: 'Channapatna', items: [{ product_id: curry, qty: 1 }] }); ok(false, 'under a 2-bunch minimum rejected (expected an error)'); }
catch (e) { ok(e.message.includes('Curry Leaves starts at 2 bunches.'), `1 bunch under a 2-bunch minimum rejected, in the app's words → "${e.message}"`); }
await asAdmin(`update public.products set min_qty = null where name = 'Curry Leaves'`);
const labels = (await q(`select public.qty_label(v.q, v.u) l from (values (0.25, 'kg'), (1, 'kg'), (1.25, 'kg'), (750, 'g'), (1250, 'g'),
  (1, 'bunch'), (2, 'bunch'), (3, 'piece'), (1.5, 'litre'), (2, 'dozen'), (2, 'pack')) v(q, u)`)).map((r) => r.l).join(', ');
ok(labels === '250 g, 1 kg, 1.25 kg, 750 g, 1.25 kg, 1 bunch, 2 bunches, 3 pieces, 1.5 litres, 2 dozen, 2 packs', `amounts read as in the app (qtyLabel): ${labels}`);
// The unit the app showed (2026-12-08): an amount from a cart filled before the product changed how
// it's sold isn't taken in the new unit ("2 pieces" of papaya as 2 kg; 500 g as 500 kg).
const mushroom = (await q(`select id from public.products where name = 'Mushroom'`))[0].id;
await asAdmin(`update public.products set unit = 'g', step = 250 where id = ${mushroom}`);
for (const [items, label, match] of [
  [[{ product_id: papaya, qty: 2, unit: 'piece' }], '"2 pieces" of papaya, now sold by the kg', 'Papaya is sold by the kg now: please add it again.'],
  [[{ product_id: banana, qty: 0.5, unit: 'kg' }, { product_id: mushroom, qty: 0.5, unit: 'kg' }], '500 g of mushroom from before it went by the gram', 'Mushroom is sold by weight now: please add it again.'],
  [[{ product_id: curry, qty: 1, unit: 'kg' }], 'curry leaves from a cart that had them by the kg', 'Curry Leaves is sold by the bunch now'],
]) {
  try { await order(customer, { zone: 'Channapatna', items }); ok(false, `${label} rejected (expected an error)`); }
  catch (e) { ok(e.message.includes(match), `${label} rejected → "${e.message}"`); }
}
await asAdmin(`update public.products set unit = 'kg', step = 0.25 where id = ${mushroom}`);
const sameUnit = await order(customer, { zone: 'Channapatna', items: [{ product_id: papaya, qty: 1, unit: 'kg' }, { product_id: curry, qty: 1, unit: 'bunch' }, { product_id: banana, qty: 0.25 }] });
ok(sameUnit.items.map((it) => `${it.qty} ${it.unit}`).join(', ') === '1 kg, 1 bunch, 0.25 kg', `the unit the product is sold by, or none (an older app), accepted: ${sameUnit.items.map((it) => `${it.qty} ${it.unit}`).join(', ')}`);

const margin = async () => (await q('select weigh_margin m from public.app_settings'))[0].m;
ok(await margin() === 10, 'weighed produce may vary by ±10 % to start with');
await db.exec(`${as(customer)} update public.app_settings set weigh_margin = 40 where id = 1`); await db.exec('reset role');
ok(await margin() === 10, "a customer can't change the ± margin");
for (const m of [-1, 51]) await throws(`${as(farmer)} update public.app_settings set weigh_margin = ${m} where id = 1`, `a margin of ${m} % rejected`, 'check constraint');

// The farm's UPI ID, for the Account payment QR and the "Out for delivery" / "Delivered" WhatsApp
// messages (owner's request, 2026-12-08). Null (no UPI ID set) is fine; a wrongly shaped one isn't.
const upiId = async () => (await q('select upi_id u from public.app_settings'))[0].u;
await asAdmin(`update public.app_settings set upi_id = '9535001169@upi' where id = 1`);
ok(await upiId() === '9535001169@upi', 'a UPI ID (name@bank) is accepted');
for (const bad of ['not-a-upi-id', '@upi', 'x@', 'a b@upi']) await throws(`${as(farmer)} update public.app_settings set upi_id = '${bad}' where id = 1`, `"${bad}" rejected as a UPI ID`, 'check constraint');
await asAdmin(`update public.app_settings set upi_id = null where id = 1`);
ok(await upiId() === null, 'clearing the UPI ID (no QR shown) is fine');
await asAdmin(`update public.app_settings set upi_id = 'bharath.farm@oksbi' where id = 1`);

// What an order keeps of it.
const w1 = await order(customer, { zone: 'Channapatna', items: [
  { product_id: banana, qty: 0.5, vary: 99, piece_min_g: 1 }, { product_id: papaya, qty: 1.25, done_actual: 9 }, { product_id: curry, qty: 1 }, { product_id: coconut, qty: 0.5, piece_max_g: 900 }] });
const pick = (it) => Object.fromEntries(['kind', 'vary', 'piece_min_g', 'piece_max_g', 'done_actual'].filter((k) => k in it).map((k) => [k, it[k]]));
ok(JSON.stringify(w1.items.map(pick)) === JSON.stringify([{ kind: 'group', vary: 10 }, { kind: 'solo', vary: 10 }, { kind: 'leaf' }, { kind: 'solo', vary: 10 }]),
  `each item keeps how it's weighed (banana, papaya and coconut ±10 %, curry leaves never), nothing from the app: ${JSON.stringify(w1.items.map(pick))}`);
const bananaPrice = Number((await q(`select price from public.products where id = ${banana}`))[0].price);
const expected = 0.5 * bananaPrice + 1.25 * 34 + 1 * Number((await q(`select price from public.products where id = ${curry}`))[0].price) + 0.5 * 57;
ok(Math.abs(Number(w1.t) - expected) < 0.01, `the estimate is each amount at its price (₹${w1.t} = ₹${expected})`);
await asAdmin(`update public.app_settings set weigh_margin = 15 where id = 1`);
const w2 = await order(customer, { zone: 'Channapatna', items: [{ product_id: banana, qty: 0.25 }] });
ok(w2.items[0].vary === 15, 'after the admin changes the margin to ±15 %, a new order keeps 15');
ok((await got(w1.id)).items[0].vary === 10, '…and the order before it keeps 10');

// Weighed at harvest: each delivery's weight stays with what was delivered.
const items = (rows, edits) => `'${JSON.stringify(rows.map((it, i) => {
  const next = { ...it };
  for (const [k, v] of Object.entries(edits[i] ?? {})) { if (v === null) delete next[k]; else next[k] = v; }
  return next;
}))}'::jsonb`;
const wid = w1.id;
await asAdmin(setStatus(wid, 'confirmed', 'harvesting'));
let wi = (await got(wid)).items;
await asAdmin(`update public.orders set items = ${items(wi, [{ later: 0.25, actual: 0.27 }, { actual: 1.31 }])} where id = ${wid}`);
wi = (await got(wid)).items;
ok(wi[0].actual === 0.27 && wi[0].later === 0.25 && wi[1].actual === 1.31, 'while harvesting, an admin types the weights: 270 g of banana, 1.31 kg for the 1.25 kg papaya');
await throws(`${as(farmer)} update public.orders set items = ${items(wi, [{ done_actual: 5 }])} where id = ${wid}`, "an admin can't write what was delivered and weighed", 'Only the amount');
await asAdmin(setStatus(wid, 'out_for_delivery', 'delivered'));
let wg = await got(wid);
const weighOf = (it) => `${it.done ?? '-'}/${it.done_actual ?? '-'}/${it.done_weighed ?? '-'}/${'actual' in it ? it.actual : '-'}`;
ok(wg.status === 'partly_delivered' && weighOf(wg.items[0]) === '0.25/0.27/0.25/-' && weighOf(wg.items[1]) === '1.25/1.31/1.25/-' && weighOf(wg.items[2]) === '1/-/-/-',
  `delivered: each weight moves to what was delivered, and the Actual boxes are empty again (done/weighed/covering/actual: ${wg.items.slice(0, 3).map(weighOf).join(', ')})`);
await asAdmin(setStatus(wid, 'harvesting'));
await asAdmin(`update public.orders set items = ${items((await got(wid)).items, [{ actual: 0.24 }])} where id = ${wid}; ${setStatus(wid, 'out_for_delivery', 'delivered')}`);
wg = await got(wid);
ok(wg.status === 'delivered' && weighOf(wg.items[0]) === '0.5/0.51/0.5/-', `the rest of the banana, weighed 240 g: delivered, 510 g for the 500 g (${weighOf(wg.items[0])})`);
const w3 = await newOrder([{ product_id: banana, qty: 1 }]);
await asAdmin(`${setStatus(w3, 'confirmed', 'harvesting')} update public.orders set items = ${items((await got(w3)).items, [{ later: 0.5 }])} where id = ${w3}; ${setStatus(w3, 'out_for_delivery', 'delivered', 'harvesting')}`);
await asAdmin(`update public.orders set items = ${items((await got(w3)).items, [{ actual: 0.47 }])} where id = ${w3}; ${setStatus(w3, 'out_for_delivery', 'delivered')}`);
wg = await got(w3);
ok(wg.status === 'delivered' && weighOf(wg.items[0]) === '1/0.47/0.5/-', `a first delivery not weighed, the second weighed 470 g: only the second 500 g counts as weighed (${weighOf(wg.items[0])})`);
const w4 = await newOrder([{ product_id: banana, qty: 0.5 }]);
await asAdmin(`${setStatus(w4, 'confirmed', 'harvesting')} update public.orders set items = ${items((await got(w4)).items, [{ actual: 0.46 }])} where id = ${w4}; ${setStatus(w4, 'out_for_delivery', 'delivered')}`);
wg = await got(w4);
ok(wg.status === 'delivered' && JSON.stringify(wg.items.map(weighOf)) === '["-/-/-/0.46"]', `a plain order keeps its weight as typed (${weighOf(wg.items[0])})`);

// "Completed" (completed_at): shared across every admin's phone, not kept on just one (owner's
// report, 2026-12-08: a second admin never saw a delivered order at all).
const w5 = await newOrder([{ product_id: banana, qty: 0.5 }]);
await asAdmin(`${setStatus(w5, 'confirmed', 'harvesting', 'out_for_delivery', 'delivered')}`);
ok((await got(w5)).completed_at === null, 'freshly delivered: not completed yet (stays on every admin\'s Open list)');
await asAdmin(`update public.orders set completed_at = now() where id = ${w5}`);
ok((await got(w5)).completed_at !== null, 'an admin taps "Completed": completed_at is set');
await asAdmin(setStatus(w5, 'out_for_delivery')); // Undo, back off "delivered"
ok((await got(w5)).completed_at === null, 'Undo (off "delivered") clears it: a re-delivery needs completing again');
await asAdmin(setStatus(w5, 'delivered'));
ok((await got(w5)).completed_at === null, 're-delivered: not completed yet, even though it was before');
// RLS lets only admins update orders at all, so this reaches no row (not an error): nothing changes.
await db.exec(`${as(customer)} update public.orders set completed_at = now() where id = ${w5}`); await db.exec('reset role');
ok((await got(w5)).completed_at === null, "a customer's update reaches no row (RLS): completed_at stays null");

// Push tokens (Bharath's request, 2026-12-11: a notification per status change, plus a daily
// admin digest). Each phone's own row only — not even another admin can read it over the API;
// the Edge Functions read every token with the service role, which bypasses RLS entirely.
await db.exec(`${as(customer)} insert into public.push_tokens (user_id, token) values ('${customer}', 'ExponentPushToken[cust]')`); await db.exec('reset role');
await db.exec(`${as(farmer)} insert into public.push_tokens (user_id, token) values ('${farmer}', 'ExponentPushToken[farmer]')`); await db.exec('reset role');
await db.exec(as(customer)); const customerTokens = await q('select token from public.push_tokens'); await db.exec('reset role');
ok(customerTokens.length === 1 && customerTokens[0].token === 'ExponentPushToken[cust]', 'a customer sees only their own push token');
await throws(`${as(customer)} insert into public.push_tokens (user_id, token) values ('${farmer}', 'ExponentPushToken[sneaky]')`, "a customer can't register a token for someone else", 'row-level security');
await db.exec(`${as(customer)} delete from public.push_tokens`); await db.exec('reset role');
ok((await q('select count(*)::int n from public.push_tokens where user_id = $1', [customer]))[0].n === 0, 'a customer can remove their own token (e.g. signing out)');
await throws(`set role anon; insert into public.push_tokens (user_id, token) values ('${customer}', 'ExponentPushToken[anon]')`, "signed-out visitors can't register a token", 'permission denied');

// Re-running the schema keeps the admins' choices.
await asAdmin(`update public.products set kind = 'solo' where name = 'Kopra'; update public.products set min_qty = null where name = 'Papaya';
  update public.products set min_qty = 0.75 where name = 'Wood Apple'`);
await db.exec(schema);
const kept = await soldAs();
ok(await kindOf('Kopra') === 'solo' && await margin() === 15 && kept.Papaya.endsWith('min null') && kept['Wood Apple'].endsWith('min 0.75'),
  `re-running schema.sql keeps the groups, the minimums (Papaya's cleared, Wood Apple's 750 g) and the margin as the admins left them: ${kept.Papaya}; ${kept['Wood Apple']}`);
ok(await upiId() === 'bharath.farm@oksbi', `…and the UPI ID: ${await upiId()}`);

console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
