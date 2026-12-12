// Fills an empty database with the demo accounts and a few sample orders.
import { SEED_USERS, buildSeedOrders } from '../../shared/seed.js';
import { createSqliteRepo } from './repo.js';
import { hashPasswordSync, verifyPassword } from './security.js';

/** Emails of seed accounts that still use their public demo password (checked before running in production). */
export async function accountsWithDemoPasswords(db) {
  const find = db.prepare('SELECT password_hash FROM users WHERE email = ?');
  const found = [];
  for (const u of SEED_USERS) {
    const row = find.get(u.email);
    if (row && (await verifyPassword(u.password, row.password_hash))) found.push(u.email);
  }
  return found;
}

export const isEmpty = (db) => db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0;

export function seedDatabase(db, { now = new Date(), orders = true } = {}) {
  const repo = createSqliteRepo(db);
  // Hash before the transaction (scrypt is deliberately slow). Every user gets a random salt.
  const hashes = SEED_USERS.map((u) => hashPasswordSync(u.password));
  const sample = orders ? buildSeedOrders(now) : [];
  repo.transaction(() => {
    const users = SEED_USERS.map((u, i) => repo.insertUser({ name: u.name, email: u.email, passwordHash: hashes[i], role: u.role, createdAt: now.toISOString() }));
    for (const { userIndex, events, ...o } of sample) {
      const order = repo.insertOrder({ ...o, userId: users[userIndex].id });
      for (const e of events) repo.insertEvent({ ...e, orderId: order.id });
    }
  });
  return { users: SEED_USERS.length, orders: sample.length };
}
