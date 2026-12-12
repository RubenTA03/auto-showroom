// Store that keeps everything in the browser (localStorage). Used by the static demo, where there is no server.
// It runs the SAME shared service as the server (validation, permissions, prices, tracking, state machine),
// with an in-memory repository that is saved to localStorage after every successful transaction.
import { createService, publicUser, ServiceError } from '../../../shared/service.js';
import { SEED_USERS, buildSeedOrders } from '../../../shared/seed.js';
import { ApiError } from './errors.js';

// v4: the catalogue changed again (one hero car + a catalogue of classics); older saved data refers to
// model ids that no longer exist
const DATA_KEY = 'autoshowroom.demo.v4';
const OLD_KEYS = ['autoshowroom.demo.v1', 'autoshowroom.demo.v2', 'autoshowroom.demo.v3'];
const SESSION_KEY = 'autoshowroom.demo.session';
const PBKDF2_ITERATIONS = 100000;

// ---------- password hashing with the Web Crypto API (PBKDF2-SHA-256 + random salt) ----------
const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

export async function hashPassword(password, iterations = PBKDF2_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${iterations}$${toB64(salt)}$${toB64(await pbkdf2(password, salt, iterations))}`;
}

export async function verifyPassword(password, stored) {
  const [kind, iterations, salt, hash] = String(stored).split('$');
  if (kind !== 'pbkdf2' || !salt || !hash) return false;
  const actual = new Uint8Array(await pbkdf2(password, fromB64(salt), Number(iterations)));
  const expected = fromB64(hash);
  let diff = actual.length ^ expected.length; // constant-time comparison
  for (let i = 0; i < Math.min(actual.length, expected.length); i += 1) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

// Order numbers like the server's: "ALT-" + 6 characters without look-alikes, from the crypto random generator.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newOrderNumber() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `ALT-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

// ---------- in-memory repository with atomic transactions ----------
const SORTS = {
  newest: (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id - a.id),
  oldest: (a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id - b.id),
  price_desc: (a, b) => b.total - a.total || b.id - a.id,
  price_asc: (a, b) => a.total - b.total || a.id - b.id,
};

function createMemoryRepo(initial, persist) {
  let state = initial;
  let depth = 0;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const byId = (list, id) => list.find((x) => x.id === id);
  const nextId = (kind) => {
    state.seq[kind] += 1;
    return state.seq[kind];
  };
  const out = (x) => (x ? clone(x) : undefined); // callers never get references into the state

  return {
    transaction(fn) {
      if (depth > 0) return fn();
      const snapshot = clone(state);
      depth += 1;
      try {
        const result = fn();
        persist(state);
        return result;
      } catch (err) {
        state = snapshot; // roll back every change made inside fn
        throw err;
      } finally {
        depth -= 1;
      }
    },
    userById: (id) => out(byId(state.users, id)),
    userByEmail: (email) => out(state.users.find((u) => u.email.toLowerCase() === String(email).toLowerCase())),
    listUsers: () => clone(state.users),
    insertUser(u) {
      const user = { ...u, id: nextId('users') };
      state.users.push(user);
      return out(user);
    },
    updateUser(id, patch) {
      Object.assign(byId(state.users, id), patch);
      return out(byId(state.users, id));
    },
    orderById: (id) => out(byId(state.orders, id)),
    orderByNumber: (number) => out(state.orders.find((o) => o.number === number)),
    insertOrder(o) {
      const order = { ...o, id: nextId('orders') };
      state.orders.push(order);
      return out(order);
    },
    updateOrder(id, patch) {
      Object.assign(byId(state.orders, id), patch);
      return out(byId(state.orders, id));
    },
    listOrders({ userId, sort = 'newest' } = {}) {
      if (!Object.hasOwn(SORTS, sort)) throw new Error('Unknown sort');
      return clone(state.orders.filter((o) => userId === undefined || o.userId === userId).sort(SORTS[sort]));
    },
    insertEvent(e) {
      state.events.push({ ...e, id: nextId('events') });
    },
    eventsForOrder: (orderId) => clone(state.events.filter((e) => e.orderId === orderId)
      .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id - b.id))),
  };
}

async function buildDemoState(now) {
  const stamp = now.toISOString();
  const users = await Promise.all(SEED_USERS.map(async (u, i) => ({
    id: i + 1, name: u.name, email: u.email, role: u.role, createdAt: stamp,
    passwordHash: await hashPassword(u.password),
  })));
  const orders = [];
  const events = [];
  buildSeedOrders(now).forEach(({ userIndex, events: evs, ...o }, i) => {
    orders.push({ ...o, id: i + 1, userId: userIndex + 1 });
    for (const e of evs) events.push({ ...e, id: events.length + 1, orderId: i + 1 });
  });
  return { version: 1, users, orders, events, seq: { users: users.length, orders: orders.length, events: events.length } };
}

function looksValid(data) {
  return data && data.version === 1 && Array.isArray(data.users) && Array.isArray(data.orders) && Array.isArray(data.events)
    && data.seq && ['users', 'orders', 'events'].every((k) => Number.isInteger(data.seq[k]));
}

/**
 * Creates the local store. `storage` is window.localStorage in the browser (any object with
 * getItem/setItem/removeItem works).
 */
export async function createLocalStore({ storage, now = () => new Date() }) {
  let initial = null;
  for (const k of OLD_KEYS) storage.removeItem(k);
  try {
    initial = JSON.parse(storage.getItem(DATA_KEY) ?? 'null');
  } catch {
    initial = null; // damaged or hand-edited data: start again from the sample data instead of crashing
  }
  if (!looksValid(initial)) {
    initial = await buildDemoState(now());
    storage.setItem(DATA_KEY, JSON.stringify(initial));
  }
  const repo = createMemoryRepo(initial, (state) => {
    try { storage.setItem(DATA_KEY, JSON.stringify(state)); } catch { /* storage full or blocked: keep working in memory */ }
  });
  const service = createService({ repo, now, newOrderNumber });
  const failures = new Map(); // simple login rate limit, like the server: 5 failures -> wait 15 minutes

  const currentUser = () => {
    const id = Number(storage.getItem(SESSION_KEY));
    return id ? repo.userById(id) ?? null : null;
  };
  // Runs a service call and converts its errors into the same ApiError the remote store throws.
  const call = async (fn) => {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ServiceError) throw new ApiError(err.status, err.code, err.message, err.details);
      throw err;
    }
  };
  const me = () => currentUser();

  return {
    mode: 'local',
    me: async () => publicUser(currentUser()),
    login: (input) => call(async () => {
      const { email, password } = service.validateLogin(input);
      const key = email.toLowerCase();
      const f = failures.get(key);
      if (f && f.count >= 5 && f.until > Date.now()) {
        throw new ServiceError(429, 'RATE_LIMITED', 'Too many failed attempts.', { retryAfterSeconds: Math.ceil((f.until - Date.now()) / 1000) });
      }
      const user = service.findUserByEmail(email);
      // unknown email: do the same hashing work, so the answer takes as long as a wrong password
      const ok = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
      if (!ok) {
        failures.set(key, { count: (f && f.until > Date.now() ? f.count : 0) + 1, until: Date.now() + 15 * 60 * 1000 });
        throw new ServiceError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }
      failures.delete(key);
      storage.setItem(SESSION_KEY, String(user.id));
      return publicUser(user);
    }),
    register: (input) => call(async () => {
      const values = service.validateRegistration(input);
      const user = service.registerUser({ name: values.name, email: values.email, passwordHash: await hashPassword(values.password) });
      storage.setItem(SESSION_KEY, String(user.id));
      return user;
    }),
    logout: async () => storage.removeItem(SESSION_KEY),
    changePassword: (input) => call(async () => {
      const actor = me();
      const values = service.validatePasswordChange(actor, input);
      if (!(await verifyPassword(values.currentPassword, actor.passwordHash))) {
        throw new ServiceError(400, 'VALIDATION_ERROR', 'The current password is incorrect.', { fields: { currentPassword: 'WRONG_PASSWORD' } });
      }
      service.setPasswordHash(actor, await hashPassword(values.newPassword));
      return { ok: true };
    }),

    quote: (config) => call(() => service.quote(config)),
    myOrders: (params) => call(() => service.listMyOrders(me(), params)),
    getOrder: (id) => call(() => service.getOrder(me(), id)),
    tracking: (id) => call(() => service.getTracking(me(), id)),
    createOrder: (input) => call(() => service.createOrder(me(), input)),
    cancelOrder: (id) => call(() => service.cancelOrder(me(), id)),

    adminOrders: (params) => call(() => service.adminListOrders(me(), params)),
    adminAction: (id, action) => call(() => service.adminAction(me(), id, action)),

    /** Demo only: forget every change and load the sample data again. */
    async resetDemo() {
      storage.removeItem(DATA_KEY);
      storage.removeItem(SESSION_KEY);
    },
  };
}
