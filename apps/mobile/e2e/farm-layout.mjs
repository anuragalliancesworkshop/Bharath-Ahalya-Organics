// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Layout check of the Farm (admin) tab on a narrow phone, a phone and a laptop: the section buttons
// (Orders, Products, Categories, Settings) must be fully visible, never covered by the section below;
// each product's price box and stock switch must sit on one line, on screen, with its "shown in the
// shop" switch on screen below them; each delivery area's two
// fee boxes (usual delivery, chosen date & time) side by side, on screen; and on a laptop the
// heading, buttons and cards must line up in one column.
//
//   node e2e/farm-layout.mjs        (from apps/mobile, after a web build into dist/; or set E2E_URL)
//
// Admin screens need an admin. This signs up a throwaway customer (E2E_FARM_PHONE, default
// 9000000302) and, in this test browser only, rewrites the profile reply to read "admin with a
// password". The server still treats the account as a customer, so its security rules hide other
// people's data and refuse any save: it's a layout check only. The account is deleted at the end.

import { join } from 'node:path';

import { launch, sleep } from './cdp.mjs';
import { APP, apiDelete, expect, runDir, serveDist, step } from './common.mjs';

const PHONE = process.env.E2E_FARM_PHONE ?? '9000000302';
const run = runDir('farm-layout');
const SHOTS = join(run, 'shots');
const server = serveDist();
const SECTIONS = ['Orders', 'Products', 'Categories', 'Settings'];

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
console.log('Before:', await apiDelete(PHONE));
const page = await launch({ profile: join(run, 'profile'), shots: SHOTS });
const admin = (p) => (p && typeof p === 'object' && 'is_admin' in p ? { ...p, is_admin: true, password_set: true } : p);
await page.rewriteJson('/rest/v1/profiles', (j) => (Array.isArray(j) ? j.map(admin) : admin(j)));

let failed = false;
try {
  await step('Sign up a throwaway account; the Farm tab shows (test browser only)', async () => {
    await page.goto(APP);
    await page.waitText('Mobile number', 20000);
    await page.type('10-digit number', PHONE);
    await page.click({ text: 'Continue' });
    await page.waitText('Create your account');
    await page.type('Full name', 'E2E Farm Layout');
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
        if (width === 1366) {
          const first = { Orders: null, Products: 'Add a product', Categories: null, Settings: 'Contact details' }[section];
          if (first) {
            const left = await contentLeft(page, first);
            expect(left !== null && Math.abs(left - (m.headingLeft ?? -999)) <= 2,
              `${section}: heading at ${m.headingLeft}px but content at ${left}px (should line up)`);
            notes.push(`${section}: heading ${m.headingLeft}px, content ${left}px`);
          }
        }
      }
      return notes.join('; ') || 'all 4 sections';
    });
  }
} catch {
  failed = true;
  await page.shot('zz-failure').catch(() => {});
} finally {
  console.log('After:', await apiDelete(PHONE));
  console.log('Errors in the page:', page.errors.length ? page.errors.slice(0, 10) : 'none');
  await page.close();
  server?.close();
  process.exitCode = failed ? 1 : 0;
}
