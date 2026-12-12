// Security tests: headers, CSRF and Host checks, sessions, rate limits, error handling, production guard.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startTestServer, createClient, LUCIA, MARCO, ORDER } from './helpers.js';
import { createLoginLimiter, createRateLimiter, hashToken, verifyPassword } from '../server/src/security.js';
import { openDatabase, migrate } from '../server/src/db.js';
import { seedDatabase } from '../server/src/seed.js';

const here = path.dirname(fileURLToPath(import.meta.url));

describe('headers and request filtering', () => {
  let t;
  before(async () => { t = await startTestServer({ config: { allowedHosts: ['127.0.0.1', 'localhost'] } }); });
  after(() => t.close());

  test('security headers are set and CORS stays closed', async () => {
    const res = await t.client().get('/api/health', { headers: { Origin: 'https://evil.example' } });
    const h = res.headers;
    assert.equal(h.get('x-content-type-options'), 'nosniff');
    assert.equal(h.get('x-frame-options'), 'DENY');
    assert.equal(h.get('referrer-policy'), 'same-origin');
    assert.equal(h.get('cache-control'), 'no-store');
    assert.equal(h.get('x-powered-by'), null);
    assert.equal(h.get('access-control-allow-origin'), null);
    const csp = h.get('content-security-policy');
    assert.match(csp, /default-src 'self'/);
    // no relaxations at all: no inline code, no eval, no WebAssembly, no blob: URLs
    assert.match(csp, /script-src 'self'(;|$)/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /img-src 'self' data: https:\/\/tile\.openstreetmap\.org(;|$)/);
    assert.match(csp, /connect-src 'self'(;|$)/);
    assert.match(csp, /worker-src 'none'/);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|blob:/);
  });

  test('unknown Host header is refused (DNS rebinding)', async () => {
    // fetch() does not let you override Host, so use a raw http request.
    const status = await new Promise((resolve, reject) => {
      const req = http.request(`${t.base}/api/health`, { headers: { Host: 'attacker.example' } }, (res) => { res.resume(); resolve(res.statusCode); });
      req.on('error', reject);
      req.end();
    });
    assert.equal(status, 421);
  });

  test('form posts and cross-site origins are rejected (CSRF)', async () => {
    const form = await t.client().post('/api/auth/login', undefined, { raw: 'email=a&password=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    assert.equal(form.status, 415);
    const text = await t.client().post('/api/auth/login', undefined, { raw: '{"email":"a"}', headers: { 'content-type': 'text/plain' } });
    assert.equal(text.status, 415);
    const cross = await t.client().post('/api/auth/login', LUCIA, { headers: { Origin: 'https://evil.example' } });
    assert.equal(cross.status, 403);
    const same = await t.client().post('/api/auth/login', LUCIA, { headers: { Origin: t.base } });
    assert.equal(same.status, 200);
  });

  test('malformed input gives 4xx without stack traces', async () => {
    const bad = await t.client().post('/api/auth/login', undefined, { raw: '{"email":', headers: { 'content-type': 'application/json' } });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'INVALID_JSON');
    assert.doesNotMatch(JSON.stringify(bad.body), /at |node_modules|SyntaxError/);
    const big = await t.client().post('/api/auth/login', { email: 'a@b.cc', password: 'x'.repeat(20000) });
    assert.equal(big.status, 413);
    const enc = await fetch(`${t.base}/api/orders/%E0%A4%A`);
    assert.ok(enc.status >= 400 && enc.status < 500);
    const types = await t.client().post('/api/auth/login', { email: ['a@b.cc'], password: { $ne: '' } });
    assert.equal(types.status, 400);
    const nested = await t.client().get('/api/admin/orders?status[$ne]=x');
    assert.equal(nested.status, 401);
  });
});

describe('sessions', () => {
  let t;
  before(async () => { t = await startTestServer(); });
  after(() => t.close());

  test('session cookie is httpOnly, SameSite=Strict, expires, and only its hash is stored', async () => {
    const c = t.client();
    const res = await c.post('/api/auth/login', LUCIA);
    assert.match(res.setCookie, /HttpOnly/i);
    assert.match(res.setCookie, /SameSite=Strict/i);
    assert.match(res.setCookie, /Expires=/i);
    const token = decodeURIComponent(c.cookie.split('=')[1]);
    const rows = t.db.prepare('SELECT token_hash FROM sessions').all().map((r) => r.token_hash);
    assert.ok(rows.includes(hashToken(token)));
    assert.ok(!rows.includes(token));
  });

  test('passwords are stored as salted scrypt hashes', async () => {
    const rows = t.db.prepare('SELECT password_hash FROM users WHERE email IN (?, ?)').all(LUCIA.email, MARCO.email);
    assert.ok(rows.every((r) => r.password_hash.startsWith('scrypt$')));
    assert.notEqual(rows[0].password_hash, rows[1].password_hash); // same password, different salt
    assert.ok(await verifyPassword(LUCIA.password, rows[0].password_hash));
  });

  test('login issues a new token and drops the old one (no fixation)', async () => {
    const c = await t.login(LUCIA);
    const old = c.cookie;
    await c.post('/api/auth/login', LUCIA);
    assert.notEqual(c.cookie, old);
    const stale = createClient(t.base);
    stale.cookie = old;
    assert.equal((await stale.get('/api/auth/me')).status, 401);
  });

  test('a made-up cookie is not a session', async () => {
    const c = createClient(t.base);
    c.cookie = 'as_session=not-a-real-token';
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('logout ends every session of the user', async () => {
    const a = await t.login(MARCO);
    const b = await t.login(MARCO);
    await a.post('/api/auth/logout', {});
    assert.equal((await b.get('/api/auth/me')).status, 401);
  });

  test('password change ends other sessions and keeps this one with a new token', async () => {
    const c = t.client();
    await c.post('/api/auth/register', { name: 'Pass Test', email: 'pass@example.com', password: 'Secret123' });
    const other = await t.login({ email: 'pass@example.com', password: 'Secret123' });
    const before = c.cookie;
    const wrong = await c.post('/api/auth/me/password', { currentPassword: 'Nope12345', newPassword: 'Another123' });
    assert.equal(wrong.status, 400);
    const ok = await c.post('/api/auth/me/password', { currentPassword: 'Secret123', newPassword: 'Another123' });
    assert.equal(ok.status, 200);
    assert.notEqual(c.cookie, before);
    assert.equal((await c.get('/api/auth/me')).status, 200);
    assert.equal((await other.get('/api/auth/me')).status, 401);
    assert.equal((await t.client().post('/api/auth/login', { email: 'pass@example.com', password: 'Another123' })).status, 200);
  });

  test('expired sessions are refused', async () => {
    const c = await t.login(LUCIA);
    t.db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run('2000-01-01T00:00:00.000Z', hashToken(decodeURIComponent(c.cookie.split('=')[1])));
    assert.equal((await c.get('/api/auth/me')).status, 401);
    assert.equal((await c.post('/api/orders', ORDER)).status, 401);
  });
});

describe('rate limits', () => {
  let t;
  before(async () => { t = await startTestServer(); });
  after(() => t.close());

  test('login is blocked after 5 failures for the same account', async () => {
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await t.client().post('/api/auth/login', { email: MARCO.email, password: 'Wrong1234' })).status, 401);
    }
    const blocked = await t.client().post('/api/auth/login', MARCO);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    t.limiter.clear();
  });

  test('a burst of parallel logins cannot get past the limit', async () => {
    t.limiter.clear();
    const burst = await Promise.all(Array.from({ length: 30 }, () => t.client().post('/api/auth/login', { email: MARCO.email, password: 'Wrong1234' })));
    const checked = burst.filter((r) => r.status === 401).length;
    assert.equal(checked, 5);
    assert.equal(burst.filter((r) => r.status === 429).length, 25);
    t.limiter.clear();
  });

  test('a successful login gives its attempt back', async () => {
    t.limiter.clear();
    const limiter = createLoginLimiter({ maxPerAccount: 5, maxPerIp: 2 });
    for (let i = 0; i < 5; i += 1) {
      assert.equal(limiter.check('9.9.9.9', 'a@x.com'), 0);
      limiter.success('9.9.9.9', 'a@x.com');
    }
  });

  test('guessing the current password on the change route is limited', async () => {
    t.limiter.clear();
    const c = t.client();
    await c.post('/api/auth/register', { name: 'Guess Test', email: 'guess@example.com', password: 'Secret123' });
    const burst = await Promise.all(Array.from({ length: 12 }, (_, i) => c.post('/api/auth/me/password', { currentPassword: `Guess${i}xx1`, newPassword: 'Another123' })));
    assert.equal(burst.filter((r) => r.status === 400).length, 5);
    assert.equal(burst.filter((r) => r.status === 429).length, 7);
    const blocked = await c.post('/api/auth/me/password', { currentPassword: 'Secret123', newPassword: 'Another123' });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    t.limiter.clear();
    assert.equal((await c.post('/api/auth/me/password', { currentPassword: 'Secret123', newPassword: 'Another123' })).status, 200);
  });

  test('registration is limited per address', async () => {
    t.registerLimiter.clear();
    let last;
    for (let i = 0; i < 11; i += 1) {
      last = await t.client().post('/api/auth/register', { name: 'Spam', email: `spam${i}@example.com`, password: 'Secret123' });
    }
    assert.equal(last.status, 429);
  });

  test('limiters keep bounded memory', () => {
    let now = 0;
    const limiter = createLoginLimiter({ windowMs: 1000, now: () => now, maxKeys: 100 });
    for (let i = 0; i < 1000; i += 1) {
      limiter.check('1.1.1.1', `user${i}@x.com`);
      now += 10;
    }
    assert.ok(limiter.size < 300);
    let t2 = 0;
    const r = createRateLimiter({ max: 1, windowMs: 1000, now: () => t2, maxKeys: 50 });
    for (let i = 0; i < 500; i += 1) {
      r.hit(`ip${i}`);
      t2 += 50;
    }
    assert.ok(r.size <= 100);
  });
});

describe('production guard', () => {
  test('the server refuses to start in production with demo passwords', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-showroom-prod-'));
    const file = path.join(dir, 'prod.db');
    const db = openDatabase(file);
    migrate(db);
    seedDatabase(db, { orders: false });
    db.close();
    const r = spawnSync(process.execPath, [path.join(here, '../server/src/index.js')], {
      env: { ...process.env, NODE_ENV: 'production', DB_PATH: file, PORT: '0', ALLOW_DEMO_ACCOUNTS: '' },
      encoding: 'utf8',
      timeout: 20000,
    });
    fs.rmSync(dir, { recursive: true, force: true });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Refusing to start in production/);
  });
});
