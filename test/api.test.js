// API tests over real HTTP against a temporary database.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, ADMIN, LUCIA, MARCO, ORDER } from './helpers.js';
import { priceConfiguration } from '../shared/pricing.js';
import { SPEEDS, phasePlan } from '../shared/tracking.js';
import { DEALERSHIPS } from '../shared/catalog.js';

const hours = (h) => h * SPEEDS.fast;

describe('accounts', () => {
  let t;
  before(async () => { t = await startTestServer(); });
  after(() => t.close());

  test('health check answers', async () => {
    const res = await t.client().get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.service, 'auto-showroom');
  });

  test('register creates a customer even if the body asks for admin', async () => {
    const c = t.client();
    const res = await c.post('/api/auth/register', { name: 'Ana Test', email: 'Ana@Example.com', password: 'Secret123', role: 'admin', id: 1 });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'customer');
    assert.equal(res.body.user.email, 'ana@example.com');
    assert.equal(res.body.user.passwordHash, undefined);
    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'ana@example.com');
  });

  test('register validates input and rejects a taken email', async () => {
    const bad = await t.client().post('/api/auth/register', { name: 'A', email: 'nope', password: 'short' });
    assert.equal(bad.status, 400);
    assert.deepEqual(Object.keys(bad.body.error.details.fields).sort(), ['email', 'name', 'password']);
    const weak = await t.client().post('/api/auth/register', { name: 'Ana', email: 'x@example.com', password: 'onlyletters' });
    assert.equal(weak.body.error.details.fields.password, 'PASSWORD_TOO_WEAK');
    const taken = await t.client().post('/api/auth/register', { name: 'Lucía', email: LUCIA.email, password: 'Secret123' });
    assert.equal(taken.status, 400);
    assert.equal(taken.body.error.details.fields.email, 'EMAIL_TAKEN');
  });

  test('login: wrong password and unknown email give the same answer', async () => {
    const a = await t.client().post('/api/auth/login', { email: LUCIA.email, password: 'Wrong1234' });
    const b = await t.client().post('/api/auth/login', { email: 'ghost@altamar.example', password: 'Wrong1234' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.deepEqual(a.body, b.body);
  });

  test('me without a session is 401 and logout clears the cookie', async () => {
    assert.equal((await t.client().get('/api/auth/me')).status, 401);
    const anon = await t.client().get('/api/auth/session');
    assert.equal(anon.status, 200);
    assert.equal(anon.body.user, null);
    const c = await t.login(MARCO);
    const out = await c.post('/api/auth/logout', {});
    assert.equal(out.status, 200);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });
});

describe('catalogue and quotes', () => {
  let t;
  before(async () => { t = await startTestServer(); });
  after(() => t.close());

  test('catalogue lists the hero plus 50+ classics and 6 dealerships, without internal route data', async () => {
    const res = await t.client().get('/api/catalog');
    assert.equal(res.status, 200);
    assert.ok(res.body.models.length >= 51, String(res.body.models.length));
    assert.equal(res.body.models.filter((m) => m.hero).length, 1);
    assert.equal(res.body.models.find((m) => m.hero).id, 'vw-xl-sport');
    assert.equal(res.body.dealerships.length, 6);
    assert.equal(res.body.dealerships[0].route, undefined);
  });

  test('quote returns the itemised price', async () => {
    const res = await t.client().post('/api/quote', { modelId: 'porsche-911-turbo-930', colorId: 'silver', extras: ['transport'] });
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 189000 + 1900 + 1200);
  });

  test('quote rejects unknown options and paints the car is not offered in', async () => {
    const a = await t.client().post('/api/quote', { modelId: 'porsche-911-turbo-930', colorId: 'gold' });
    assert.equal(a.status, 400);
    assert.equal(a.body.error.details.fields.colorId, 'INVALID_OPTION');
    const b = await t.client().post('/api/quote', { modelId: 'bmw-m3-e30', extras: ['towbar'] });
    assert.equal(b.body.error.details.fields.extras, 'INVALID_OPTION');
    const c = await t.client().post('/api/quote', []);
    assert.equal(c.status, 400);
  });
});

describe('orders', () => {
  let t;
  let lucia;
  let marco;
  let admin;
  before(async () => {
    t = await startTestServer();
    [lucia, marco, admin] = await Promise.all([t.login(LUCIA), t.login(MARCO), t.login(ADMIN)]);
  });
  after(() => t.close());

  test('creating an order needs a session', async () => {
    const res = await t.client().post('/api/orders', ORDER);
    assert.equal(res.status, 401);
  });

  test('the price is recomputed on the server and client-sent fields are ignored', async () => {
    const res = await lucia.post('/api/orders', { ...ORDER, total: 1, price: [], status: 'delivered', userId: 999, number: 'ALT-HACKED', held: true });
    assert.equal(res.status, 201);
    const o = res.body.order;
    const expected = priceConfiguration(ORDER).total;
    assert.equal(o.total, expected);
    assert.equal(o.status, 'confirmed');
    assert.match(o.number, /^ALT-[A-Z2-9]{6}$/);
    assert.notEqual(o.number, 'ALT-HACKED');
    assert.equal(o.tracking.held, false);
    assert.equal(o.events[0].type, 'created');
    const row = t.db.prepare('SELECT user_id, total FROM orders WHERE id = ?').get(o.id);
    assert.equal(row.total, expected);
    assert.notEqual(row.user_id, 999);
  });

  test('order validation: dealership, speed and the simulation checkbox are required', async () => {
    const res = await lucia.post('/api/orders', { modelId: 'bmw-m3-e30', dealershipId: 'xyz', speed: 'warp' });
    assert.equal(res.status, 400);
    const f = res.body.error.details.fields;
    assert.equal(f.dealershipId, 'INVALID_OPTION');
    assert.equal(f.speed, 'INVALID_OPTION');
    assert.equal(f.acceptSimulation, 'REQUIRED');
  });

  test('IDOR: another customer gets 404 on my order, its tracking and its cancel', async () => {
    const { body } = await lucia.post('/api/orders', { ...ORDER, dealershipId: 'bcn' });
    const id = body.order.id;
    assert.equal((await marco.get(`/api/orders/${id}`)).status, 404);
    assert.equal((await marco.get(`/api/orders/${id}/tracking`)).status, 404);
    assert.equal((await marco.post(`/api/orders/${id}/cancel`, {})).status, 404);
    const mine = await marco.get('/api/orders');
    assert.ok(mine.body.items.every((o) => o.id !== id));
    // A missing order looks exactly the same.
    const missing = await marco.get('/api/orders/999999');
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.body, (await marco.get(`/api/orders/${id}`)).body);
    // The owner and the admin can see it.
    assert.equal((await lucia.get(`/api/orders/${id}`)).status, 200);
    const asAdmin = await admin.get(`/api/orders/${id}`);
    assert.equal(asAdmin.status, 200);
    assert.equal(asAdmin.body.order.owner.email, LUCIA.email);
  });

  test('malformed ids are 404 and unknown sorts are 400', async () => {
    assert.equal((await lucia.get('/api/orders/abc')).status, 404);
    assert.equal((await lucia.get('/api/orders/1.5')).status, 404);
    assert.equal((await lucia.get('/api/orders?sort=total;DROP TABLE orders')).status, 400);
    const sorted = await lucia.get('/api/orders?sort=price_asc');
    assert.equal(sorted.status, 200);
    const totals = sorted.body.items.map((o) => o.total);
    assert.deepEqual(totals, [...totals].sort((a, b) => a - b));
  });

  test('admin routes are only for admins', async () => {
    assert.equal((await lucia.get('/api/admin/orders')).status, 403);
    assert.equal((await t.client().get('/api/admin/orders')).status, 401);
    const all = await admin.get('/api/admin/orders');
    assert.equal(all.status, 200);
    assert.ok(all.body.items.length >= 2);
    assert.ok(all.body.items.every((o) => o.owner));
    const id = all.body.items[0].id;
    assert.equal((await lucia.post(`/api/admin/orders/${id}/advance`, {})).status, 403);
    assert.equal((await admin.post(`/api/admin/orders/${id}/explode`, {})).status, 404);
    assert.equal((await admin.get('/api/admin/orders?status=bogus')).status, 400);
  });
});

describe('order lifecycle (simulated clock)', () => {
  let t;
  let lucia;
  let admin;
  before(async () => {
    t = await startTestServer();
    [lucia, admin] = await Promise.all([t.login(LUCIA), t.login(ADMIN)]);
  });
  after(() => t.close());

  test('status follows the clock and the car ends at the dealership', async () => {
    const { body } = await lucia.post('/api/orders', { ...ORDER, dealershipId: 'svq' });
    const id = body.order.id;
    const { phases } = phasePlan('svq');
    const seen = [];
    let lastProgress = -1;
    for (const p of phases) {
      t.clock.set(new Date(new Date(body.order.createdAt).getTime() + hours(p.start) + 10));
      const res = await lucia.get(`/api/orders/${id}/tracking`);
      assert.equal(res.status, 200);
      seen.push(res.body.status);
      assert.ok(res.body.tracking.progress >= lastProgress);
      lastProgress = res.body.tracking.progress;
    }
    assert.deepEqual(seen, phases.map((p) => p.status));
    const final = await lucia.get(`/api/orders/${id}`);
    const dest = DEALERSHIPS.find((d) => d.id === 'svq');
    assert.deepEqual(final.body.order.tracking.position, [dest.lat, dest.lng]);
    assert.equal(final.body.order.tracking.distanceLeftKm, 0);
    assert.equal(final.body.order.tracking.etaAt, null);
    assert.ok(final.body.order.tracking.timeline.every((s) => s.reached && s.at));
  });

  test('cancel works before transit and is refused once the car has left', async () => {
    t.clock.set(new Date('2030-01-08T09:00:00Z'));
    const a = (await lucia.post('/api/orders', ORDER)).body.order;
    t.clock.advance(hours(10)); // in production
    const ok = await lucia.post(`/api/orders/${a.id}/cancel`, {});
    assert.equal(ok.status, 200);
    assert.equal(ok.body.order.status, 'cancelled');
    assert.equal((await lucia.post(`/api/orders/${a.id}/cancel`, {})).body.error.code, 'ALREADY_CANCELLED');
    // Time keeps passing, the cancelled order stays cancelled.
    t.clock.advance(hours(500));
    assert.equal((await lucia.get(`/api/orders/${a.id}`)).body.order.status, 'cancelled');

    const b = (await lucia.post('/api/orders', ORDER)).body.order;
    const transitStart = phasePlan('mad').phases.find((p) => p.status === 'in_transit').start;
    t.clock.advance(hours(transitStart + 1));
    const late = await lucia.post(`/api/orders/${b.id}/cancel`, {});
    assert.equal(late.status, 409);
    assert.equal(late.body.error.code, 'TOO_LATE_TO_CANCEL');
  });

  test('admin hold stops the clock, resume restarts it, advance jumps one status', async () => {
    t.clock.set(new Date('2030-02-01T09:00:00Z'));
    const o = (await lucia.post('/api/orders', ORDER)).body.order;
    const held = await admin.post(`/api/admin/orders/${o.id}/hold`, {});
    assert.equal(held.status, 200);
    assert.equal(held.body.order.tracking.held, true);
    assert.equal(held.body.order.tracking.etaAt, null);
    t.clock.advance(hours(200));
    assert.equal((await lucia.get(`/api/orders/${o.id}`)).body.order.status, 'confirmed');
    assert.equal((await admin.post(`/api/admin/orders/${o.id}/advance`, {})).body.error.code, 'ORDER_HELD');
    assert.equal((await admin.post(`/api/admin/orders/${o.id}/hold`, {})).status, 409);
    const resumed = await admin.post(`/api/admin/orders/${o.id}/resume`, {});
    assert.equal(resumed.body.order.tracking.held, false);
    const adv = await admin.post(`/api/admin/orders/${o.id}/advance`, {});
    assert.equal(adv.body.order.status, 'in_production');
    const adv2 = await admin.post(`/api/admin/orders/${o.id}/advance`, {});
    assert.equal(adv2.body.order.status, 'quality_check');
    const types = adv2.body.order.events.map((e) => e.type);
    assert.deepEqual(types, ['created', 'hold', 'resume', 'advance', 'advance']);
    assert.ok(adv2.body.order.events.slice(1).every((e) => e.actorRole === 'admin'));
    // Customers cannot see who the admin is, only the role.
    assert.equal(adv2.body.order.events[1].actorId, undefined);
  });

  test('a customer can have at most 3 open orders', async () => {
    t.clock.set(new Date('2030-03-01T09:00:00Z'));
    const c = t.client();
    await c.post('/api/auth/register', { name: 'Cap Test', email: 'cap@example.com', password: 'Secret123' });
    for (let i = 0; i < 3; i += 1) assert.equal((await c.post('/api/orders', ORDER)).status, 201);
    const fourth = await c.post('/api/orders', ORDER);
    assert.equal(fourth.status, 409);
    assert.equal(fourth.body.error.code, 'ORDER_LIMIT');
    // Once one is delivered, a new one is allowed again.
    t.clock.advance(hours(1000));
    assert.equal((await c.post('/api/orders', ORDER)).status, 201);
  });

  test('admin filters by status', async () => {
    const res = await admin.get('/api/admin/orders?status=cancelled');
    assert.equal(res.status, 200);
    assert.ok(res.body.items.length >= 1);
    assert.ok(res.body.items.every((o) => o.status === 'cancelled'));
  });
});
