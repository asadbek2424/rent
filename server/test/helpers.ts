import { setSettings } from "../src/config.js";
import { Core } from "../src/core.js";
import { openDb } from "../src/db.js";
import { newKey } from "../src/crypto.js";

export const T0 = Date.UTC(2026, 11, 18, 9, 0, 0);

export function setup(opts: { auto?: boolean } = {}) {
  setSettings({
    encryptionKey: newKey(), platformShopCode: "plat1", trialDays: 7,
    invoiceTtlMinutes: 30, lateMinutes: 120, uniqueAmountMax: 99, subPriceUzs: 50_000,
  });
  const clock = { t: T0 };
  const core = new Core(openDb(":memory:"), () => clock.t);
  const shop = core.createShop(111, "Test do'kon");
  core.db.prepare("INSERT INTO cards (shop_id, number, last4, holder) VALUES (?, ?, ?, ?)")
    .run(shop.id, "8600123412344625", "4625", "ALI VALIYEV");
  if (opts.auto === false) core.db.prepare("UPDATE shops SET auto_confirm = 0 WHERE id = ?").run(shop.id);
  return { core, shop: core.getShop(shop.id)!, clock };
}

/** Qo'shimchani aniq tanlash uchun: rand -> free ro'yxatdagi indeks */
export const pick = (extra: number) => (_n: number) => extra - 1;

export const notice = (amount: string, card = "4625") =>
  `🟢 Popolnenie scheta\n➕ ${amount} UZS\n💳 ***${card}\n📍 TOSHKENT SH., ORIENT FINANS KHAT BANKI, UZ\n🕓 18.12.26 14:34\n💵 381 810.84 UZS`;
