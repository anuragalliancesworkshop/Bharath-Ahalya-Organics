// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Layout check of the Farm (admin) tab on a narrow phone, a phone and a laptop: the section buttons
// (Orders, Products, Categories, Settings) must be fully visible, never covered by the section below;
// each product's price box and stock switch must sit on one line, on screen, with its "shown in the
// shop" switch on screen below them; each delivery area's two
// fee boxes (usual delivery, chosen date & time) side by side, on screen; and on a laptop the
// heading, buttons and cards must line up in one column. Users shows its two parts side by side.
// Partial delivery is checked with two made-up orders added to the orders this browser reads (never
// saved): Farm → Orders shows − / + while harvesting and what's coming later, My orders shows
// "Coming today" / "Coming later", and "Chat with Bharath" is in the app's dark green.
// Then Users → Create account makes a real throwaway account with an order (E2E_NEIGHBOUR_PHONE,
// default 9000000304), checked through the API and deleted at the end.
//
//   node e2e/farm-layout.mjs        (from apps/mobile, after a web build into dist/; or set E2E_URL)
//
// Admin screens need an admin. This signs up a throwaway customer (E2E_FARM_PHONE, default
// 9000000302) and, in this test browser only, rewrites the profile reply to read "admin with a
// password". The server still treats the account as a customer, so its security rules hide other
// people's data and refuse any save: it's a layout check only. The account is deleted at the end.

import { join } from 'node:path';

import { launch, sleep } from './cdp.mjs';
import { APP, KEY, SB, apiDelete, apiToken, expect, runDir, serveDist, step } from './common.mjs';

const PHONE = process.env.E2E_FARM_PHONE ?? '9000000302';
// The neighbour the throwaway admin makes an account for in Users → Create account (deleted at the end).
const NEIGHBOUR = process.env.E2E_NEIGHBOUR_PHONE ?? '9000000304';
const run = runDir('farm-layout');
const SHOTS = join(run, 'shots');
const server = serveDist();
const SECTIONS = ['Orders', 'Products', 'Categories', 'Users', 'Settings'];

/** Where each section button is, whether its centre and bottom edge can really be seen, and the column edges. */
const measure = (page) =>
  page.eval(`(() => {
    const sections = ${JSON.stringify(SECTIONS)};
    const chips = [...document.querySelectorAll('[role="button"]')].filter((e) => sections.includes(e.innerText.trim()) && e.getBoundingClientRect().width);
    const seen = (e, x, y) => { const hit = document.elementFromPoint(x, y); return !!hit && (hit === e || e.contains(hit)); };
    const out = chips.map((e) => {
      const r = e.getBoundingClientRect();
      // The strip scrolls sideways on a narrow phone, so a button may run past either edge: test the
      // part that's on screen (or treat it as fine if it's almost all off to the side, scrollable).
      const x = Math.max(6, Math.min(r.left + r.width / 2, innerWidth - 6));
      const offSide = r.left > innerWidth - 12 || r.right < 12;
      return { label: e.innerText.trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left),
               centre: offSide || seen(e, x, r.top + r.height / 2), bottomEdge: offSide || seen(e, x, r.bottom - 3) };
    });
    const eyebrow = [...document.querySelectorAll('div, span')].find((e) => /^BHARATH.S CORNER$/.test(e.innerText.trim()) && !e.children.length);
    return { chips: out, headingLeft: eyebrow ? Math.round(eyebrow.getBoundingClientRect().left) : null };
  })()`);

/** Products section: product cards whose price box and stock switch aren't on one line, or that spill off screen. */
const productRowProblems = (page) =>
  page.eval(`(() => {
    const out = [];
    for (const input of document.querySelectorAll('[aria-label^="Price of "]')) {
      const name = input.getAttribute('aria-label').slice('Price of '.length);
      const sw = document.querySelector('[aria-label="' + CSS.escape(name) + ' in stock"]');
      const a = input.getBoundingClientRect();
      if (!a.width) continue;
      if (!sw) { out.push(name + ': no stock switch'); continue; }
      const b = sw.getBoundingClientRect();
      if (Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) > 8) out.push(name + ': price and stock switch on different lines');
      if (b.right > innerWidth || a.right > innerWidth) out.push(name + ': runs off the screen');
      // The "shown in the shop" switch (owner's request, 2026-12-06: hide a product out of season)
      const shown = document.querySelector('[aria-label="' + CSS.escape(name) + ' shown in the shop"]');
      if (!shown) { out.push(name + ': no "shown in the shop" switch'); continue; }
      const c = shown.getBoundingClientRect();
      if (!c.width || c.right > innerWidth || c.left < 0) out.push(name + ': "shown in the shop" switch off the screen');
      if (c.top < b.bottom - 2) out.push(name + ': "shown in the shop" switch overlaps the price line');
    }
    return { checked: document.querySelectorAll('[aria-label^="Price of "]').length, problems: out };
  })()`);

/** Settings → Delivery: each area's two fee boxes, with their values and positions. */
const deliveryFees = (page) =>
  page.eval(`(() => {
    const areas = {};
    for (const input of document.querySelectorAll('[aria-label*=" fee for "]')) {
      const [kind, area] = input.getAttribute('aria-label').split(' fee for ');
      const r = input.getBoundingClientRect();
      (areas[area] ??= {})[kind] = { value: input.value, top: Math.round(r.top), right: Math.round(r.right) };
    }
    return { areas, width: innerWidth };
  })()`);

/** The left edge of the section's first card or button, to compare with the heading. */
const contentLeft = (page, text) =>
  page.eval(`(() => {
    const el = [...document.querySelectorAll('div, span')].find((e) => e.innerText.trim() === ${JSON.stringify(text)} && !e.children.length && e.getBoundingClientRect().width);
    if (!el) return null;
    // Walk up to the card / button box (the first ancestor with a visible background).
    let box = el;
    while (box.parentElement && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') box = box.parentElement;
    return Math.round(box.getBoundingClientRect().left);
  })()`);

console.log(`Screenshots: ${SHOTS}`);
console.log('Before:', await apiDelete(PHONE), '/', await apiDelete(NEIGHBOUR));
const page = await launch({ profile: join(run, 'profile'), shots: SHOTS });
const admin = (p) => (p && typeof p === 'object' && 'is_admin' in p ? { ...p, is_admin: true, password_set: true } : p);
await page.rewriteJson('/rest/v1/profiles', (j) => (Array.isArray(j) ? j.map(admin) : admin(j)));

// Partial delivery (Bharath's request, 2026-12-07): two made-up orders added to every list of orders
// this browser reads (never saved anywhere). One is being harvested with part kept for later; the
// other is partly delivered.
const fakeItem = (name, emoji, unit, qty, price, extra = {}) => ({ product_id: 0, name, emoji, unit, qty, price, ...extra });
const fakeOrder = (id, status, items) => ({
  id, user_id: '00000000-0000-0000-0000-000000000000', items, status,
  total_estimate: items.reduce((sum, i) => sum + i.qty * i.price, 0),
  delivery_name: 'E2E Partial', phone: PHONE, address: 'Test street', note: null, delivery_zone: 'Channapatna', delivery_fee: 0,
  delivery_date: null, delivery_slot: null, pincode: '562160', location_url: null, created_at: new Date().toISOString(),
});
const FAKE_ORDERS = [
  fakeOrder(900001, 'harvesting', [
    fakeItem('Banana', '🍌', 'kg', 0.5, 27, { later: 0.25 }),
    fakeItem('Curry Leaves', '🌿', 'bunch', 2, 16, { later: 2 }),
    fakeItem('Papaya', '🍈', 'kg', 1, 34),
  ]),
  fakeOrder(900002, 'partly_delivered', [fakeItem('Banana', '🍌', 'kg', 0.5, 27, { done: 0.25 }), fakeItem('Papaya', '🍈', 'kg', 1, 34, { done: 1 })]),
];
await page.rewriteJson('/rest/v1/orders', (j, req) => (req.method === 'GET' && Array.isArray(j) ? [...FAKE_ORDERS, ...j] : j));

let failed = false;
try {
  await step('Sign up a throwaway account; the Farm tab shows (test browser only)', async () => {
    await page.goto(APP);
    await page.waitText('Mobile number', 20000);
    await page.type('10-digit number', PHONE);
    await page.click({ text: 'Continue' });
    await page.waitText('Create your account');
    await page.type('Full name', 'E2E Farm Layout');
    await page.type('6 digits, e.g. 562160', '562160');
    await page.click({ text: 'Create account' });
    await page.click({ text: 'Farm' }, 20000);
    await page.waitText('Settings');
  });

  for (const width of [360, 412, 1366]) {
    await step(`${width}px: every section button fully visible, never covered`, async () => {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await sleep(500);
      const notes = [];
      for (const section of SECTIONS) {
        // role 'button': the Farm section buttons, not the bottom tabs (there's an "Orders" tab too).
        // On the broken layout the buttons are covered, so clicking can fail: count that as the bug.
        await page.click({ text: section, role: 'button' }, 4000).catch(() => {
          throw new Error(`${section}: its section button can't be clicked (covered or cut off)`);
        });
        await sleep(1200); // let the section load its data
        await page.shot(`${width}-${section.toLowerCase()}`);
        const m = await measure(page);
        expect(m.chips.length === SECTIONS.length, `${section}: found ${m.chips.length} section buttons`);
        const hidden = m.chips.filter((c) => !c.centre || !c.bottomEdge).map((c) => c.label);
        expect(!hidden.length, `${section}: covered or cut off: ${hidden.join(', ')}`);
        if (section === 'Products') {
          const p = await productRowProblems(page);
          expect(p.checked > 0, 'Products: no product rows found');
          expect(!p.problems.length, `Products: ${p.problems.slice(0, 5).join('; ')}`);
          notes.push(`${p.checked} product rows tidy`);
        }
        if (section === 'Settings') {
          // The delivery areas load on their own: wait for them rather than trust the pause above.
          await page.waitFor(async () => (await page.eval(`document.querySelectorAll('[aria-label*=" fee for "]').length`)) > 0, 10000, 'the delivery fee boxes');
          const d = await deliveryFees(page);
          const areas = Object.entries(d.areas);
          expect(areas.length >= 1, 'Settings: no delivery fee boxes found');
          const usual = 'Usual delivery';
          const chosen = 'Chosen date & time';
          const bad = areas.filter(([, f]) => !f[usual] || !f[chosen] || f[usual].top !== f[chosen].top || f[chosen].right > d.width).map(([a]) => a);
          expect(!bad.length, `Delivery: the two fee boxes aren't side by side on screen for ${bad.join(', ')}`);
          notes.push(`Delivery: ${areas.map(([a, f]) => `${a} ₹${f[usual].value} / ₹${f[chosen].value}`).join(', ')}`);
          await page.eval(`document.querySelector('[aria-label*=" fee for "]').scrollIntoView({ block: 'start' }); 1`);
          await sleep(300);
          await page.shot(`${width}-settings-delivery`);
        }
        if (section === 'Users') {
          // Its two parts, side by side and on screen.
          const tabs = await page.eval(`[...document.querySelectorAll('[role="tablist"][aria-label="Users"] [role="tab"]')].map((e) => { const r = e.getBoundingClientRect();
            return { text: e.innerText.replace(/[^\\x20-\\x7e]/g, '').trim(), top: Math.round(r.top), left: r.left, right: r.right }; })`);
          expect(tabs.map((t) => t.text).join(' | ') === 'Territories | Create account', `Users: its parts read ${JSON.stringify(tabs)}`);
          expect(tabs[0].top === tabs[1].top && tabs.every((t) => t.left >= 0 && t.right <= width), `Users: its parts aren't side by side on screen: ${JSON.stringify(tabs)}`);
          notes.push('Users: Territories | Create account');
        }
        if (width === 1366) {
          const first = { Orders: null, Products: 'Add a product', Categories: null, Users: 'Territories', Settings: 'Contact details' }[section];
          if (first) {
            const left = await contentLeft(page, first);
            expect(left !== null && Math.abs(left - (m.headingLeft ?? -999)) <= 2,
              `${section}: heading at ${m.headingLeft}px but content at ${left}px (should line up)`);
            notes.push(`${section}: heading ${m.headingLeft}px, content ${left}px`);
          }
        }
      }
      return notes.join('; ') || `all ${SECTIONS.length} sections`;
    });
  }

  // Bharath's requests (2026-12-07): partial delivery in the same order, and "Chat with Bharath" in
  // the app's dark green. Shown with the made-up orders above (the server would refuse this test
  // admin's changes, so nothing is tapped).
  await step('Partial delivery (made-up orders): Farm has − / + and "Coming later"; the customer sees today and later; "Chat with Bharath" in dark green', async () => {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.click({ text: 'Orders', role: 'button' });
    await page.waitText('Order #900002');
    const farm = await page.eval(`(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height) }; };
      const button = (t) => { const e = [...document.querySelectorAll('[role="button"]')].find((b) => b.innerText.trim() === t); return e ? { t, ...box(e) } : { t, missing: true }; };
      return {
        rows: document.querySelectorAll('[data-testid="harvest-row"]').length,
        steppers: [...document.querySelectorAll('[aria-label$=" today"]')].map((e) => ({ label: e.getAttribute('aria-label'), ...box(e) })),
        later: document.querySelector('[data-testid="harvest-later"]')?.innerText ?? '',
        partly: [...document.querySelectorAll('[data-testid^="order-part-"]')].map((e) => e.innerText.replace(/[^\\x20-\\x7e₹]/g, ' ').replace(/\\s+/g, ' ').trim()).join(' | '),
        actions: ['Out for delivery', 'Harvest the rest', 'Close'].map(button),
        width: innerWidth,
      };
    })()`);
    await page.shot('360-orders-partial');
    expect(farm.rows === 3 && farm.steppers.length === 6, `the harvest editor: ${farm.rows} rows, ${farm.steppers.length} − / + buttons`);
    expect(farm.steppers.every((s) => s.left >= 0 && s.right <= farm.width), `a − / + button runs off the screen: ${JSON.stringify(farm.steppers)}`);
    expect(/Coming later/i.test(farm.later) && /Banana\s*250 g/.test(farm.later) && /Curry Leaves\s*2 bunches/.test(farm.later), `"Coming later" reads: ${farm.later}`);
    expect(/Delivered.*Banana 250 g.*Papaya 1 kg.*Coming later.*Banana 250 g/i.test(farm.partly), `the partly delivered order reads: ${farm.partly}`);
    const [out, rest, close] = farm.actions;
    expect(!out.missing && !rest.missing && !close.missing, `buttons missing: ${JSON.stringify(farm.actions)}`);
    expect(rest.top === close.top && rest.right <= close.left && close.right <= farm.width && rest.height < 60 && close.height < 60,
      `"Harvest the rest" and "Close" aren't side by side, on one line, on screen: ${JSON.stringify([rest, close])}`);

    // The customer's side: My orders.
    // Scope every query to the Orders tab's list so the hidden Farm tab's admin cards are excluded.
    const list = `document.querySelector('[data-testid="my-orders-list"]')`;
    const listParts = `[...(${list} ?? document).querySelectorAll('[data-testid^="order-part-"]')]`;
    await page.click({ text: 'Orders', role: 'tab', contains: true });
    await page.waitText('My orders');
    await page.waitFor(async () => (await page.eval(`${listParts}.length`)) >= 4, 15000, 'My orders to show the made-up orders in parts');
    const mine = await page.eval(`(() => ({
      parts: ${listParts}.map((e) =>
        e.getAttribute('data-testid').slice(11) + ': ' + e.innerText.replace(/[^\\x20-\\x7e₹]/g, ' ').replace(/\\s+/g, ' ').trim()),
      chats: [...(${list} ?? document).querySelectorAll('[role="button"]')].filter((b) => b.innerText.includes('Chat with Bharath'))
        .map((b) => ({ text: b.innerText.replace(/[^\\x20-\\x7e]/g, '').trim(), bg: getComputedStyle(b).backgroundColor })),
      bills: [...(${list} ?? document).querySelectorAll('[role="button"]')].filter((b) => b.innerText.trim() === 'Bill').length,
      onWhatsApp: (${list} ?? document.body).innerText.includes('on WhatsApp'),
    }))()`);
    await page.shot('360-my-orders-partial');
    const parts = mine.parts.join(' | ');
    expect(/now: Coming today Banana 250 g Papaya 1 kg/i.test(parts) && /later: Coming later Banana 250 g Curry Leaves 2 bunches Bharath will bring these/i.test(parts),
      `the order being harvested reads: ${parts}`);
    expect(/done: Delivered Banana 250 g Papaya 1 kg/i.test(parts) && /later: Coming later Banana 250 g Bharath will bring these/i.test(parts), `the partly delivered order reads: ${parts}`);
    expect(!/₹/.test(parts), `the customer sees a price: ${parts}`);
    expect(mine.bills >= 2, `expected at least 2 "Bill" buttons, got ${mine.bills}`);
    expect(mine.chats.length >= 2 && mine.chats.every((c) => c.text === 'Chat with Bharath' && c.bg === 'rgb(28, 68, 39)') && !mine.onWhatsApp,
      `the chat button: ${JSON.stringify(mine.chats)}${mine.onWhatsApp ? ', and "on WhatsApp" is still on the page' : ''}`);
    await page.click({ text: 'Farm', role: 'tab', contains: true });
    await page.waitText('Settings');
    return `Farm: 3 rows with − / +, Coming later listed, Harvest the rest | Close side by side; customer: ${mine.parts.length} parts, ${mine.bills} "Bill" buttons, ${mine.chats.length} dark green "Chat with Bharath" buttons`;
  });

  // Owner's request (2026-12-06): out delivering, Bharath makes an account for a neighbour and adds
  // what they want. A real account and order on the live database (both deleted at the end). This
  // test admin isn't a real one, so the database won't let it accept the order: that's expected.
  await step('Users → Create account: a real account, with its pin code and an order; the admin stays signed in', async () => {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.click({ text: 'Users', role: 'button' });
    await page.click({ text: 'Create account', role: 'tab', contains: true });
    await page.waitText('Create an account');
    await page.type('Their name', 'E2E Neighbour');
    await page.type('10-digit number', NEIGHBOUR);
    await page.click({ text: 'Create account', role: 'button', contains: true });
    await page.waitText('Enter their 6-digit pin code.');
    await page.type('6 digits, e.g. 562160', '562160');
    await page.click({ label: 'More Banana' });
    await page.click({ text: 'Create account and order', role: 'button', contains: true });
    await page.waitText('Choose the delivery area for their order.');
    await page.click({ text: 'Channapatna · Free' });
    await page.shot('412-create-account');
    await page.click({ text: 'Create account and order', role: 'button', contains: true });
    await page.waitFor(async () => /has an account now\. Order #\d+ is placed/.test(await page.text()), 20000, 'the account and order to be made');
    await page.shot('412-created');
    const said = (await page.text()).match(/E2E Neighbour[^\n]*/)?.[0];
    // Through the API, as the new customer: the account, its pin code, the order.
    const token = await apiToken(NEIGHBOUR);
    expect(token, 'the new account cannot sign in with its number');
    const get = async (path) => (await fetch(`${SB}/rest/v1/${path}`, { headers: { apikey: KEY, authorization: `Bearer ${token}` } })).json();
    const [prof] = await get('profiles?select=full_name,phone,pincode');
    expect(prof?.full_name === 'E2E Neighbour' && prof.phone === NEIGHBOUR && prof.pincode === '562160', `the new profile: ${JSON.stringify(prof)}`);
    const orders = await get('orders?select=id,items,delivery_zone,pincode,status');
    expect(orders.length === 1 && orders[0].items[0].name === 'Banana' && orders[0].items[0].qty === 0.25
      && orders[0].delivery_zone === 'Channapatna' && orders[0].pincode === '562160', `their order: ${JSON.stringify(orders)}`);
    // The admin is still themselves on this device (the account was made on the side).
    await page.click({ text: 'Account' });
    await page.waitText('Your ID');
    const lines = (await page.text()).split('\n').map((s) => s.trim());
    expect(lines[lines.indexOf('Your ID') + 1] === `+91 ${PHONE.slice(0, 5)} ${PHONE.slice(5)}`, 'the admin was signed out or swapped');
    return `${said}; order #${orders[0].id}: 250 g banana, Channapatna, PIN 562160`;
  });
} catch {
  failed = true;
  await page.shot('zz-failure').catch(() => {});
} finally {
  console.log('After:', await apiDelete(PHONE), '/', await apiDelete(NEIGHBOUR));
  console.log('Errors in the page:', page.errors.length ? page.errors.slice(0, 10) : 'none');
  await page.close();
  server?.close();
  process.exitCode = failed ? 1 : 0;
}
