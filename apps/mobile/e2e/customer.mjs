// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// End-to-end test of the customer side, in a real (headless) browser against the LIVE database:
// sign up with a throwaway number (and a pin code), browse (the tile layout on a phone and a laptop),
// ⓘ info (three points), cart, two orders (area fee and chosen-time fee; the pin code is required),
// account details (pin code, Google Maps link), the Dark mode switch, sign out and back in, the
// privacy page, deleting the account, and coming back with the same number.
// It also checks that each wait shows its loading label, and reports how long each took.
//
//   npm run app:e2e        (from the repo root: builds the web app into dist/, then runs this)
//
// Needs Edge (or Chrome: set E2E_BROWSER to its path). The throwaway account (E2E_PHONE, default
// 9000000301) is deleted at the end, which deletes its orders too; only its number stays, marked
// deleted. Test orders still use up order numbers: see "Testing the app" in CLAUDE.md for resetting
// the counter.

import { join } from 'node:path';

import { launch, sleep } from './cdp.mjs';
import { APP, KEY, SB, apiDelete, apiToken, expect, runDir, serveDist, step } from './common.mjs';

const PHONE = process.env.E2E_PHONE ?? '9000000301';
const run = runDir('customer');
const SHOTS = join(run, 'shots');
const server = serveDist();

const timings = [];
const spin = (label, w) => {
  timings.push({ label, ...w });
  return w.seenMs === null ? 'loading label not seen: the reply came first' : `loading label shown, done after ${w.goneMs} ms`;
};
const allTile = (page) => page.locate({ label: 'All,', prefix: true });

console.log(`Screenshots: ${SHOTS}`);
console.log('Before:', await apiDelete(PHONE));
const page = await launch({ profile: join(run, 'profile'), shots: SHOTS });
// Count the app's database requests (by table), to catch a screen that keeps reloading.
await page.send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__requests = [];
    const realFetch = window.fetch;
    window.fetch = function (input, ...rest) {
      const url = String((input && input.url) || input);
      if (url.includes('/rest/v1/')) window.__requests.push(new URL(url).pathname.replace('/rest/v1/', ''));
      return realFetch.call(this, input, ...rest);
    };`,
});
let failed = false;
try {
  await step('Sign-in screen loads', async () => {
    await page.goto(APP);
    await page.waitText('Mobile number', 20000);
    await sleep(400);
    await page.shot('01-signin');
  });

  await step('A wrong number shows an error', async () => {
    await page.type('10-digit number', '12345');
    await page.click({ text: 'Continue' });
    await page.waitText('Please enter your 10-digit mobile number.');
  });

  await step('New number: "Checking your number…", then the name step', async () => {
    await page.type('10-digit number', PHONE);
    const w = await page.clickAndWatch({ text: 'Continue' }, 'Checking your number…', '02-checking');
    await page.waitText('Create your account');
    return spin('Sign-in: new number', w);
  });

  await step('Create account: a pin code is needed; "Creating your account…", then the shop', async () => {
    await page.type('Full name', 'E2E Test');
    await page.click({ text: 'Create account' });
    await page.waitText('Please enter your 6-digit pin code.');
    await page.type('6 digits, e.g. 562160', '560 060'); // Kengeri, Bangalore; the space is dropped
    const w = await page.clickAndWatch({ text: 'Create account' }, 'Creating your account…', '03-creating');
    await page.waitFor(() => allTile(page), 20000, 'the All tile');
    await sleep(300);
    await page.shot('04-tiles');
    const lines = (await page.text()).split('\n').map((s) => s.trim());
    expect(!lines.includes('Farm'), 'a customer can see the Farm tab');
    return spin('Create account → shop', w);
  });

  await step('Shop home lists every product under the tiles', async () => {
    await page.waitText('Everything we have');
    const adds = await page.eval(`document.querySelectorAll('[aria-label="Add to cart"]').length`);
    expect(adds > 0, 'no products listed on the shop home');
    return `${adds} products with an Add button`;
  });

  // The owner's videos (2026-12-06): the shop reloaded itself nonstop (about 30 requests a second)
  // and its "Can't reach the farm" notice flickered. Left alone, it should ask for nothing.
  await step('Shop home sits still: no reloading on its own', async () => {
    await sleep(1500);
    const start = await page.eval('window.__requests.length');
    await sleep(5000);
    const extra = await page.eval(`window.__requests.slice(${start})`);
    expect(extra.length <= 2, `the shop home made ${extra.length} requests in 5 s on its own: ${extra.slice(0, 6).join(', ')}…`);
    return `${extra.length} requests in 5 s`;
  });

  // Tile and product boxes, measured in the page (products: testID "product-row").
  const measure = () =>
    page.eval(`(() => {
      const box = (e) => e.getBoundingClientRect();
      const all = [...document.querySelectorAll('[aria-label$=" items"], [aria-label$=" item"]')].filter((e) => e.getBoundingClientRect().width);
      const tiles = all.map((e) => ({ all: e.getAttribute('aria-label').startsWith('All,'), ...JSON.parse(JSON.stringify(box(e))) }));
      const rows = [...document.querySelectorAll('[data-testid="product-row"]')].map(box).filter((r) => r.width);
      const w = (rs) => [...new Set(rs.map((r) => Math.round(r.width)))];
      const top = (r) => Math.round(r.top);
      const allTile = tiles.find((t) => t.all);
      const rest = tiles.filter((t) => !t.all);
      const perRow = [...new Set(rest.map(top))].map((y) => rest.filter((t) => top(t) === y).length);
      return { tiles: tiles.length, tileRows: new Set(tiles.map(top)).size, tileWidths: w(tiles),
               allWidth: Math.round(allTile?.width ?? 0), allAlone: !!allTile && tiles.filter((t) => top(t) === top(allTile)).length === 1,
               restWidths: w(rest), restPerRow: perRow,
               productLefts: new Set(rows.map((r) => Math.round(r.left))).size, productWidths: w(rows) };
    })()`);
  const at = async (width, shot) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    if (shot) await page.shot(shot);
    return measure();
  };
  // A phone (owner's layout, 2026-12-06): "All" alone across the full width, the other tiles two to a
  // row, all the same width (a lone last one keeps that width), products all the same width.
  const phoneTiles = (m, width) => {
    expect(m.allAlone, `at ${width}px, the All tile shares its row`);
    expect(m.restWidths.length === 1, `at ${width}px, category tile widths differ: ${m.restWidths.join(', ')}px`);
    expect(m.restPerRow.every((n, i) => n === 2 || (n === 1 && i === m.restPerRow.length - 1)), `at ${width}px, category tiles per row: ${m.restPerRow.join(', ')}`);
    expect(m.allWidth > m.restWidths[0] * 1.8, `at ${width}px, the All tile (${m.allWidth}px) isn't the big one (others ${m.restWidths[0]}px)`);
    expect(m.productWidths.length === 1, `at ${width}px, product widths differ: ${m.productWidths.join(', ')}px`);
    return `All ${m.allWidth}px alone, then ${m.restPerRow.join(' + ')} tiles of ${m.restWidths[0]}px`;
  };

  await step('Narrow phone (360px): a big All tile, then the categories two to a row', async () => {
    return phoneTiles(await at(360, '04a-phone-360'), 360);
  });

  await step('Laptop width: all tiles in one row, products two to a row, all aligned', async () => {
    const m = await at(1366, '04b-laptop');
    const phone = await at(412);
    expect(m.tileRows === 1, `tiles are on ${m.tileRows} rows`);
    expect(m.tileWidths.length === 1, `tile widths differ: ${m.tileWidths.join(', ')}px`);
    expect(m.productWidths.length === 1, `product widths differ: ${m.productWidths.join(', ')}px`);
    return `${m.tiles} tiles in one row, each ${m.tileWidths[0]}px; products ${m.productWidths[0]}px; 412px phone: ${phoneTiles(phone, 412)}`;
  });

  await step('All produce: prices; ⓘ shows the harvest place and exactly three points', async () => {
    await page.click({ label: 'All,', prefix: true });
    await page.waitText('All produce');
    await page.waitText('₹');
    await sleep(400);
    await page.shot('05-all');
    await page.click({ label: 'About', prefix: true });
    await page.waitText('Grown and harvested at');
    await sleep(300);
    await page.shot('06-info');
    // The owner's rule (2026-12-06): always three bullet points, never a paragraph.
    const points = await page.eval(`[...document.querySelectorAll('[data-testid="info-point"]')].map((e) => e.innerText.trim())`);
    expect(points.length === 3 && points.every(Boolean), `the ⓘ shows ${points.length} points: ${JSON.stringify(points)}`);
    await page.click({ label: 'Close' });
    await page.waitFor(async () => !(await page.has('Grown and harvested at')), 5000, 'the ⓘ sheet to close');
  });

  await step('Add two products (250 g steps): the cart bar counts them', async () => {
    await page.click({ label: 'Add to cart' });
    await page.waitText('250 g');
    await page.click({ label: 'More' });
    await page.waitText('500 g');
    await page.click({ label: 'Add to cart' });
    await page.waitText('2 items in your cart');
    await page.shot('07-cartbar');
  });

  // The delivery area tiles, measured in the page: the radios whose first line is an area name.
  const areaTiles = () =>
    page.eval(`(() => [...document.querySelectorAll('[role="radio"]')]
      .filter((e) => /^(Channapatna|Ramanagara|Bangalore)\\n/.test(e.innerText))
      .map((e) => { const r = e.getBoundingClientRect(); return { text: e.innerText.replace(/\\n/g, ' · '), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) }; }))()`);

  await step('Cart → Checkout: "Loading delivery areas…", area tiles one to a row, nothing preselected', async () => {
    await page.click({ text: 'View cart' });
    await page.waitText('Bharath weighs your order');
    await sleep(300);
    await page.shot('08-cart');
    const w = await page.clickAndWatch({ text: 'Checkout' }, 'Loading delivery areas…', '09-areas-loading');
    await page.waitText('Bangalore');
    await sleep(300);
    const tiles = await areaTiles();
    expect(tiles.length === 3, `expected 3 area tiles, found ${JSON.stringify(tiles)}`);
    expect(new Set(tiles.map((t) => t.w)).size === 1 && new Set(tiles.map((t) => t.h)).size === 1, `area tiles differ in size: ${JSON.stringify(tiles)}`);
    // One area to a row (owner's request, 2026-12-08: three across made names wrap unevenly), top to
    // bottom in the order they're listed: Channapatna, Ramanagara, Bangalore.
    expect(new Set(tiles.map((t) => t.top)).size === 3 && tiles.every((t, i) => i === 0 || t.top > tiles[i - 1].top),
      `area tiles are not three separate rows, top to bottom: ${JSON.stringify(tiles)}`);
    const checked = await page.eval(`document.querySelectorAll('[role="radio"][aria-checked="true"]').length`);
    expect(checked === 0, `${checked} choices were preselected`);
    expect((await page.text()).includes('Delivery fee\n₹0'), 'the fee does not read ₹0 before an area is picked');
    await page.shot('09b-checkout');
    return `${tiles.map((t) => t.text).join(', ')}: each ${tiles[0].w}×${tiles[0].h}px; ` + spin('Checkout: delivery areas', w);
  });

  await step('Place order needs an area and a "When"', async () => {
    await page.type('House no., street, landmark', '12 Test Street (automated test)');
    await page.click({ text: 'Place order' });
    await page.waitText('Please choose your delivery area.');
    await page.click({ text: 'Bangalore' });
    await page.waitFor(async () => (await page.text()).includes('Delivery fee\n₹200'), 5000, 'the fee to show ₹200');
    await page.click({ text: 'Place order' });
    await page.waitText('Please choose when you’d like it');
    await page.shot('09c-needs-when');
    await page.click({ text: 'Usual delivery' });
    // The pin code from sign-up is filled in, and an order can't go without one (owner's rule, 2026-12-06).
    const pin = await page.eval(`document.querySelector('input[placeholder="6 digits, e.g. 562160"]')?.value`);
    expect(pin === '560060', `the pin code from sign-up isn't filled in at checkout: "${pin}"`);
    await page.type('6 digits, e.g. 562160', ' ');
    await page.click({ text: 'Place order' });
    await page.waitText('Please enter the 6-digit pin code for delivery.');
    await page.type('6 digits, e.g. 562160', '560060');
  });

  await step('Place order: "Placing order…", then My orders', async () => {
    const w = await page.clickAndWatch({ text: 'Place order' }, 'Placing order…', '10-placing');
    // No "Order #… sent to Bharath" banner any more (owner's report, 2026-12-08: it never updated,
    // so it kept saying "awaiting confirmation" after Bharath had already accepted the order).
    await page.waitText('My orders', 20000);
    await page.waitText('Awaiting confirmation', 20000);
    await page.waitText('Bangalore · Usual delivery', 20000);
    await sleep(300);
    await page.shot('11-orders');
    return spin('Place order', w);
  });

  // A second order brings My orders back on screen: this caught a crash (blank page) once.
  await step('Second order with a chosen day and time: ₹300 in Bangalore, ₹25 in Channapatna', async () => {
    await page.click({ text: 'Shop' });
    await page.click({ label: 'All,', prefix: true });
    // Wait for the All produce page to settle: the shop home has Add buttons too, and a click during
    // the page change can be lost.
    await page.waitText('All produce');
    await sleep(400);
    await page.click({ label: 'Add to cart' });
    await page.waitText('1 item in your cart');
    await page.click({ text: 'View cart' });
    await page.click({ text: 'Checkout' });
    await page.waitText('Channapatna');
    await page.click({ text: 'Bangalore' });
    await page.click({ text: 'Choose a date & time' });
    await page.waitFor(async () => (await page.text()).includes('Delivery fee\n₹300'), 5000, 'Bangalore + date & time to show ₹300');
    // With a date & time picked, the area tiles show each area's date-and-time fee.
    const tiles = (await areaTiles()).map((t) => t.text).join(', ');
    expect(tiles === 'Channapatna · ₹25, Ramanagara · ₹25, Bangalore · ₹300', `area tiles with a chosen date & time: ${tiles}`);
    await page.click({ text: 'Channapatna' });
    await page.click({ text: 'Tomorrow' });
    await page.click({ text: '9 – 11 am' });
    await page.waitFor(async () => (await page.text()).includes('Delivery fee\n₹25'), 5000, 'Channapatna + date & time to show ₹25');
    await page.shot('12-scheduled');
    await page.click({ text: 'Place order' });
    await page.waitText(', 9 – 11 am', 20000);
    await sleep(300);
    await page.shot('13-two-orders');
  });

  await step('Account: the number is shown as the ID (not above the title); Save details shows "Saving…"', async () => {
    await page.click({ text: 'Account' });
    await page.waitText('Delivery details');
    const lines = (await page.text()).split('\n').map((s) => s.trim()).filter(Boolean);
    const title = lines.indexOf('Account');
    expect(title >= 0 && !/\d{5} \d{5}/.test(lines[title - 1] ?? ''), `a number sits above the title: "${lines[title - 1]}"`);
    expect(lines[lines.indexOf('Your ID') + 1] === `+91 ${PHONE.slice(0, 5)} ${PHONE.slice(5)}`, 'the ID does not show the mobile number');
    await page.shot('13b-account');
    await page.type('House no., street, landmark', 'Kengeri');
    const w = await page.clickAndWatch({ text: 'Save details' }, 'Saving…', '14-saving');
    await page.waitText('Saved.');
    return spin('Account: save', w);
  });

  // Owner's requests (2026-12-06): a pin code box, and the customer's own Google Maps link.
  await step('Account: the pin code from sign-up; a Google Maps link saves, anything else is refused', async () => {
    const MAP = 'Paste the link, e.g. https://maps.app.goo.gl/…';
    const value = (placeholder) => page.eval(`document.querySelector('input[placeholder="${placeholder}"]')?.value`);
    expect((await value('6 digits, e.g. 562160')) === '560060', `the pin code reads "${await value('6 digits, e.g. 562160')}"`);
    await page.type(MAP, 'https://example.com/my-house');
    await page.click({ text: 'Save details' });
    await page.waitText('That isn’t a Google Maps link');
    // As copied from Google Maps' Share, with the place's name in front.
    await page.type(MAP, 'E2E home https://maps.app.goo.gl/e2eTestLink123');
    await page.click({ text: 'Save details' });
    await page.waitText('Saved.');
    await page.waitText('Check it in Google Maps');
    const saved = await value(MAP);
    expect(saved === 'https://maps.app.goo.gl/e2eTestLink123', `the map link was saved as "${saved}"`);
    await page.shot('14b-location');
    return saved;
  });

  // The owner's request (2026-12-06): a light / dark switch at the top right of the Account tab.
  await step('Account: the Dark mode switch turns the app dark and back', async () => {
    const look = () =>
      page.eval(`({ bg: getComputedStyle(document.body).backgroundColor,
                    scheme: document.querySelector('meta[name="color-scheme"]')?.content,
                    on: document.querySelector('[aria-label="Dark mode"]')?.getAttribute('aria-checked') })`);
    const before = await look();
    expect(before.on === 'false' && before.bg === 'rgb(246, 238, 221)', `not light to begin with: ${JSON.stringify(before)}`);
    await page.click({ label: 'Dark mode' });
    await page.waitFor(async () => (await look()).bg === 'rgb(14, 27, 19)', 5000, 'the dark background');
    await page.waitText('Your ID');
    const dark = await look();
    expect(dark.on === 'true' && dark.scheme === 'dark', `dark mode half-on: ${JSON.stringify(dark)}`);
    await page.shot('14a-dark');
    await page.click({ label: 'Dark mode' });
    await page.waitFor(async () => (await look()).bg === 'rgb(246, 238, 221)', 5000, 'the light background again');
    const after = await look();
    expect(after.on === 'false' && after.scheme === 'only light', `light mode half-on: ${JSON.stringify(after)}`);
    return `dark ${dark.bg}, then light again`;
  });

  await step('Sign out', async () => {
    const w = await page.clickAndWatch({ text: 'Sign out' }, 'Signing out…', '15-signing-out');
    await page.waitText('Mobile number');
    return spin('Sign out', w);
  });

  await step('The same number signs straight back in (no name step)', async () => {
    await page.type('10-digit number', PHONE);
    const w = await page.clickAndWatch({ text: 'Continue' }, 'Checking your number…', '16-checking-again');
    await page.waitFor(() => allTile(page), 20000, 'the All tile');
    expect(!(await page.has('Create your account')), 'it asked for a name again');
    return spin('Sign-in: returning customer', w);
  });

  await step('Website: a reload signs you out', async () => {
    await page.goto(APP);
    await page.waitText('Mobile number', 20000);
  });

  await step('Privacy page: contact details load', async () => {
    await page.goto(`${APP}/privacy`);
    const t0 = Date.now();
    let seen = false;
    while (Date.now() - t0 < 3000 && !seen) {
      if (await page.has('Loading contact details…')) {
        seen = true;
        await page.shot('17-privacy-loading');
      } else await sleep(25);
    }
    await page.waitFor(async () => (await page.text()).includes('@'), 15000, 'the contact email');
    await page.shot('18-privacy');
    return seen ? 'loading label shown' : 'loading label not seen';
  });

  await step('Delete the account from the Account tab', async () => {
    await page.goto(APP);
    await page.waitText('Mobile number', 20000);
    await page.type('10-digit number', PHONE);
    await page.click({ text: 'Continue' });
    await page.waitFor(() => allTile(page), 20000, 'the All tile');
    await page.click({ text: 'Account' });
    await page.click({ text: 'Delete my account' });
    await page.click({ text: 'Yes, delete my account' });
    await page.waitText('Mobile number', 20000);
    expect((await apiToken(PHONE)) === null, 'the deleted account can still sign in');
  });

  // Owner's rule (2026-12-07): a deleted account keeps only its number, and signing up again with it
  // brings the same account back, emptied. The pin code box starts with 56.
  await step('Coming back: the same number signs up again and gets its account back, emptied', async () => {
    await page.type('10-digit number', PHONE);
    await page.click({ text: 'Continue' });
    await page.waitText('Create your account');
    await page.type('Full name', 'E2E Back');
    const box = `document.querySelector('input[placeholder="6 digits, e.g. 562160"]')`;
    const start = await page.eval(`${box}.value`);
    expect(start === '56', `the pin code box starts with "${start}", not 56`);
    // Just the last four digits, after the 56 already there.
    await page.eval(`(() => { const el = ${box}; el.focus(); el.setSelectionRange(el.value.length, el.value.length); })()`);
    await page.send('Input.insertText', { text: '2160' });
    const w = await page.clickAndWatch({ text: 'Create account' }, 'Creating your account…', '19-back');
    await page.waitFor(() => allTile(page), 20000, 'the All tile');
    const token = await apiToken(PHONE);
    expect(token, 'the account that came back cannot sign in with the number');
    const get = async (path) => (await fetch(`${SB}/rest/v1/${path}`, { headers: { apikey: KEY, authorization: `Bearer ${token}` } })).json();
    const [prof] = await get('profiles?select=full_name,pincode,address,deleted');
    expect(prof?.full_name === 'E2E Back' && prof.pincode === '562160' && prof.address === null && prof.deleted === 0, `the account that came back: ${JSON.stringify(prof)}`);
    const orders = await get('orders?select=id');
    expect(Array.isArray(orders) && orders.length === 0, `its old orders are still there: ${JSON.stringify(orders)}`);
    return spin('Coming back → shop', w);
  });
} catch {
  failed = true;
  await page.shot('zz-failure').catch(() => {});
} finally {
  console.log('After:', await apiDelete(PHONE));
  console.log('Errors in the page:', page.errors.length ? page.errors.slice(0, 10) : 'none');
  if (page.errors.length) failed = true;
  console.log('Timings:', JSON.stringify(timings));
  await page.close();
  server?.close();
  process.exitCode = failed ? 1 : 0;
}
