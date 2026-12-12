// SQLite implementation of the repository used by the shared service.
// Prepared statements only: values are always bound as parameters, never concatenated into SQL.
// The ORDER BY clauses come from a fixed whitelist, one prepared statement per allowed sort.

const SORT_SQL = {
  newest: 'created_at DESC, id DESC',
  oldest: 'created_at ASC, id ASC',
  price_desc: 'total DESC, id DESC',
  price_asc: 'total ASC, id ASC',
};

const toUser = (r) => r && ({
  id: r.id, name: r.name, email: r.email, role: r.role, createdAt: r.created_at, passwordHash: r.password_hash,
});

const parse = (text, fallback) => {
  try { return JSON.parse(text); } catch { return fallback; }
};

const toOrder = (r) => r && ({
  id: r.id,
  number: r.number,
  userId: r.user_id,
  modelId: r.model_id,
  config: parse(r.config, {}),
  price: parse(r.price, []),
  total: r.total,
  dealershipId: r.dealership_id,
  speed: r.speed,
  createdAt: r.created_at,
  cancelledAt: r.cancelled_at,
  anchorAt: r.anchor_at,
  anchorElapsedMs: r.anchor_elapsed_ms,
  held: r.held === 1,
  phaseTimes: parse(r.phase_times, {}),
});

export function createSqliteRepo(db) {
  const s = {
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    listUsers: db.prepare('SELECT * FROM users ORDER BY id'),
    insertUser: db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'),
    setPassword: db.prepare('UPDATE users SET password_hash = ? WHERE id = ?'),
    orderById: db.prepare('SELECT * FROM orders WHERE id = ?'),
    orderByNumber: db.prepare('SELECT * FROM orders WHERE number = ?'),
    insertOrder: db.prepare(`INSERT INTO orders (number, user_id, model_id, config, price, total, dealership_id, speed, created_at,
      cancelled_at, anchor_at, anchor_elapsed_ms, held, phase_times) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateOrder: db.prepare(`UPDATE orders SET cancelled_at = ?, anchor_at = ?, anchor_elapsed_ms = ?, held = ?, phase_times = ? WHERE id = ?`),
    insertEvent: db.prepare('INSERT INTO order_events (order_id, at, type, actor_role, details) VALUES (?, ?, ?, ?, ?)'),
    eventsForOrder: db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY at, id'),
    list: Object.fromEntries(Object.entries(SORT_SQL).map(([k, sql]) => [k, db.prepare(`SELECT * FROM orders ORDER BY ${sql}`)])),
    listForUser: Object.fromEntries(Object.entries(SORT_SQL).map(([k, sql]) => [k, db.prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY ${sql}`)])),
  };

  return {
    transaction: (fn) => db.transaction(fn)(),
    userById: (id) => toUser(s.userById.get(id)),
    userByEmail: (email) => toUser(s.userByEmail.get(email)),
    listUsers: () => s.listUsers.all().map(toUser),
    insertUser(u) {
      const id = Number(s.insertUser.run(u.name, u.email, u.passwordHash, u.role, u.createdAt).lastInsertRowid);
      return toUser(s.userById.get(id));
    },
    updateUser(id, patch) {
      if (patch.passwordHash !== undefined) s.setPassword.run(patch.passwordHash, id);
      return toUser(s.userById.get(id));
    },
    orderById: (id) => toOrder(s.orderById.get(id)),
    orderByNumber: (number) => toOrder(s.orderByNumber.get(number)),
    insertOrder(o) {
      const id = Number(s.insertOrder.run(
        o.number, o.userId, o.modelId, JSON.stringify(o.config), JSON.stringify(o.price), o.total, o.dealershipId, o.speed,
        o.createdAt, o.cancelledAt ?? null, o.anchorAt, o.anchorElapsedMs, o.held ? 1 : 0, JSON.stringify(o.phaseTimes ?? {}),
      ).lastInsertRowid);
      return toOrder(s.orderById.get(id));
    },
    updateOrder(id, patch) {
      const cur = toOrder(s.orderById.get(id));
      const next = { ...cur, ...patch };
      s.updateOrder.run(next.cancelledAt ?? null, next.anchorAt, next.anchorElapsedMs, next.held ? 1 : 0, JSON.stringify(next.phaseTimes ?? {}), id);
      return toOrder(s.orderById.get(id));
    },
    listOrders({ userId, sort = 'newest' } = {}) {
      if (!Object.hasOwn(SORT_SQL, sort)) throw new Error('Unknown sort');
      const rows = userId === undefined ? s.list[sort].all() : s.listForUser[sort].all(userId);
      return rows.map(toOrder);
    },
    insertEvent(e) {
      s.insertEvent.run(e.orderId, e.at, e.type, e.actorRole, JSON.stringify(e.details ?? {}));
    },
    eventsForOrder: (orderId) => s.eventsForOrder.all(orderId).map((r) => ({
      id: r.id, orderId: r.order_id, at: r.at, type: r.type, actorRole: r.actor_role, details: parse(r.details, {}),
    })),
  };
}
