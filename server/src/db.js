// Opens the SQLite database and applies the schema migrations in order.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export const MIGRATIONS = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
      CREATE TABLE users (
        id            INTEGER PRIMARY KEY,
        name          TEXT    NOT NULL,
        email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT    NOT NULL,
        role          TEXT    NOT NULL CHECK (role IN ('admin', 'customer')),
        created_at    TEXT    NOT NULL
      );

      CREATE TABLE sessions (
        id         INTEGER PRIMARY KEY,
        token_hash TEXT    NOT NULL UNIQUE,  -- SHA-256 of the cookie value; the raw token is never stored
        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT    NOT NULL,
        expires_at TEXT    NOT NULL
      );
      CREATE INDEX sessions_user ON sessions (user_id);

      CREATE TABLE orders (
        id                INTEGER PRIMARY KEY,
        number            TEXT    NOT NULL UNIQUE,
        user_id           INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        model_id          TEXT    NOT NULL,
        config            TEXT    NOT NULL,          -- JSON: colour, wheels, interior, extras
        price             TEXT    NOT NULL,          -- JSON: itemised lines computed by the server
        total             INTEGER NOT NULL CHECK (total > 0),
        dealership_id     TEXT    NOT NULL,
        speed             TEXT    NOT NULL CHECK (speed IN ('fast', 'slow')),
        created_at        TEXT    NOT NULL,
        cancelled_at      TEXT,
        anchor_at         TEXT    NOT NULL,          -- tracking clock (see shared/tracking.js)
        anchor_elapsed_ms INTEGER NOT NULL DEFAULT 0,
        held              INTEGER NOT NULL DEFAULT 0 CHECK (held IN (0, 1)),
        phase_times       TEXT    NOT NULL DEFAULT '{}'
      );
      CREATE INDEX orders_user ON orders (user_id, created_at);

      CREATE TABLE order_events (
        id         INTEGER PRIMARY KEY,
        order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        at         TEXT    NOT NULL,
        type       TEXT    NOT NULL,
        actor_role TEXT    NOT NULL,
        details    TEXT    NOT NULL DEFAULT '{}'
      );
      CREATE INDEX order_events_order ON order_events (order_id, at);
    `,
  },
];

export function openDatabase(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

/** Applies pending migrations. Returns the list of versions applied now. */
export function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS migrations (
    version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL
  )`);
  const done = new Set(db.prepare('SELECT version FROM migrations').all().map((r) => r.version));
  const record = db.prepare('INSERT INTO migrations (version, name, applied_at) VALUES (?, ?, ?)');
  const applied = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      record.run(m.version, m.name, new Date().toISOString());
    })();
    applied.push(m.version);
  }
  return applied;
}
