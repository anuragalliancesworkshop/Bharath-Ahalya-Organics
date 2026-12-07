// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A tiny browser driver for the end-to-end test: starts headless Edge (or Chrome) and controls it
// through the DevTools protocol. No dependencies (Node 22+ has WebSocket built in).

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BROWSER = process.env.E2E_BROWSER ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Opens a phone-sized headless browser. Screenshots go to `shots`. */
export async function launch({ port = 9333, profile, width = 412, height = 900, shots }) {
  mkdirSync(shots, { recursive: true });
  const proc = spawn(
    BROWSER,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      `--window-size=${width},${height}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let wsUrl;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
    } catch {}
    if (!wsUrl) await sleep(150);
  }
  if (!wsUrl) throw new Error(`The browser did not start (${BROWSER}). Set E2E_BROWSER to Edge or Chrome.`);
  const page = new Page(wsUrl, shots);
  await page.open();
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  page.close = async () => {
    try {
      await page.send('Browser.close');
    } catch {}
    proc.kill();
  };
  return page;
}

class Page {
  constructor(url, shots) {
    this.shots = shots;
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    /** Uncaught exceptions and console.error calls in the page. */
    this.errors = [];
    this.ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.method && this.listeners.has(d.method)) for (const fn of this.listeners.get(d.method)) fn(d.params);
      if (d.id && this.pending.has(d.id)) {
        const { res, rej } = this.pending.get(d.id);
        this.pending.delete(d.id);
        d.error ? rej(new Error(d.error.message)) : res(d.result);
      } else if (d.method === 'Runtime.exceptionThrown') {
        this.errors.push(d.params.exceptionDetails?.exception?.description ?? d.params.exceptionDetails?.text);
      } else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
        this.errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
      }
    };
  }
  open() {
    return new Promise((r) => (this.ws.onopen = r));
  }
  /** Listens for a DevTools event, e.g. on('Fetch.requestPaused', fn). */
  on(method, fn) {
    this.listeners.set(method, [...(this.listeners.get(method) ?? []), fn]);
  }
  /**
   * Rewrites JSON replies whose URL contains `urlPart`, in this browser only (the server is untouched):
   * `edit(json, request)` returns the reply to use. Can be called for several URLs.
   * Used to show admin-only screens for layout checks without real admin rights.
   */
  async rewriteJson(urlPart, edit) {
    this.rewrites ??= [];
    this.rewrites.push({ urlPart, edit });
    if (this.rewrites.length === 1) {
      this.on('Fetch.requestPaused', async (p) => {
        const rule = this.rewrites.find((r) => p.request.url.includes(r.urlPart));
        try {
          if (!rule) return await this.send('Fetch.continueRequest', { requestId: p.requestId });
          const { body, base64Encoded } = await this.send('Fetch.getResponseBody', { requestId: p.requestId });
          const text = base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body;
          let json;
          try {
            json = JSON.parse(text);
          } catch {
            return await this.send('Fetch.continueRequest', { requestId: p.requestId });
          }
          const out = Buffer.from(JSON.stringify(rule.edit(json, p.request)), 'utf8').toString('base64');
          const headers = (p.responseHeaders ?? []).filter((h) => !/^content-(length|encoding)$/i.test(h.name));
          await this.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: p.responseStatusCode ?? 200, responseHeaders: headers, body: out });
        } catch {
          await this.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
        }
      });
    }
    // One list of patterns: enabling again replaces the earlier list.
    await this.send('Fetch.enable', { patterns: this.rewrites.map((r) => ({ urlPattern: `*${r.urlPart}*`, requestStage: 'Response' })) });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  async goto(url) {
    await this.send('Page.navigate', { url });
    await this.waitFor(() => this.eval('document.readyState === "complete"'), 20000, 'page load');
  }
  /** The page's visible text. Note: CSS uppercase applies (an eyebrow "Your basket" reads "YOUR BASKET"). */
  text() {
    return this.eval('document.body.innerText');
  }
  async has(t) {
    return (await this.text()).includes(t);
  }
  /** Polls fn() until it's truthy. Returns the ms waited. */
  async waitFor(fn, timeout = 15000, what = 'condition') {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await fn()) return Date.now() - t0;
      await sleep(40);
    }
    throw new Error(`Timed out after ${timeout} ms waiting for ${what}`);
  }
  waitText(t, timeout = 15000) {
    return this.waitFor(() => this.has(t), timeout, `"${t}"`);
  }
  async shot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(this.shots, `${name}.png`), Buffer.from(data, 'base64'));
  }
  /**
   * Finds a visible, uncovered element, scrolls it into view and returns its centre. q is one of
   * { text } (exact text), { text, contains: true }, { label } (aria-label; prefix: true to match the
   * start) or { placeholder }; role limits it to that ARIA role (e.g. 'button'); nth picks a later match.
   */
  async locate(q) {
    return this.eval(`(() => {
      const q = ${JSON.stringify(q)};
      const ok = (el) => {
        if (q.role && el.getAttribute('role') !== q.role) return false;
        const label = el.getAttribute('aria-label') || '';
        if (q.label !== undefined) return q.prefix ? label.startsWith(q.label) : label === q.label;
        if (q.placeholder !== undefined) return el.getAttribute('placeholder') === q.placeholder;
        const t = (el.innerText || '').trim();
        return q.contains ? t.includes(q.text) : t === q.text;
      };
      const cands = [...document.querySelectorAll('body *')].filter(ok)
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0)
        .sort((a, b) => a.r.width * a.r.height - b.r.width * b.r.height);
      let n = 0;
      for (const { el } of cands) {
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        if (hit && (hit === el || el.contains(hit) || hit.contains(el))) {
          if (n++ < (q.nth || 0)) continue;
          return { x, y };
        }
      }
      return null;
    })()`);
  }
  async click(q, timeout = 15000) {
    let p = null;
    await this.waitFor(async () => (p = await this.locate(q)), timeout, `something to click: ${JSON.stringify(q)}`);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
    }
  }
  /** Replaces the text in the visible input that has this placeholder. */
  async type(placeholder, value) {
    await this.click({ placeholder });
    await this.eval('(() => { const el = document.activeElement; el.select && el.select(); })()');
    await this.send('Input.insertText', { text: value });
  }
  /**
   * Clicks, then watches for a loading label: takes a screenshot while it shows and times it.
   * Returns { seenMs, goneMs }, both null if the label never showed (the reply came first).
   */
  async clickAndWatch(q, spinnerText, shotName, timeout = 20000) {
    await this.click(q);
    const t0 = Date.now();
    let seen = null;
    while (Date.now() - t0 < 1500) {
      if (await this.has(spinnerText)) {
        seen = Date.now() - t0;
        await this.shot(shotName);
        break;
      }
      await sleep(25);
    }
    if (seen === null) return { seenMs: null, goneMs: null };
    await this.waitFor(async () => !(await this.has(spinnerText)), timeout, `"${spinnerText}" to go`);
    return { seenMs: seen, goneMs: Date.now() - t0 };
  }
}
