/** Mini App uchun HTTP API (Fastify). Har bir so'rov Telegram initData bilan tekshiriladi. */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import fastifyStatic from "@fastify/static";
import { Api } from "grammy";
import { checkInitData, type TgUser } from "./auth.js";
import { settings } from "./config.js";
import type { Core } from "./core.js";
import { encrypt } from "./crypto.js";
import type { Invoice, Notice, Shop } from "./db.js";
import { escapeHtml, makeLink, newRef, newSecret, normalizeCard, validRef } from "./links.js";
import type { Notifier } from "./notify.js";
import { isValidCustomRegex } from "./parser.js";
import { createSubscriptionInvoice, openPayLink } from "./service.js";
import { LoginError, tgErrorText, type UserbotManager } from "./userbots.js";

declare module "fastify" {
  interface FastifyRequest { tg: TgUser }
}

class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

/** Userbot ulanish xatolarini Mini App'ga kodi bilan uzatish */
async function loginCall<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e: any) {
    if (e instanceof LoginError) throw new HttpError(400, e.message, e.code);
    throw new HttpError(400, tgErrorText(e), e?.errorMessage);
  }
}

export function shopView(core: Core, shop: Shop, forOwner: boolean) {
  return {
    id: shop.id,
    code: shop.code,
    title: shop.title,
    status: shop.status,
    isOwner: forOwner,
    active: core.shopActive(shop),
    subUntil: shop.sub_until,
    autoConfirm: !!shop.auto_confirm,
    notifyChatId: shop.notify_chat_id,
    customRegex: shop.custom_regex,
    linkSecret: forOwner ? shop.link_secret : null,
    botUsername: shop.bot_username,
    hasBotToken: !!shop.bot_token_enc,
    userbotConnected: !!shop.session_enc,
    userbotOk: !!shop.userbot_ok,
    accountLabel: forOwner ? shop.account_label : null,
    cards: core.cards(shop.id).map((c) => ({ id: c.id, number: c.number, last4: c.last4, holder: c.holder })),
    admins: core.admins(shop.id),
    extraProfit: core.extraProfit(shop.id),
  };
}

const invoiceView = (i: Invoice) => ({
  id: i.id, ref: i.ref, kind: i.kind, baseAmount: i.base_amount, uniqueAmount: i.unique_amount,
  status: i.status, createdAt: i.created_at, expiresAt: i.expires_at, paidAt: i.paid_at,
  paidAmount: i.paid_amount, confirmedBy: i.confirmed_by, customerName: i.customer_name,
});
const noticeView = (n: Notice) => ({
  id: n.id, source: n.source, text: n.text, amount: n.amount, cardLast4: n.card_last4,
  result: n.result, invoiceId: n.invoice_id, createdAt: n.created_at,
});

export async function createApi(core: Core, userbots: UserbotManager, notifier: () => Notifier) {
  const s = settings();
  const app = Fastify({ logger: { level: "info", redact: ["req.headers.x-init-data"] }, bodyLimit: 64 * 1024 });

  app.setErrorHandler((err: any, _req, reply) => {
    const status = err instanceof HttpError ? err.status : err.statusCode ?? 500;
    if (status >= 500) app.log.error(err);
    reply.status(status).send({
      error: status >= 500 && !(err instanceof HttpError) ? "Server xatosi" : err.message,
      code: err instanceof HttpError ? err.code : undefined,
    });
  });

  // Railway / monitoring uchun — avtorizatsiyasiz
  app.get("/health", async () => {
    core.db.prepare("SELECT 1").get();
    return { ok: true };
  });

  // Kod so'rash cheklovi: bir foydalanuvchi soatiga 5 marta
  const codeTries = new Map<number, number[]>();
  const allowCodeRequest = (userId: number) => {
    const now = Date.now();
    const recent = (codeTries.get(userId) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= 5) return false;
    recent.push(now);
    codeTries.set(userId, recent);
    return true;
  };

  app.addHook("preHandler", async (req: FastifyRequest) => {
    if (!req.url.startsWith("/api/")) return;
    const user = checkInitData(String(req.headers["x-init-data"] ?? ""), s.botToken);
    if (!user) throw new HttpError(401, "Telegram orqali oching");
    req.tg = user;
  });

  const myShop = (req: FastifyRequest, ownerOnly = true): Shop => {
    const own = core.getShopByOwner(req.tg.id);
    if (own) return own;
    if (!ownerOnly) {
      const any = core.shopsForUser(req.tg.id)[0];
      if (any) return any;
    }
    throw new HttpError(404, "Do'kon topilmadi");
  };
  const body = <T>(req: FastifyRequest) => (req.body ?? {}) as T;
  const isSuper = (req: FastifyRequest) => s.superAdminIds.has(req.tg.id);
  const fresh = (shop: Shop) => core.getShop(shop.id)!;

  // ------------------------------------------------------------ profil

  app.get("/api/me", async (req) => {
    const owned = core.getShopByOwner(req.tg.id);
    const shop = owned ?? core.shopsForUser(req.tg.id)[0];
    return {
      user: req.tg,
      isSuperAdmin: isSuper(req),
      shop: shop ? shopView(core, shop, !!owned) : null,
      config: {
        botUsername: s.botUsername, bankBots: s.bankBots, subPrice: s.subPriceUzs,
        trialDays: s.trialDays, minAmount: s.minAmount, maxAmount: s.maxAmount,
      },
    };
  });

  app.post("/api/shop", async (req) => {
    const { title, acceptTerms } = body<{ title?: string; acceptTerms?: boolean }>(req);
    const existing = core.getShopByOwner(req.tg.id);
    if (existing) return shopView(core, existing, true); // ikki marta bosilgan — o'sha do'kon
    if (!acceptTerms) throw new HttpError(400, "Shartlarni qabul qiling");
    const t = (title ?? "").trim();
    if (t.length < 3 || t.length > 64) throw new HttpError(400, "Nom 3–64 belgi");
    const shop = core.createShop(req.tg.id, t);
    const who = [req.tg.first_name, req.tg.last_name].filter(Boolean).join(" ") + (req.tg.username ? ` (@${req.tg.username})` : "");
    notifier().toSuper(`🆕 Yangi do'kon: <b>${escapeHtml(t)}</b>\nEgasi: ${escapeHtml(who)} · ID ${req.tg.id}\nKod: <code>${shop.code}</code>`).catch(() => undefined);
    return shopView(core, shop, true);
  });

  app.patch("/api/shop", async (req) => {
    const shop = myShop(req);
    const b = body<{ title?: string; autoConfirm?: boolean; customRegex?: string | null; notifyPrivate?: boolean }>(req);
    if (b.title !== undefined) {
      const t = b.title.trim();
      if (t.length < 3 || t.length > 64) throw new HttpError(400, "Nom 3–64 belgi");
      core.db.prepare("UPDATE shops SET title = ? WHERE id = ?").run(t, shop.id);
    }
    if (b.autoConfirm !== undefined) core.db.prepare("UPDATE shops SET auto_confirm = ? WHERE id = ?").run(b.autoConfirm ? 1 : 0, shop.id);
    if (b.customRegex !== undefined) {
      const re = b.customRegex?.trim() || null;
      if (re) {
        const err = isValidCustomRegex(re);
        if (err) throw new HttpError(400, err);
      }
      core.db.prepare("UPDATE shops SET custom_regex = ? WHERE id = ?").run(re, shop.id);
    }
    if (b.notifyPrivate) core.db.prepare("UPDATE shops SET notify_chat_id = owner_tg_id WHERE id = ?").run(shop.id);
    return shopView(core, fresh(shop), true);
  });

  app.post("/api/shop/secret/rotate", async (req) => {
    const shop = myShop(req);
    core.db.prepare("UPDATE shops SET link_secret = ? WHERE id = ?").run(newSecret(), shop.id);
    return shopView(core, fresh(shop), true);
  });

  app.delete("/api/shop", async (req) => {
    const shop = myShop(req);
    await userbots.disconnect(shop.id);
    core.db.prepare("DELETE FROM shops WHERE id = ?").run(shop.id);
    return { ok: true };
  });

  // ------------------------------------------------------------ kartalar, adminlar, token

  app.post("/api/shop/cards", async (req) => {
    const shop = myShop(req);
    const { number, holder } = body<{ number?: string; holder?: string }>(req);
    const n = normalizeCard(number ?? "");
    if (!n) throw new HttpError(400, "Karta raqami noto'g'ri (16 raqam)");
    if (core.cards(shop.id).length >= 5) throw new HttpError(400, "Ko'pi bilan 5 ta karta");
    try {
      core.db.prepare("INSERT INTO cards (shop_id, number, last4, holder) VALUES (?, ?, ?, ?)")
        .run(shop.id, n, n.slice(-4), (holder ?? "").trim().slice(0, 64));
    } catch (e) {
      if (String(e).includes("UNIQUE")) throw new HttpError(409, "Bu karta boshqa do'konga ulangan");
      throw e;
    }
    return shopView(core, fresh(shop), true);
  });

  app.delete<{ Params: { id: string } }>("/api/shop/cards/:id", async (req) => {
    const shop = myShop(req);
    core.db.prepare("DELETE FROM cards WHERE id = ? AND shop_id = ?").run(Number(req.params.id), shop.id);
    return shopView(core, fresh(shop), true);
  });

  app.post("/api/shop/admins", async (req) => {
    const shop = myShop(req);
    const tgId = Number(body<{ tgId?: number }>(req).tgId);
    if (!Number.isInteger(tgId) || tgId <= 0) throw new HttpError(400, "Telegram ID raqam bo'lishi kerak");
    core.db.prepare("INSERT OR IGNORE INTO shop_admins (shop_id, tg_id) VALUES (?, ?)").run(shop.id, tgId);
    return shopView(core, fresh(shop), true);
  });

  app.delete<{ Params: { tgId: string } }>("/api/shop/admins/:tgId", async (req) => {
    const shop = myShop(req);
    core.db.prepare("DELETE FROM shop_admins WHERE shop_id = ? AND tg_id = ?").run(shop.id, Number(req.params.tgId));
    return shopView(core, fresh(shop), true);
  });

  app.post("/api/shop/bot-token", async (req) => {
    const shop = myShop(req);
    const token = (body<{ token?: string }>(req).token ?? "").trim();
    if (!/^\d+:[\w-]{30,}$/.test(token)) throw new HttpError(400, "Token formati noto'g'ri");
    if (token === s.botToken) throw new HttpError(400, "Bu Avto to'lov botining tokeni");
    let me;
    try {
      me = await new Api(token).getMe();
    } catch {
      throw new HttpError(400, "Token ishlamadi (BotFather'dan tekshiring)");
    }
    core.db.prepare("UPDATE shops SET bot_token_enc = ?, bot_username = ? WHERE id = ?").run(encrypt(token), me.username, shop.id);
    notifier().forgetShopApi(shop.id);
    return shopView(core, fresh(shop), true);
  });

  app.delete("/api/shop/bot-token", async (req) => {
    const shop = myShop(req);
    core.db.prepare("UPDATE shops SET bot_token_enc = NULL, bot_username = NULL WHERE id = ?").run(shop.id);
    notifier().forgetShopApi(shop.id);
    return shopView(core, fresh(shop), true);
  });

  // ------------------------------------------------------------ userbot ulash

  app.post("/api/userbot/send-code", async (req) => {
    const shop = myShop(req);
    const phone = (body<{ phone?: string }>(req).phone ?? "").replace(/[^\d+]/g, "");
    if (!/^\+?\d{9,15}$/.test(phone)) throw new HttpError(400, "Telefon raqami noto'g'ri");
    if (!allowCodeRequest(req.tg.id)) throw new HttpError(429, "Kod juda ko'p so'raldi. 1 soatdan keyin qayta urinib ko'ring.");
    const r = await loginCall(() => userbots.sendCode(req.tg.id, shop.id, phone.startsWith("+") ? phone : "+" + phone));
    return { ok: true, ...r };
  });

  app.post("/api/userbot/code", async (req) => {
    myShop(req);
    return loginCall(() => userbots.signIn(req.tg.id, body<{ code?: string }>(req).code ?? ""));
  });

  app.post("/api/userbot/password", async (req) => {
    myShop(req);
    return loginCall(() => userbots.password(req.tg.id, body<{ password?: string }>(req).password ?? ""));
  });

  app.post("/api/userbot/recheck", async (req) => {
    myShop(req);
    return loginCall(() => userbots.recheck(req.tg.id));
  });

  app.post("/api/userbot/cancel", async (req) => {
    await userbots.cancelLogin(req.tg.id);
    return { ok: true };
  });

  app.post("/api/userbot/disconnect", async (req) => {
    const shop = myShop(req);
    await userbots.disconnect(shop.id);
    return shopView(core, fresh(shop), true);
  });

  // ------------------------------------------------------------ havola, hisoblar, xabarlar

  app.post("/api/links", async (req) => {
    const shop = myShop(req, false);
    const { amount, ref } = body<{ amount?: number; ref?: string }>(req);
    const a = Number(amount);
    if (!Number.isInteger(a) || a < s.minAmount || a > s.maxAmount) throw new HttpError(400, "Summa chegaradan tashqarida");
    const r = (ref ?? "").trim() || newRef();
    if (!validRef(r)) throw new HttpError(400, "ref: 1–16 belgi, faqat A-Z a-z 0-9 va -");
    return { link: makeLink(s.botUsername, shop.link_secret, shop.code, a, r), ref: r, amount: a };
  });

  app.get("/api/invoices", async (req) => {
    const shop = myShop(req, false);
    const rows = core.db.prepare("SELECT * FROM invoices WHERE shop_id = ? ORDER BY id DESC LIMIT 50").all(shop.id) as Invoice[];
    return rows.map(invoiceView);
  });

  app.get("/api/notices", async (req) => {
    const shop = myShop(req, false);
    const rows = core.db.prepare("SELECT * FROM payment_notices WHERE shop_id = ? ORDER BY id DESC LIMIT 50").all(shop.id) as Notice[];
    return rows.map(noticeView);
  });

  app.get<{ Querystring: { days?: string } }>("/api/stats", async (req) => {
    const shop = myShop(req, false);
    const days = Math.min(90, Math.max(7, Number(req.query.days ?? 14) || 14));
    return core.stats(shop.id, days);
  });

  app.get("/api/customers", async (req) => {
    const shop = myShop(req, false);
    return core.customers(shop.id);
  });

  app.post<{ Params: { id: string } }>("/api/notices/:id/accept", async (req) => {
    const shop = myShop(req, false);
    const notice = core.getNotice(Number(req.params.id));
    const invoiceId = Number(body<{ invoiceId?: number }>(req).invoiceId);
    const inv = core.getInvoice(invoiceId);
    if (!notice || notice.shop_id !== shop.id || !inv || inv.shop_id !== shop.id) throw new HttpError(404, "Topilmadi");
    const r = core.adminAccept(notice.id, invoiceId, req.tg.id);
    if (!r.ok) throw new HttpError(409, "Allaqachon hal qilingan");
    await notifier().paid(r.invoice!, "admin");
    return invoiceView(r.invoice!);
  });

  app.post<{ Params: { id: string } }>("/api/notices/:id/reject", async (req) => {
    const shop = myShop(req, false);
    const notice = core.getNotice(Number(req.params.id));
    if (!notice || notice.shop_id !== shop.id) throw new HttpError(404, "Topilmadi");
    if (!core.adminReject(notice.id)) throw new HttpError(409, "Allaqachon hal qilingan");
    return { ok: true };
  });

  // ------------------------------------------------------------ obuna

  app.post("/api/subscribe", async (req) => {
    const shop = myShop(req);
    const months = Number(body<{ months?: number }>(req).months);
    try {
      const { invoice, card } = createSubscriptionInvoice(core, shop, months);
      return { invoice: invoiceView(invoice), card: { number: card.number, holder: card.holder } };
    } catch (e: any) {
      throw new HttpError(400, e.message);
    }
  });

  // ------------------------------------------------------------ mijoz to'lov sahifasi

  app.post("/api/pay", async (req) => {
    const param = body<{ param?: string }>(req).param ?? "";
    const name = [req.tg.first_name, req.tg.last_name].filter(Boolean).join(" ");
    const r = openPayLink(core, param, { id: req.tg.id, name });
    if (r.kind === "error") throw new HttpError(400, r.message);
    return {
      shopTitle: r.shop.title,
      invoice: invoiceView(r.invoice),
      card: r.kind === "ok" ? { number: r.card.number, holder: r.card.holder } : null,
    };
  });

  app.get<{ Params: { id: string } }>("/api/pay/:id", async (req) => {
    const inv = core.getInvoice(Number(req.params.id));
    if (!inv || inv.customer_tg_id !== req.tg.id) throw new HttpError(404, "Topilmadi");
    return invoiceView(inv);
  });

  // ------------------------------------------------------------ super-admin

  app.get("/api/admin/shops", async (req) => {
    if (!isSuper(req)) throw new HttpError(403, "Ruxsat yo'q");
    const shops = core.db.prepare("SELECT * FROM shops ORDER BY id DESC LIMIT 500").all() as Shop[];
    const revenue = core.db.prepare(
      "SELECT COALESCE(SUM(paid_amount),0) AS r FROM invoices WHERE kind = 'sub' AND status = 'paid'",
    ).get() as { r: number };
    return {
      revenue: revenue.r,
      shops: shops.map((x) => ({
        id: x.id, code: x.code, title: x.title, ownerTgId: x.owner_tg_id, status: x.status,
        subUntil: x.sub_until, active: core.shopActive(x), userbotOk: !!x.userbot_ok,
        paidCount: (core.db.prepare("SELECT COUNT(*) AS c FROM invoices WHERE shop_id = ? AND status = 'paid'").get(x.id) as { c: number }).c,
      })),
    };
  });

  app.post<{ Params: { id: string } }>("/api/admin/shops/:id", async (req) => {
    if (!isSuper(req)) throw new HttpError(403, "Ruxsat yo'q");
    const shop = core.getShop(Number(req.params.id));
    if (!shop) throw new HttpError(404, "Topilmadi");
    const b = body<{ addDays?: number; status?: "active" | "blocked" }>(req);
    if (b.addDays) {
      const start = Math.max(Date.now(), shop.sub_until);
      core.db.prepare("UPDATE shops SET sub_until = ? WHERE id = ?").run(start + Number(b.addDays) * 86_400_000, shop.id);
    }
    if (b.status === "active" || b.status === "blocked") {
      core.db.prepare("UPDATE shops SET status = ? WHERE id = ?").run(b.status, shop.id);
      if (b.status === "blocked") await userbots.stop(shop.id);
    }
    return { ok: true };
  });

  // ------------------------------------------------------------ Mini App fayllari

  const webDist = resolve(process.env.WEB_DIST ?? "../web/dist");
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply: FastifyReply) => {
      if (req.url.startsWith("/api/")) return reply.status(404).send({ error: "Topilmadi" });
      return reply.sendFile("index.html");
    });
  }

  return app;
}
