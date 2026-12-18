/** Avto to'lov boti (grammY): mijoz havolasi, admin tugmalari, guruhga bog'lash, forward zaxira yo'li. */
import { createHash } from "node:crypto";
import { Bot, InlineKeyboard } from "grammy";
import { settings } from "./config.js";
import type { Core } from "./core.js";
import { escapeHtml as esc, fmtSum, formatCard, makeLink, newRef, validRef } from "./links.js";
import type { Notifier } from "./notify.js";
import { openPayLink } from "./service.js";

export function createBot(core: Core, notifier: () => Notifier) {
  const s = settings();
  const bot = new Bot(s.botToken);

  const panelKb = (path = "") =>
    s.webappUrl ? new InlineKeyboard().webApp("📱 Panelni ochish", s.webappUrl + path) : undefined;

  bot.command("start", async (ctx) => {
    const param = ctx.match?.trim() ?? "";
    if (ctx.chat.type !== "private") return;

    if (param.startsWith("p_")) {
      const name = [ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(" ");
      const r = openPayLink(core, param, { id: ctx.from!.id, name });
      if (r.kind === "error") return ctx.reply("❌ " + r.message);
      if (r.kind === "paid") return ctx.reply(`✅ Bu buyurtma (${r.invoice.ref}) allaqachon to'langan.`);
      const { shop, invoice, card } = r;
      const mins = Math.max(1, Math.round((invoice.expires_at - Date.now()) / 60_000));
      const kb = new InlineKeyboard()
        .copyText(`📋 Summa: ${invoice.unique_amount}`, String(invoice.unique_amount)).row()
        .copyText(`📋 Karta: ${card.number}`, card.number).row();
      if (s.webappUrl) kb.webApp("📱 To'lov sahifasi", `${s.webappUrl}/?pay=${encodeURIComponent(param)}`);
      return ctx.reply(
        [
          `🛒 <b>${esc(shop.title)}</b> · buyurtma <code>${esc(invoice.ref)}</code>`,
          "",
          `O'tkazing: <b>${fmtSum(invoice.unique_amount)} so'm</b>`,
          `Karta: <code>${formatCard(card.number)}</code>`,
          card.holder ? `Egasi: ${esc(card.holder)}` : "",
          "",
          `⚠️ Aynan <b>${fmtSum(invoice.unique_amount)}</b> so'm o'tkazing — aks holda avtomatik tasdiqlanmaydi.`,
          `⏳ ${mins} daqiqa ichida. Pul tushishi bilan shu yerga xabar keladi.`,
        ].filter((l) => l !== undefined).join("\n"),
        { parse_mode: "HTML", reply_markup: kb },
      );
    }

    return ctx.reply(
      "👋 <b>Avto to'lov</b> — kartangizga tushgan pulni bank xabaridan o'qib, buyurtmalarni avtomatik tasdiqlaydi.\n\n" +
        "Do'kon ochish, akkaunt ulash va sozlamalar — panelda.",
      { parse_mode: "HTML", reply_markup: panelKb() },
    );
  });

  /** Tezkor havola: /link 50000 [ref] */
  bot.command("link", async (ctx) => {
    const shop = core.getShopByOwner(ctx.from!.id) ?? core.shopsForUser(ctx.from!.id)[0];
    if (!shop) return ctx.reply("Sizda do'kon yo'q.", { reply_markup: panelKb() });
    const [amountRaw, refRaw] = (ctx.match ?? "").trim().split(/\s+/);
    const amount = Number(amountRaw);
    const ref = refRaw || newRef();
    if (!Number.isInteger(amount) || amount < s.minAmount || amount > s.maxAmount) {
      return ctx.reply(`Masalan: /link 50000 ORD-1042\nSumma ${fmtSum(s.minAmount)} – ${fmtSum(s.maxAmount)} so'm.`);
    }
    if (!validRef(ref)) return ctx.reply("ref: 1–16 belgi, faqat A-Z a-z 0-9 va -");
    const link = makeLink(s.botUsername, shop.link_secret, shop.code, amount, ref);
    return ctx.reply(`🔗 ${fmtSum(amount)} so'm · <code>${esc(ref)}</code>\n${link}`, { parse_mode: "HTML" });
  });

  /** Guruhda: bildirishnomalarni shu guruhga yo'naltirish */
  bot.command("bind", async (ctx) => {
    if (ctx.chat.type === "private") return ctx.reply("Bu buyruqni botni qo'shgan guruhingizda yozing.");
    const shop = core.getShopByOwner(ctx.from!.id);
    if (!shop) return ctx.reply("Faqat do'kon egasi bog'lay oladi.");
    core.db.prepare("UPDATE shops SET notify_chat_id = ? WHERE id = ?").run(ctx.chat.id, shop.id);
    return ctx.reply(`✅ «${shop.title}» bildirishnomalari endi shu guruhga keladi.`);
  });

  bot.command("unbind", async (ctx) => {
    const shop = core.getShopByOwner(ctx.from!.id);
    if (!shop) return;
    core.db.prepare("UPDATE shops SET notify_chat_id = owner_tg_id WHERE id = ?").run(shop.id);
    return ctx.reply("✅ Bildirishnomalar endi shaxsiy chatingizga keladi.");
  });

  // Admin tugmalari
  bot.callbackQuery(/^acc:(\d+):(\d+)$/, async (ctx) => {
    const noticeId = Number(ctx.match[1]);
    const invoiceId = Number(ctx.match[2]);
    const inv = core.getInvoice(invoiceId);
    const shop = inv && core.getShop(inv.shop_id);
    if (!shop || !core.isShopAdmin(shop, ctx.from.id)) return ctx.answerCallbackQuery({ text: "Ruxsat yo'q", show_alert: true });
    const r = core.adminAccept(noticeId, invoiceId, ctx.from.id);
    if (!r.ok) return ctx.answerCallbackQuery({ text: "Allaqachon hal qilingan", show_alert: true });
    await ctx.answerCallbackQuery({ text: "Qabul qilindi" });
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
    await notifier().paid(r.invoice!, "admin");
  });

  bot.callbackQuery(/^rej:(\d+)$/, async (ctx) => {
    const notice = core.getNotice(Number(ctx.match[1]));
    const shop = notice && core.getShop(notice.shop_id);
    if (!shop || !core.isShopAdmin(shop, ctx.from.id)) return ctx.answerCallbackQuery({ text: "Ruxsat yo'q", show_alert: true });
    const ok = core.adminReject(notice!.id);
    await ctx.answerCallbackQuery({ text: ok ? "Rad etildi" : "Allaqachon hal qilingan" });
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
  });

  /** Zaxira yo'l: userbot ishlamay qolsa, admin bank xabarini forward qiladi. */
  bot.on("message:forward_origin", async (ctx) => {
    if (ctx.chat.type !== "private") return;
    const origin = ctx.message.forward_origin;
    if (origin.type !== "user" || !origin.sender_user.is_bot) return;
    const uname = origin.sender_user.username?.toLowerCase();
    if (!uname || !s.bankBots.some((b) => b.toLowerCase() === uname)) return;
    const shops = core.shopsForUser(ctx.from.id);
    const shop = shops.find((x) => x.owner_tg_id === ctx.from.id) ?? shops[0];
    if (!shop) return;
    const text = ctx.message.text ?? ctx.message.caption ?? "";
    const key = "fwd:" + createHash("sha256").update(`${shop.id}|${origin.date}|${text}`).digest("hex");
    const r = core.processNotice(shop.id, key, text, "forward", origin.date * 1000);
    await notifier().handle(r);
    const labels: Record<string, string> = {
      matched: "✅ To'lov tasdiqlandi", duplicate: "ℹ️ Bu xabar avval ishlangan", ignored: "ℹ️ Kirim xabari emas yoki boshqa karta",
      sub_expired: "⛔️ Obuna tugagan",
    };
    await ctx.reply(labels[r.result] ?? `⚠️ Natija: ${r.result} — tekshiring xabari yuborildi`);
  });

  bot.catch((err) => console.error("bot xatosi:", err.error));
  return bot;
}
