// Test helpers: a fresh app on a temporary SQLite file, a clock the tests can move forward,
// and a tiny HTTP client with a cookie jar.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, migrate } from '../server/src/db.js';
import { seedDatabase } from '../server/src/seed.js';
import { createApp } from '../server/src/app.js';
import { createLoginLimiter, createRateLimiter } from '../server/src/security.js';

export const NOW = new Date('2030-01-07T09:00:00.000Z');

export const ADMIN = { email: 'admin@altamar.example', password: 'Admin1234' };
export const LUCIA = { email: 'lucia@altamar.example', password: 'Demo1234' };
export const MARCO = { email: 'marco@altamar.example', password: 'Demo1234' };

export const ORDER = {
  modelId: 'bmw-m3-e30', colorId: 'red', wheelsId: 'original', interiorId: 'original', extras: ['dossier', 'transport'],
  dealershipId: 'mad', speed: 'fast', acceptSimulation: true,
};

export async function startTestServer({ config = {}, seedOrders = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-showroom-test-'));
  const db = openDatabase(path.join(dir, 'test.db'));
  migrate(db);
  seedDatabase(db, { now: NOW, orders: seedOrders });
  let current = NOW.getTime();
  const clock = {
    now: () => new Date(current),
    advance(ms) { current += ms; },
    set(date) { current = date.getTime(); },
  };
  const limiter = createLoginLimiter();
  const registerLimiter = createRateLimiter({ max: 10, windowMs: 60 * 60 * 1000 });
  const { app } = createApp({ db, now: clock.now, limiter, registerLimiter, config: { serveClient: false, ...config }, log: { error() {} } });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    base,
    db,
    clock,
    limiter,
    registerLimiter,
    client: () => createClient(base),
    async login(account) {
      const c = createClient(base);
      const res = await c.post('/api/auth/login', account);
      if (res.status !== 200) throw new Error(`login failed for ${account.email}: ${res.status}`);
      return c;
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function createClient(base) {
  let cookie = '';
  async function request(method, url, body, { headers = {}, raw } = {}) {
    const init = { method, headers: { ...headers } };
    if (cookie) init.headers.cookie = cookie;
    if (raw !== undefined) init.body = raw;
    else if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(base + url, init);
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
    return { status: res.status, headers: res.headers, body: parsed, setCookie };
  }
  return {
    get: (url, opts) => request('GET', url, undefined, opts),
    post: (url, body, opts) => request('POST', url, body, opts),
    del: (url, opts) => request('DELETE', url, undefined, opts),
    get cookie() { return cookie; },
    set cookie(value) { cookie = value; },
  };
}
