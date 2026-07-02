const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'community-store.sqlite');
const db = new sqlite3.Database(dbPath);

// Valid blocks and rooms — used both here (for the CHECK constraints)
// and in routes/auth.js (for validating incoming form data).
const VALID_BLOCKS = ['A', 'B', 'C', 'D'];
const VALID_ROOMS = Array.from({ length: 11 }, (_, i) => String(100 + i)); // 100..110



db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON');

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name     TEXT NOT NULL,
      block         TEXT NOT NULL CHECK(block IN ('A','B','C','D')),
      room          TEXT NOT NULL,
      email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone         TEXT,
      password_hash TEXT NOT NULL,
      is_admin      INTEGER NOT NULL DEFAULT 0,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(block, room)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL,
      price      REAL NOT NULL CHECK(price >= 0),
      unit       TEXT NOT NULL,
      image_url  TEXT,
      active     INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Migration for databases created before image_url existed. SQLite has no
  // "ADD COLUMN IF NOT EXISTS", so we just try it and swallow the harmless
  // "duplicate column" error if it's already there.
  db.run('ALTER TABLE products ADD COLUMN image_url TEXT', (err) => {
    if (err && !/duplicate column/i.test(err.message)) {
      console.error('image_url migration failed:', err.message);
    }
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id),
      status     TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','fulfilled','cancelled')),
      total      REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS order_items (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id   INTEGER NOT NULL REFERENCES orders(id),
      product_id INTEGER REFERENCES products(id),
      name       TEXT NOT NULL,
      price      REAL NOT NULL,
      quantity   INTEGER NOT NULL CHECK(quantity > 0)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS notices (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      title      TEXT NOT NULL,
      body       TEXT NOT NULL,
      block      TEXT CHECK(block IN ('A','B','C','D') OR block IS NULL),
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed a starter catalog only if the products table is empty, so this
  // never overwrites products an admin has already edited.
  db.get('SELECT COUNT(*) AS count FROM products', (err, row) => {
    if (err) return console.error('Seed check failed:', err);
    if (row.count === 0) {
      const stmt = db.prepare('INSERT INTO products (name, price, unit) VALUES (?, ?, ?)');
      SEED_PRODUCTS.forEach((p) => stmt.run(p.name, p.price, p.unit));
      stmt.finalize();
    }
  });
});

module.exports = { db, VALID_BLOCKS, VALID_ROOMS };
