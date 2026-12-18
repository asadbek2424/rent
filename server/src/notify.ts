/** Natijalar bo'yicha Telegram xabarlari. */
import { Api, InlineKeyboard } from "grammy";
import { settings } from "./config.js";
import { NEEDS_ADMIN, type Core, type NoticeResult } from "./core.js";
import { decrypt } from "./crypto.js";
import type { Invoice, Shop } from "./db.js";
import { escapeHtml as esc, fmtSum } from "./links.js";

const REASONS: Record<string, string> = {
  ambiguous: "Bir nechta hisob shu summaga mos keladi",
  pending_admin: "Mos hisob topildi, avto-tasdiq o'chiq",
  late: "Pul hisob muddati tugagandan keyin keldi",
  already_paid: "Hisob allaqachon to'langan, bu ikkinchi to'lov",
  unmatched: "Hech bir ochiq hisobga mos kelmadi",
  no_card: "Xabarda karta raqami topilmadi",
};

const DAY = 86_400_000;

export class Notifier {
  private shopApis = new Map<number, Api>();
  private subWarned = new Map<number, number>();

  constructor(private core: Core, private api: Api, private log = console) {}

  recipients(shop: Shop): number[] {
    return [...new Set([shop.notify_chat_id ?? shop.owner_tg_id, shop.owner_tg_id, ...this.core.admins(shop.id)])];
  }

  /** Do'konning o'z boti (token ulangan bo'lsa) */
  shopApi(shop: Shop): Api | null {
    if (!shop.bot_token_enc) return null;
    let a = this.shopApis.get(shop.id);
    if (!a) {
      a = new Api(decrypt(shop.bot_token_enc));
      this.shopApis.set(shop.id, a);
    }
    return a;
  }
  forgetShopApi(shopId: number) { this.shopApis.delete(shopId); }

  async toAdmins(shop: Shop, html: string, kb?: InlineKeyboard) {
    for (const chat of this.recipients(shop)) {
      await this.api.sendMessage(chat, html, { parse_mode: "HTML", reply_markup: kb })
        .catch((e) => this.log.warn(`admin xabari ketmadi shop=${shop.id}: ${e.description ?? e.message}`));
    }
  }

  async toCustomer(shop: Shop, chatId: number | null, html: string) {
    if (!chatId) return;
    const own = this.shopApi(shop);
    if (own) {
      try {
        await own.sendMessage(chatId, html, { parse_mode: "HTML" });
        return;
      } catch (e: any) {
        this.log.warn(`do'kon boti orqali ketmadi shop=${shop.id}: ${e.description ?? e.message}`);
        await this.toAdmins(shop, "⚠️ Do'kon boti orqali mijozga xabar yuborib bo'lmadi. Bot tokenini tekshiring.");
      }
    }
    await this.api.sendMessage(chatId, html, { parse_mode: "HTML" }).catch(() => undefined);
  }

  invoiceLine(inv: Invoice): string {
    return `Ref <code>${esc(inv.ref)}</code> · kutilgan <b>${fmtSum(inv.unique_amount)}</b>` +
      (inv.paid_amount != null ? ` · tushgan <b>${fmtSum(inv.paid_amount)}</b>` : "") +
      (inv.customer_name ? ` · mijoz: ${esc(inv.customer_name)}${inv.customer_tg_id ? ` (${inv.customer_tg_id})` : ""}` : "");
  }

  async toSuper(html: string) {
    for (const id of settings().superAdminIds) {
      await this.api.sendMessage(id, html, { parse_mode: "HTML" }).catch(() => undefined);
    }
  }

  /** Mijozga: hisob muddati tugadi */
  async expired(inv: Invoice) {
    if (inv.kind !== "order" || !inv.customer_tg_id) return;
    const shop = this.core.getShop(inv.shop_id);
    if (!shop) return;
    await this.toCustomer(shop, inv.customer_tg_id,
      `⌛️ <b>${esc(shop.title)}</b> · buyurtma <code>${esc(inv.ref)}</code>\n` +
      `To'lov vaqti tugadi. Agar ${fmtSum(inv.unique_amount)} so'm o'tkazgan bo'lsangiz, xavotir olmang — do'kon uni tekshirib tasdiqlaydi. ` +
      `Hali to'lamagan bo'lsangiz, havolani qayta oching.`);
  }

  async paid(inv: Invoice, how: "avto" | "admin") {
    const shop = this.core.getShop(inv.shop_id);
    if (!shop) return;
    await this.toAdmins(shop, `✅ <b>To'lov qabul qilindi</b> (${how})\n${this.invoiceLine(inv)}`);
    if (inv.kind === "sub" && inv.payer_shop_id) {
      const payer = this.core.getShop(inv.payer_shop_id);
      if (payer) {
        const until = new Date(payer.sub_until).toISOString().slice(0, 10);
        await this.api.sendMessage(payer.owner_tg_id,
          `✅ Obuna uzaytirildi: <b>${esc(payer.title)}</b> — ${until} gacha.`, { parse_mode: "HTML" }).catch(() => undefined);
      }
      return;
    }
    await this.toCustomer(shop, inv.customer_tg_id,
      `✅ <b>To'lovingiz qabul qilindi</b>\n${esc(shop.title)}\nBuyurtma: <code>${esc(inv.ref)}</code>\nSumma: <b>${fmtSum(inv.paid_amount ?? inv.unique_amount)}</b> so'm`);
  }

  async handle(r: NoticeResult) {
    const shop = this.core.getShop(r.shopId);
    if (!shop || r.result === "duplicate" || r.result === "ignored") return;

    if (r.result === "matched") {
      const inv = this.core.getInvoice(r.invoiceIds[0]);
      if (inv) await this.paid(inv, "avto");
      return;
    }
    if (r.result === "sub_expired") {
      const last = this.subWarned.get(shop.id) ?? 0;
      if (Date.now() - last > DAY) {
        this.subWarned.set(shop.id, Date.now());
        await this.api.sendMessage(shop.owner_tg_id,
          "⛔️ Obuna tugagan — to'lovlar avtomatik tasdiqlanmayapti. Panelda «Obuna» bo'limidan uzaytiring.").catch(() => undefined);
      }
      return;
    }
    const needs = NEEDS_ADMIN.includes(r.result) ||
      ((r.result === "unmatched" || r.result === "no_card") && r.hadOpenInvoices);
    if (!needs || !r.noticeId) return;

    const notice = this.core.getNotice(r.noticeId);
    const invs = r.invoiceIds.map((id) => this.core.getInvoice(id)).filter(Boolean) as Invoice[];
    const kb = new InlineKeyboard();
    for (const inv of invs.slice(0, 5)) {
      kb.text(`✅ Qabul: ${inv.ref} (${fmtSum(inv.unique_amount)})`, `acc:${r.noticeId}:${inv.id}`).row();
    }
    kb.text("❌ Rad etish", `rej:${r.noticeId}`);
    const lines = [
      `⚠️ <b>Tekshiring:</b> ${REASONS[r.result] ?? r.result}`,
      `Tushgan summa: <b>${r.amount ? fmtSum(r.amount) + (r.amount.includes(".") ? "," + r.amount.split(".")[1] : "") : "?"}</b>`,
      ...invs.map((i) => "• " + this.invoiceLine(i)),
      `<pre>${esc((notice?.text ?? "").slice(0, 600))}</pre>`,
    ];
    await this.toAdmins(shop, lines.join("\n"), kb);
  }
}
