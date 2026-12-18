import Database from "better-sqlite3";

export type DB = Database.Database;

export interface Shop {
  id: number;
  code: string;
  title: string;
  owner_tg_id: number;
  status: "active" | "blocked";
  created_at: number;
  terms_accepted_at: number | null;
  sub_until: number;
  last_sub_warn_at: number | null;
  auto_confirm: number; // 0 | 1
  notify_chat_id: number | null;
  custom_regex: string | null;
  link_secret: string;
  bot_token_enc: string | null;
  bot_username: string | null;
  session_enc: string | null;
  tg_account_id: number | null;
  /** Ulangan akkaunt: "Ali (@ali) · +998 ** *** 45 67" */
  account_label: string | null;
  userbot_ok: number;
}

export interface Card {
  id: number;
  shop_id: number;
  number: string;
  last4: string;
  holder: string;
}

export interface Invoice {
  id: number;
  shop_id: number;
  kind: "order" | "sub";
  ref: string;
  base_amount: number;
  unique_amount: number;
  customer_tg_id: number | null;
  customer_name: string;
  status: "unpaid" | "paid" | "expired";
  created_at: number;
  expires_at: number;
  paid_at: number | null;
  paid_amount: number | null;
  confirmed_by: string | null;
  notice_id: number | null;
  payer_shop_id: number | null;
  sub_months: number | null;
}

export interface Notice {
  id: number;
  shop_id: number;
  source_key: string;
  source: "userbot" | "forward";
  text: string;
  amount: string | null;
  card_last4: string | null;
  result: string;
  invoice_id: number | null;
  created_at: number;
}

/** Vaqtlar - millisekund (Date.now()). */
const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS shops (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  owner_tg_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  terms_accepted_at INTEGER,
  sub_until INTEGER NOT NULL,
  last_sub_warn_at INTEGER,
  auto_confirm INTEGER NOT NULL DEFAULT 1,
  notify_chat_id INTEGER,
  custom_regex TEXT,
  link_secret TEXT NOT NULL,
  bot_token_enc TEXT,
  bot_username TEXT,
  session_enc TEXT,
  tg_account_id INTEGER UNIQUE,
  userbot_ok INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_shops_owner ON shops(owner_tg_id);

CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  number TEXT NOT NULL UNIQUE,
  last4 TEXT NOT NULL,
  holder TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS shop_admins (
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  tg_id INTEGER NOT NULL,
  PRIMARY KEY (shop_id, tg_id)
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'order',
  ref TEXT NOT NULL,
  base_amount INTEGER NOT NULL,
  unique_amount INTEGER NOT NULL,
  customer_tg_id INTEGER,
  customer_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unpaid',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  paid_at INTEGER,
  paid_amount INTEGER,
  confirmed_by TEXT,
  notice_id INTEGER,
  payer_shop_id INTEGER,
  sub_months INTEGER
);
-- Bir do'konda ochiq ikki hisob hech qachon bir xil summaga ega bo'lmaydi.
CREATE UNIQUE INDEX IF NOT EXISTS uq_open_amount ON invoices(shop_id, unique_amount) WHERE status = 'unpaid';
CREATE INDEX IF NOT EXISTS ix_inv_ref ON invoices(shop_id, ref);

CREATE TABLE IF NOT EXISTS payment_notices (
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL,
  source_key TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  text TEXT NOT NULL,
  amount TEXT,
  card_last4 TEXT,
  result TEXT NOT NULL DEFAULT 'processing',
  invoice_id INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_notice_shop ON payment_notices(shop_id, id);
`;

/** Eski bazalarni yangilash: yangi ustunlar va indekslar */
function migrate(db: DB) {
  const cols = new Set((db.prepare("PRAGMA table_info(shops)").all() as { name: string }[]).map((c) => c.name));
  if (!cols.has("account_label")) db.exec("ALTER TABLE shops ADD COLUMN account_label TEXT");
  // Bitta Telegram foydalanuvchiga bitta do'kon (ikki marta bosilganda ikkita do'kon ochilmasin)
  const dup = db.prepare("SELECT owner_tg_id FROM shops GROUP BY owner_tg_id HAVING COUNT(*) > 1 LIMIT 1").get();
  if (dup) console.warn("ogohlantirish: bir egada bir nechta do'kon bor — uq_shop_owner indeksi qo'yilmadi");
  else db.exec("CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_owner ON shops(owner_tg_id)");
}

export function openDb(path: string): DB {
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.exec(SCHEMA);
  migrate(db);
  return db;
}
