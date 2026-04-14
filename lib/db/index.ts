import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import path from 'path'
import * as schema from './schema'

const DB_PATH = path.join(process.cwd(), 'data', 'finance.db')

// Singleton pattern pour le hot-reload Next.js
declare global {
  // eslint-disable-next-line no-var
  var __db: ReturnType<typeof drizzle> | undefined
}

function createDb() {
  const sqlite = new Database(DB_PATH)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  initSchema(sqlite)
  return drizzle(sqlite, { schema })
}

function initSchema(sqlite: Database.Database) {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS config (
      id TEXT PRIMARY KEY DEFAULT 'default',
      income REAL NOT NULL DEFAULT 0,
      timezone TEXT NOT NULL DEFAULT 'Africa/Douala',
      currency TEXT NOT NULL DEFAULT 'XAF',
      setup_done INTEGER DEFAULT 0,
      savings_goal_monthly REAL DEFAULT 0,
      savings_goal_total REAL DEFAULT 0,
      savings_goal_label TEXT,
      updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      icon TEXT,
      color TEXT,
      is_system INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES categories(id),
      month INTEGER NOT NULL,
      year INTEGER NOT NULL,
      allocated REAL NOT NULL,
      rollover_enabled INTEGER DEFAULT 0,
      rollover_amount REAL DEFAULT 0,
      UNIQUE(category_id, month, year)
    );

    CREATE INDEX IF NOT EXISTS budgets_month_idx ON budgets(year, month);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES categories(id),
      amount REAL NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('EXPENSE', 'INCOME')),
      label TEXT NOT NULL,
      note TEXT,
      date TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      is_void INTEGER DEFAULT 0,
      voided_at TEXT,
      void_reason TEXT,
      linked_transaction_id TEXT,
      created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE INDEX IF NOT EXISTS tx_date_idx ON transactions(date);
    CREATE INDEX IF NOT EXISTS tx_category_idx ON transactions(category_id, date);
    CREATE INDEX IF NOT EXISTS tx_void_idx ON transactions(is_void, date);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      user_agent TEXT
    );

    CREATE INDEX IF NOT EXISTS sessions_token_idx ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS income_sources (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      amount REAL NOT NULL,
      frequency TEXT NOT NULL DEFAULT 'monthly',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS incomes (
      id TEXT PRIMARY KEY,
      source_id TEXT REFERENCES income_sources(id),
      amount REAL NOT NULL,
      label TEXT NOT NULL,
      month INTEGER NOT NULL,
      year INTEGER NOT NULL,
      date TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE INDEX IF NOT EXISTS incomes_month_idx ON incomes(year, month);
  `)

  // Migrations additive — colonnes ajoutées après la création initiale
  const runSafe = (sql: string) => {
    try { sqlite.exec(sql) } catch { /* colonne existe déjà */ }
  }
  runSafe(`ALTER TABLE config ADD COLUMN savings_goal_monthly REAL DEFAULT 0`)
  runSafe(`ALTER TABLE config ADD COLUMN savings_goal_total REAL DEFAULT 0`)
  runSafe(`ALTER TABLE config ADD COLUMN savings_goal_label TEXT`)
  runSafe(`ALTER TABLE config ADD COLUMN email TEXT`)
  runSafe(`ALTER TABLE config ADD COLUMN password_hash TEXT`)
  runSafe(`ALTER TABLE config ADD COLUMN totp_secret TEXT`)
  runSafe(`ALTER TABLE config ADD COLUMN totp_enabled INTEGER DEFAULT 0`)
  runSafe(`ALTER TABLE incomes ADD COLUMN source_id TEXT`)

  // Config initiale
  sqlite.exec(`
    INSERT OR IGNORE INTO config (id, income, timezone, currency, setup_done, savings_goal_monthly, savings_goal_total)
    VALUES ('default', 0, 'Africa/Douala', 'XAF', 0, 0, 0)
  `)
}

function getDb() {
  // En dev, vérifier que le singleton est valide avant de le réutiliser
  if (globalThis.__db) {
    try {
      // Probe rapide — si les colonnes auth n'existent pas, on recrée
      ;(globalThis.__db as ReturnType<typeof drizzle>)
        .$client
        .prepare('SELECT savings_goal_monthly, email, password_hash FROM config LIMIT 1')
        .get()
      return globalThis.__db
    } catch {
      // Schéma obsolète → recréer
      try { (globalThis.__db as ReturnType<typeof drizzle>).$client.close() } catch {}
      globalThis.__db = undefined
    }
  }
  const newDb = createDb()
  if (process.env.NODE_ENV !== 'production') {
    globalThis.__db = newDb
  }
  return newDb
}

export const db = getDb()
