/**
 * Asosiy mantiq: hisob yaratish, bank xabarini moslashtirish, tasdiqlash, obuna.
 * Telegram'ni bilmaydi - faqat baza bilan ishlaydi, shuning uchun to'liq testlanadi.
 * better-sqlite3 sinxron: har bir db.transaction() atomar.
 */
import { randomInt } from "node:crypto";
import { settings } from "./config.js";
import type { Card, DB, Invoice, Notice, Shop } from "./db.js";
import { newSecret, newShopCode } from "./links.js";
import { parseNotice } from "./parser.js";

const DAY = 86_400_000;
const MIN = 60_000;
/** Bank va server soatlari orasidagi farq uchun zaxira */
const MSG_SKEW = 2 * MIN;

export class TooManyInvoices extends Error {
  constructor() { super("too_many_invoices"); }
}

export type NoticeResultCode =
  | "duplicate" | "sub_expired" | "ignored" | "no_card" | "unmatched"
  | "ambiguous" | "pending_admin" | "matched" | "already_paid" | "late";

export interface NoticeResult {
  result: NoticeResultCode;
  noticeId: number | null;
  shopId: number;
  amount: string | null;
  invoiceIds: number[];
  hadOpenInvoices: boolean;
}

/** Natijalar: qaysilari adminga "tekshiring" xabari bilan boradi */
export const NEEDS_ADMIN: NoticeResultCode[] = ["ambiguous", "pending_admin", "late", "already_paid"];

export class Core {
  constructor(public db: DB, public now: () => number = Date.now) {}

  // ------------------------------------------------------------ do'konlar

  getShop(id: number): Shop | undefined {
    return this.db.prepare("SELECT * FROM shops WHERE id = ?").get(id) as Shop | undefined;
  }
  getShopByCode(code: string): Shop | undefined {
    return this.db.prepare("SELECT * FROM shops WHERE code = ?").get(code) as Shop | undefined;
  }
  getShopByOwner(tgId: number): Shop | undefined {
    return this.db.prepare("SELECT * FROM shops WHERE owner_tg_id = ? ORDER BY id LIMIT 1").get(tgId) as Shop | undefined;
  }
  /** Foydalanuvchi egasi yoki admini bo'lgan do'konlar */
  shopsForUser(tgId: number): Shop[] {
    return this.db.prepare(
      `SELECT * FROM shops WHERE owner_tg_id = ?
       UNION SELECT s.* FROM shops s JOIN shop_admins a ON a.shop_id = s.id WHERE a.tg_id = ?`,
    ).all(tgId, tgId) as Shop[];
  }
  isShopAdmin(shop: Shop, tgId: number): boolean {
    if (shop.owner_tg_id === tgId) return true;
    return !!this.db.prepare("SELECT 1 FROM shop_admins WHERE shop_id = ? AND tg_id = ?").get(shop.id, tgId);
  }
  admins(shopId: number): number[] {
    return (this.db.prepare("SELECT tg_id FROM shop_admins WHERE shop_id = ?").all(shopId) as { tg_id: number }[])
      .map((r) => r.tg_id);
  }
  cards(shopId: number): Card[] {
    return this.db.prepare("SELECT * FROM cards WHERE shop_id = ? ORDER BY id").all(shopId) as Card[];
  }

  createShop(ownerTgId: number, title: string): Shop {
    const now = this.now();
    for (let i = 0; i < 5; i++) {
      const existing = this.getShopByOwner(ownerTgId);
      if (existing) return existing; // ikki marta bosilgan — mavjud do'konni qaytaramiz
      try {
        const info = this.db.prepare(
          `INSERT INTO shops (code, title, owner_tg_id, created_at, terms_accepted_at, sub_until, link_secret, notify_chat_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(newShopCode(), title, ownerTgId, now, now, now + settings().trialDays * DAY, newSecret(), ownerTgId);
        return this.getShop(Number(info.lastInsertRowid))!;
      } catch (e) {
        if (!String(e).includes("UNIQUE")) throw e;
      }
    }
    throw new Error("Do'kon kodi yaratib bo'lmadi");
  }

  /**
   * Bank akkauntini do'konga biriktirish. Akkaunt boshqa do'konda bo'lsa, o'sha yerdan uziladi:
   * kod va parolni to'g'ri kiritgan odam — akkaunt egasi. Uzilgan do'konlar qaytariladi (xabar berish uchun).
   */
  claimAccount(shopId: number, accountId: number, sessionEnc: string, label: string): Shop[] {
    const tx = this.db.transaction(() => {
      const others = this.db.prepare("SELECT * FROM shops WHERE tg_account_id = ? AND id != ?").all(accountId, shopId) as Shop[];
      for (const o of others) {
        this.db.prepare("UPDATE shops SET session_enc = NULL, tg_account_id = NULL, account_label = NULL, userbot_ok = 0 WHERE id = ?").run(o.id);
      }
      this.db.prepare("UPDATE shops SET session_enc = ?, tg_account_id = ?, account_label = ?, userbot_ok = 0 WHERE id = ?")
        .run(sessionEnc, accountId, label, shopId);
      return others;
    });
    return tx.immediate();
  }

  isPlatform(shop: Shop): boolean {
    const code = settings().platformShopCode;
    return !!code && shop.code === code;
  }

  shopActive(shop: Shop, now = this.now()): boolean {
    if (shop.status !== "active") return false;
    if (this.isPlatform(shop)) return true;
    return shop.sub_until > now;
  }

  extendSubscription(shopId: number, months: number, now = this.now()): void {
    const shop = this.getShop(shopId);
    if (!shop) return;
    const start = Math.max(now, shop.sub_until);
    this.db.prepare("UPDATE shops SET sub_until = ?, last_sub_warn_at = NULL WHERE id = ?")
      .run(start + 30 * months * DAY, shopId);
  }

  // ------------------------------------------------------------ hisoblar

  getInvoice(id: number): Invoice | undefined {
    return this.db.prepare("SELECT * FROM invoices WHERE id = ?").get(id) as Invoice | undefined;
  }

  /** Muddati o'tgan hisoblarni yopadi va ularni qaytaradi (mijozga xabar berish uchun) */
  expireStaleReturning(now = this.now()): Invoice[] {
    const tx = this.db.transaction(() => {
      const rows = this.db.prepare("SELECT * FROM invoices WHERE status = 'unpaid' AND expires_at <= ?").all(now) as Invoice[];
      if (rows.length) this.expireStale(undefined, now);
      return rows;
    });
    return tx.immediate();
  }

  /** Do'konning eng so'nggi qayd etilgan bank xabari vaqti */
  lastNoticeAt(shopId: number): number | null {
    const r = this.db.prepare("SELECT MAX(created_at) AS t FROM payment_notices WHERE shop_id = ? AND source = 'userbot'").get(shopId) as { t: number | null };
    return r.t;
  }

  expireStale(shopId?: number, now = this.now()): number {
    const sql = "UPDATE invoices SET status = 'expired' WHERE status = 'unpaid' AND expires_at <= ?" +
      (shopId ? " AND shop_id = ?" : "");
    const r = shopId ? this.db.prepare(sql).run(now, shopId) : this.db.prepare(sql).run(now);
    return r.changes;
  }

  findOpenByRef(shopId: number, ref: string, base: number, now = this.now()): Invoice | undefined {
    return this.db.prepare(
      `SELECT * FROM invoices WHERE shop_id = ? AND ref = ? AND base_amount = ? AND status = 'unpaid' AND expires_at > ?`,
    ).get(shopId, ref, base, now) as Invoice | undefined;
  }

  findPaidByRef(shopId: number, ref: string, kind = "order"): Invoice | undefined {
    return this.db.prepare(
      `SELECT * FROM invoices WHERE shop_id = ? AND ref = ? AND kind = ? AND status = 'paid' LIMIT 1`,
    ).get(shopId, ref, kind) as Invoice | undefined;
  }

  createInvoice(p: {
    shopId: number; base: number; ref: string; kind?: "order" | "sub";
    customerTgId?: number | null; customerName?: string;
    payerShopId?: number | null; subMonths?: number | null;
    rand?: (maxExclusive: number) => number;
  }): Invoice {
    const s = settings();
    const now = this.now();
    const rand = p.rand ?? ((n: number) => randomInt(n));
    const tx = this.db.transaction(() => {
      this.expireStale(p.shopId, now);
      const used = new Set(
        (this.db.prepare("SELECT unique_amount AS a FROM invoices WHERE shop_id = ? AND status = 'unpaid'")
          .all(p.shopId) as { a: number }[]).map((r) => r.a),
      );
      const free: number[] = [];
      if (s.uniqueAmountMax <= 0) {
        if (!used.has(p.base)) free.push(p.base);
      } else {
        for (let e = 1; e <= s.uniqueAmountMax; e++) if (!used.has(p.base + e)) free.push(p.base + e);
      }
      if (!free.length) throw new TooManyInvoices();
      const info = this.db.prepare(
        `INSERT INTO invoices (shop_id, kind, ref, base_amount, unique_amount, customer_tg_id, customer_name,
           status, created_at, expires_at, payer_shop_id, sub_months)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'unpaid', ?, ?, ?, ?)`,
      ).run(
        p.shopId, p.kind ?? "order", p.ref, p.base, free[rand(free.length)],
        p.customerTgId ?? null, (p.customerName ?? "").slice(0, 128),
        now, now + s.invoiceTtlMinutes * MIN, p.payerShopId ?? null, p.subMonths ?? null,
      );
      return Number(info.lastInsertRowid);
    });
    return this.getInvoice(tx())!;
  }

  /** Atomar tasdiq: faqat to'lanmagan hisob to'langanga o'tadi. true = aynan shu chaqiriq tasdiqladi. */
  confirmInvoice(invoiceId: number, paidAmount: number, by: string, noticeId: number | null,
    allowExpired = false, now = this.now()): boolean {
    const statuses = allowExpired ? "('unpaid','expired')" : "('unpaid')";
    const r = this.db.prepare(
      `UPDATE invoices SET status = 'paid', paid_at = ?, paid_amount = ?, confirmed_by = ?, notice_id = ?
       WHERE id = ? AND status IN ${statuses}`,
    ).run(now, paidAmount, by, noticeId, invoiceId);
    if (r.changes !== 1) return false;
    const inv = this.getInvoice(invoiceId)!;
    if (inv.kind === "sub" && inv.payer_shop_id) this.extendSubscription(inv.payer_shop_id, inv.sub_months ?? 1, now);
    return true;
  }

  // ------------------------------------------------------------ bank xabari

  /**
   * msgDate — bank xabari yuborilgan vaqt (ms). Berilsa, xabardan KEYIN yaratilgan hisob shu xabar bilan
   * to'lanmaydi: eski "kirim" xabari (qayta o'qish yoki forward) yangi buyurtmani noto'g'ri tasdiqlay olmaydi.
   */
  processNotice(shopId: number, sourceKey: string, text: string, source: "userbot" | "forward" = "userbot", msgDate?: number): NoticeResult {
    const s = settings();
    const now = this.now();
    const base: NoticeResult = { result: "ignored", noticeId: null, shopId, amount: null, invoiceIds: [], hadOpenInvoices: false };

    // 1. Dublikat - bazaning UNIQUE cheklovi to'xtatadi.
    let noticeId: number;
    try {
      const info = this.db.prepare(
        "INSERT INTO payment_notices (shop_id, source_key, source, text, created_at) VALUES (?, ?, ?, ?, ?)",
      ).run(shopId, sourceKey.slice(0, 200), source, text.slice(0, 4000), now);
      noticeId = Number(info.lastInsertRowid);
    } catch (e) {
      if (String(e).includes("UNIQUE")) return { ...base, result: "duplicate" };
      throw e;
    }
    base.noticeId = noticeId;

    const setResult = (r: NoticeResult, invoiceId: number | null = null) => {
      this.db.prepare("UPDATE payment_notices SET result = ?, invoice_id = ?, amount = ? WHERE id = ?")
        .run(r.result, invoiceId, r.amount, noticeId);
      return r;
    };

    const tx = this.db.transaction((): NoticeResult => {
      const r: NoticeResult = { ...base };
      const shop = this.getShop(shopId);

      // 2. Obuna / blok
      if (!shop || !this.shopActive(shop, now)) return setResult({ ...r, result: "sub_expired" });

      // 3. Kirim xabarimi, summa bormi
      const parsed = parseNotice(text, shop.custom_regex);
      if (!parsed || parsed.direction !== "in" || !parsed.amount) return setResult({ ...r, result: "ignored" });
      r.amount = parsed.amount;
      this.db.prepare("UPDATE payment_notices SET card_last4 = ? WHERE id = ?").run(parsed.last4, noticeId);

      const createdBefore = msgDate ? msgDate + MSG_SKEW : Number.MAX_SAFE_INTEGER;
      const open = this.db.prepare(
        "SELECT * FROM invoices WHERE shop_id = ? AND status = 'unpaid' AND expires_at > ? AND created_at <= ?",
      ).all(shopId, now, createdBefore) as Invoice[];
      r.hadOpenInvoices = open.length > 0;

      // 4. Karta
      if (!parsed.last4) return setResult({ ...r, result: "no_card" });
      const myCards = new Set(this.cards(shopId).map((c) => c.last4));
      if (!myCards.has(parsed.last4)) return setResult({ ...r, result: "ignored" });

      // 5. Kasrli summa
      if (parsed.amount.includes(".")) return setResult({ ...r, result: "unmatched" });
      const amount = Number(parsed.amount);

      // 6-8. Aniq noyob summa, bo'lmasa qo'shimchasiz asl narx
      let hits = open.filter((i) => i.unique_amount === amount);
      if (!hits.length) hits = open.filter((i) => i.base_amount === amount);
      if (hits.length > 1) return setResult({ ...r, result: "ambiguous", invoiceIds: hits.map((i) => i.id) });
      if (hits.length === 1) {
        const inv = hits[0];
        r.invoiceIds = [inv.id];
        if (!shop.auto_confirm) return setResult({ ...r, result: "pending_admin" }, inv.id);
        const ok = this.confirmInvoice(inv.id, amount, "auto", noticeId, false, now);
        return setResult({ ...r, result: ok ? "matched" : "already_paid" }, inv.id);
      }

      // 9. Kech kelgan pul
      const late = this.db.prepare(
        `SELECT * FROM invoices WHERE shop_id = ? AND status IN ('unpaid','expired')
         AND expires_at <= ? AND expires_at >= ? AND (unique_amount = ? OR base_amount = ?) AND created_at <= ?`,
      ).all(shopId, now, now - s.lateMinutes * MIN, amount, amount, createdBefore) as Invoice[];
      if (late.length) {
        return setResult({ ...r, result: "late", invoiceIds: late.map((i) => i.id) }, late.length === 1 ? late[0].id : null);
      }

      // 10. Hech narsa
      return setResult({ ...r, result: "unmatched" });
    });
    return tx.immediate();
  }

  getNotice(id: number): Notice | undefined {
    return this.db.prepare("SELECT * FROM payment_notices WHERE id = ?").get(id) as Notice | undefined;
  }

  /** Admin "Qabul qilish" tugmasi. Xuddi shu atomar UPDATE - ikki admin bir vaqtda bossa, bittasi o'tadi. */
  adminAccept(noticeId: number, invoiceId: number, adminId: number): { ok: boolean; invoice?: Invoice } {
    const tx = this.db.transaction(() => {
      const notice = this.getNotice(noticeId);
      const inv = this.getInvoice(invoiceId);
      if (!notice || !inv || inv.shop_id !== notice.shop_id) return { ok: false };
      if (["matched", "accepted", "rejected"].includes(notice.result)) return { ok: false, invoice: inv };
      const amount = notice.amount ? Math.trunc(Number(notice.amount)) : inv.unique_amount;
      const ok = this.confirmInvoice(invoiceId, amount, `admin:${adminId}`, noticeId, true);
      if (ok) this.db.prepare("UPDATE payment_notices SET result = 'accepted', invoice_id = ? WHERE id = ?").run(invoiceId, noticeId);
      return { ok, invoice: this.getInvoice(invoiceId) };
    });
    return tx.immediate();
  }

  adminReject(noticeId: number): boolean {
    return this.db.prepare(
      "UPDATE payment_notices SET result = 'rejected' WHERE id = ? AND result NOT IN ('matched','accepted','rejected')",
    ).run(noticeId).changes === 1;
  }

  /** Mijoz yaxlit summa yuborgan bo'lsa ham, qo'shimcha so'mlar foydasi */
  extraProfit(shopId: number): number {
    const r = this.db.prepare(
      `SELECT COALESCE(SUM(paid_amount - base_amount), 0) AS p FROM invoices
       WHERE shop_id = ? AND status = 'paid' AND paid_amount > base_amount`,
    ).get(shopId) as { p: number };
    return r.p;
  }

  // ------------------------------------------------------------ statistika

  /** Mahalliy kun boshi (ms, UTC). Toshkent: offset = +300 daqiqa. */
  dayStart(ms: number): number {
    const off = settings().tzOffsetMinutes * MIN;
    return Math.floor((ms + off) / DAY) * DAY - off;
  }

  stats(shopId: number, days = 14, now = this.now()) {
    const today0 = this.dayStart(now);
    const from = today0 - (days - 1) * DAY;
    const off = settings().tzOffsetMinutes * MIN;

    const total = this.db.prepare(
      `SELECT COALESCE(SUM(paid_amount),0) AS sum, COUNT(*) AS cnt FROM invoices
       WHERE shop_id = ? AND kind = 'order' AND status = 'paid'`,
    ).get(shopId) as { sum: number; cnt: number };

    const rows = this.db.prepare(
      `SELECT CAST((paid_at + ?) / ${DAY} AS INTEGER) AS d, SUM(paid_amount) AS sum, COUNT(*) AS cnt
       FROM invoices WHERE shop_id = ? AND kind = 'order' AND status = 'paid' AND paid_at >= ?
       GROUP BY d`,
    ).all(off, shopId, from - DAY) as { d: number; sum: number; cnt: number }[];
    const byDay = new Map(rows.map((r) => [r.d, r]));
    const dayIndex = (ms: number) => Math.floor((ms + off) / DAY);

    const daily = Array.from({ length: days }, (_, i) => {
      const start = from + i * DAY;
      const r = byDay.get(dayIndex(start));
      return { day: new Date(start + off).toISOString().slice(0, 10), sum: r?.sum ?? 0, count: r?.cnt ?? 0 };
    });
    const yesterday = byDay.get(dayIndex(today0 - DAY));

    const pending = (this.db.prepare(
      "SELECT COUNT(*) AS c FROM invoices WHERE shop_id = ? AND kind = 'order' AND status = 'unpaid' AND expires_at > ?",
    ).get(shopId, now) as { c: number }).c;

    const problems = (this.db.prepare(
      `SELECT COUNT(*) AS c FROM payment_notices WHERE shop_id = ? AND created_at >= ?
       AND result IN ('ambiguous','pending_admin','late','already_paid','unmatched','no_card')`,
    ).get(shopId, today0) as { c: number }).c;

    const openProblems = (this.db.prepare(
      `SELECT COUNT(*) AS c FROM payment_notices WHERE shop_id = ? AND created_at >= ?
       AND result IN ('ambiguous','pending_admin','late','already_paid')`,
    ).get(shopId, now - 7 * DAY) as { c: number }).c;

    const todayRow = daily[daily.length - 1];
    return {
      totalPaid: total.sum,
      totalCount: total.cnt,
      today: { sum: todayRow.sum, paid: todayRow.count, pending, problems },
      yesterdaySum: yesterday?.sum ?? 0,
      daily,
      extraProfit: this.extraProfit(shopId),
      openProblems,
    };
  }

  customers(shopId: number) {
    return this.db.prepare(
      `SELECT customer_tg_id AS tgId, MAX(customer_name) AS name,
         SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paidCount,
         COALESCE(SUM(CASE WHEN status = 'paid' THEN paid_amount END), 0) AS paidSum,
         COUNT(*) AS invoiceCount, MAX(created_at) AS lastAt
       FROM invoices WHERE shop_id = ? AND kind = 'order' AND customer_tg_id IS NOT NULL
       GROUP BY customer_tg_id ORDER BY paidSum DESC, lastAt DESC LIMIT 200`,
    ).all(shopId) as { tgId: number; name: string; paidCount: number; paidSum: number; invoiceCount: number; lastAt: number }[];
  }

  /** Obunasi 3 yoki 1 kunda tugaydigan, bugun ogohlantirilmagan do'konlar */
  shopsToWarn(now = this.now()): Shop[] {
    return (this.db.prepare(
      "SELECT * FROM shops WHERE status = 'active' AND sub_until > ? AND sub_until <= ? AND (last_sub_warn_at IS NULL OR last_sub_warn_at < ?)",
    ).all(now, now + 3 * DAY, now - DAY) as Shop[]).filter((s) => !this.isPlatform(s));
  }
}
