import "dotenv/config";

export interface Settings {
  botToken: string;
  botUsername: string;
  apiId: number;
  apiHash: string;
  encryptionKey: string;
  databasePath: string;
  webappUrl: string;
  port: number;
  superAdminIds: Set<number>;
  platformShopCode: string;
  subPriceUzs: number;
  trialDays: number;
  bankBots: string[];
  invoiceTtlMinutes: number;
  lateMinutes: number;
  uniqueAmountMax: number;
  /** Kunlik statistika uchun vaqt mintaqasi (Toshkent = +300) */
  tzOffsetMinutes: number;
  minAmount: number;
  maxAmount: number;
}

const env = (k: string, d = "") => process.env[k] ?? d;
const ids = (raw: string) =>
  new Set(raw.split(",").map((s) => s.trim()).filter(Boolean).map(Number));

export function loadSettings(): Settings {
  return {
    botToken: env("BOT_TOKEN"),
    botUsername: env("BOT_USERNAME").replace(/^@/, ""),
    apiId: Number(env("API_ID", "0")),
    apiHash: env("API_HASH"),
    encryptionKey: env("ENCRYPTION_KEY"),
    databasePath: env("DATABASE_PATH", "avto.db"),
    webappUrl: env("WEBAPP_URL"),
    port: Number(env("PORT", "8080")),
    superAdminIds: ids(env("SUPER_ADMIN_IDS")),
    platformShopCode: env("PLATFORM_SHOP_CODE"),
    subPriceUzs: Number(env("SUB_PRICE_UZS", "50000")),
    trialDays: Number(env("TRIAL_DAYS", "7")),
    bankBots: env("BANK_BOTS", "CardXabarBot,HUMOcardbot")
      .split(",").map((s) => s.trim().replace(/^@/, "")).filter(Boolean),
    invoiceTtlMinutes: Number(env("INVOICE_TTL_MINUTES", "30")),
    lateMinutes: Number(env("LATE_MINUTES", "120")),
    uniqueAmountMax: Number(env("UNIQUE_AMOUNT_MAX", "99")),
    tzOffsetMinutes: Number(env("TZ_OFFSET_MINUTES", "300")),
    minAmount: 1_000,
    maxAmount: 50_000_000,
  };
}

let current: Settings | null = null;
export function settings(): Settings {
  if (!current) current = loadSettings();
  return current;
}
/** Testlar uchun */
export function setSettings(patch: Partial<Settings>): void {
  current = { ...settings(), ...patch };
}
