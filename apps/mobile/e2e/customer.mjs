// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// End-to-end test of the customer side, in a real (headless) browser against the LIVE database:
// sign up with a throwaway number, browse, ⓘ info, cart, two orders (area fee and chosen-time fee),
// account details, sign out and back in, the privacy page, and deleting the account.
// It also checks that each wait shows its loading label, and reports how long each took.
//
//   npm run app:e2e        (from the repo root: builds the web app into dist/, then runs this)
//
// Needs Edge (or Chrome: set E2E_BROWSER to its path). The throwaway account (E2E_PHONE, default
// 9000000301) is deleted at the end, which deletes its orders too. Test orders still use up order
// numbers: see "Testing the app" in CLAUDE.md for resetting the counter.

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { launch, sleep } from './cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// The same project the app uses (packages/brand/src/backend.ts), read as text.
const backendTs = readFileSync(join(here, '..', '..', '..', 'packages', 'brand', 'src', 'backend.ts'), 'utf8');
const SB = backendTs.match(/supabaseUrl:\s*"([^"]+)"/)[1];
const KEY = backendTs.match(/supabaseKey:\s*"([^"]+)"/)[1];
const PHONE = process.env.E2E_PHONE ?? '9000000301';
const PORT = 4799;
// E2E_URL tests a deployed copy instead, e.g. E2E_URL=https://ahalyaorganics-app.vercel.app node e2e/customer.mjs
const APP = process.env.E2E_URL?.replace(/\/$/, '') ?? `http://localhost:${PORT}`;
const run = join(tmpdir(), 'ahalya-e2e', new Date().toISOString().replace(/[:.]/g, '-'));
const SHOTS = join(run, 'shots');

/* ── Serve dist/ (a single-page app: unknown paths get index.html) ── */
const dist = join(here, '..', 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.json': 'application/json' };
const server = process.env.E2E_URL ? null : createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  let file = join(dist, path);
  let body;
  try {
    body = await readFile(file);
  } catch {
    file = join(dist, 'index.html');
    body = await readFile(file);
  }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(body);
}).listen(PORT);

/* ── The account, through the API (for cleaning up) ── */
async function apiToken(phone) {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email: `${phone}@phone.ahalyaorganics.app`, password: `ahalya-phone-${phone}` }),
  });
  return r.ok ? (await r.json()).access_token : null;
}
async function apiDelete(phone) {
  const token = await apiToken(phone);
  if (!token) return 'no account';
  const r = await fetch(`${SB}/rest/v1/rpc/delete_my_account`, {
    method: 'POST',
    headers: { apikey: KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  });
  return `deleted (HTTP ${r.status})`;
}

/* ── Steps ── */
const timings = [];
async function step(name, fn) {
  try {
    const note = await fn();
    console.log(`PASS  ${name}${note ? `  (${note})` : ''}`);
  } catch (e) {
    console.log(`FAIL  ${name}: ${e.message}`);
    throw e;
  }
}
const spin = (label, w) => {
  timings.push({ label, ...w });
  return w.seenMs === null ? 'loading label not seen: the reply came first' : `loading label shown, done after ${w.goneMs} ms`;
};
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const allTile = (page) => page.locate({ label: 'All,', prefix: true });

console.log(`Screenshots: ${SHOTS}`);
console.log('Before:', await apiDelete(PHONE));
const page = await launch({ profile: join(run, 'profile'), shots: SHOTS });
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

  await step('Create account: "Creating your account…", then the shop', async () => {
    await page.type('Full name', 'E2E Test');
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

  await step('Laptop width: all tiles in one row, products two to a row', async () => {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    await page.shot('04b-laptop');
    const layout = await page.eval(`(() => {
      const tiles = [...document.querySelectorAll('[aria-label$=" items"], [aria-label$=" item"]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      const adds = [...document.querySelectorAll('[aria-label="Add to cart"]')].map((e) => Math.round(e.getBoundingClientRect().left)).filter((x) => x > 0);
      return { tiles: tiles.length, rows: new Set(tiles.map((r) => Math.round(r.top))).size, span: tiles.length ? Math.round(tiles.at(-1).right - tiles[0].left) : 0, columns: new Set(adds).size };
    })()`);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(400);
    expect(layout.rows === 1, `tiles are on ${layout.rows} rows`);
    expect(layout.columns === 2, `products are in ${layout.columns} column(s)`);
    return `${layout.tiles} tiles in one row, ${layout.span}px wide; products in 2 columns`;
  });

  await step('All produce: prices, and ⓘ shows the harvest place', async () => {
    await page.click({ label: 'All,', prefix: true });
    await page.waitText('All produce');
    await page.waitText('₹');
    await page.shot('05-all');
    await page.click({ label: 'About', prefix: true });
    await page.waitText('Grown and harvested at');
    await sleep(300);
    await page.shot('06-info');
    await page.click({ label: 'Close' });
    await page.waitFor(async () => !(await page.has('Grown and harvested at')), 5000, 'the ⓘ sheet to close');
  });

  await step('Add two products: the cart bar counts them', async () => {
    await page.click({ label: 'Add to cart' });
    await page.click({ label: 'More' });
    await page.click({ label: 'Add to cart' });
    await page.waitText('2 items in your cart');
    await page.shot('07-cartbar');
  });

  await step('Cart → Checkout: "Loading delivery areas…", then pick Bangalore (₹200)', async () => {
    await page.click({ text: 'View cart' });
    await page.waitText('Bharath weighs your order');
    await sleep(300);
    await page.shot('08-cart');
    const w = await page.clickAndWatch({ text: 'Checkout' }, 'Loading delivery areas…', '09-areas-loading');
    await page.waitText('Bangalore · ₹200');
    await page.click({ text: 'Bangalore · ₹200' });
    await page.waitFor(async () => (await page.text()).includes('Delivery fee\n₹200'), 5000, 'the fee to show ₹200');
    return spin('Checkout: delivery areas', w);
  });

  await step('Place order: "Placing order…", then My orders', async () => {
    await page.type('House no., street, landmark', '12 Test Street (automated test)');
    const w = await page.clickAndWatch({ text: 'Place order' }, 'Placing order…', '10-placing');
    await page.waitText('sent to Bharath!', 20000);
    await page.waitText('Bangalore · Usual delivery', 20000);
    await sleep(300);
    await page.shot('11-orders');
    return spin('Place order', w);
  });

  // A second order brings My orders back on screen: this caught a crash (blank page) once.
  await step('Second order with a chosen day and time: ₹300 even in a free area', async () => {
    await page.click({ text: 'Shop' });
    await page.click({ label: 'All,', prefix: true });
    await page.click({ label: 'Add to cart' });
    await page.click({ text: 'View cart' });
    await page.click({ text: 'Checkout' });
    await page.waitText('Channapatna · Free');
    await page.click({ text: 'Channapatna · Free' });
    await page.click({ text: 'Choose a date & time' });
    await page.click({ text: 'Tomorrow' });
    await page.click({ text: '9 – 11 am' });
    await page.waitFor(async () => (await page.text()).includes('Delivery fee\n₹300'), 5000, 'the fee to show ₹300');
    await page.shot('12-scheduled');
    await page.click({ text: 'Place order' });
    await page.waitText(', 9 – 11 am', 20000);
    await sleep(300);
    await page.shot('13-two-orders');
  });

  await step('Account: Save details shows "Saving…"', async () => {
    await page.click({ text: 'Account' });
    await page.waitText('Delivery details');
    await page.type('e.g. Jayanagar', 'Kengeri');
    const w = await page.clickAndWatch({ text: 'Save details' }, 'Saving…', '14-saving');
    await page.waitText('Saved.');
    return spin('Account: save', w);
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
