// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Shared by the end-to-end tests: which app to open, a local server for dist/, the live project
// (for cleaning up throwaway accounts), and PASS / FAIL steps.

import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// The same project the app uses (packages/brand/src/backend.ts), read as text.
const backendTs = readFileSync(join(here, '..', '..', '..', 'packages', 'brand', 'src', 'backend.ts'), 'utf8');
export const SB = backendTs.match(/supabaseUrl:\s*"([^"]+)"/)[1];
export const KEY = backendTs.match(/supabaseKey:\s*"([^"]+)"/)[1];

const PORT = 4799;
// E2E_URL tests a deployed copy instead, e.g. E2E_URL=https://ahalyaorganics-app.vercel.app node e2e/customer.mjs
export const APP = process.env.E2E_URL?.replace(/\/$/, '') ?? `http://localhost:${PORT}`;

/** A fresh temp folder for this run's screenshots and browser profile. */
export function runDir(name) {
  return join(tmpdir(), 'ahalya-e2e', `${new Date().toISOString().replace(/[:.]/g, '-')}-${name}`);
}

/** Serves dist/ as a single-page app (unknown paths get index.html). Returns null when E2E_URL is set. */
export function serveDist() {
  if (process.env.E2E_URL) return null;
  const dist = join(here, '..', 'dist');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.json': 'application/json' };
  return createServer(async (req, res) => {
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
}

/* ── A throwaway account, through the API (for cleaning up) ── */
export async function apiToken(phone) {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email: `${phone}@phone.ahalyaorganics.app`, password: `ahalya-phone-${phone}` }),
  });
  return r.ok ? (await r.json()).access_token : null;
}
export async function apiDelete(phone) {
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
export async function step(name, fn) {
  try {
    const note = await fn();
    console.log(`PASS  ${name}${note ? `  (${note})` : ''}`);
  } catch (e) {
    console.log(`FAIL  ${name}: ${e.message}`);
    throw e;
  }
}
export const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
