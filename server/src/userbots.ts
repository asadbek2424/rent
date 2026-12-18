/**
 * Do'kon egalarining Telegram akkauntlari (userbot, GramJS).
 * Faqat bank botlarining KIRUVCHI xabarlari o'qiladi; hech narsa yuborilmaydi.
 */
import { Api, TelegramClient, password as tgPassword, sessions } from "telegram";
import { NewMessage, type NewMessageEvent } from "telegram/events/index.js";
import { settings } from "./config.js";
import type { Core } from "./core.js";
import { decrypt, encrypt } from "./crypto.js";
import type { Shop } from "./db.js";

type OnNotice = (shopId: number, sourceKey: string, text: string, msgDate: number) => Promise<void>;

/** Telegram xatolarini do'kon egasi tushunadigan tilga o'girish */
export function tgErrorText(e: any): string {
  const code: string = e?.errorMessage ?? e?.message ?? String(e);
  const m = /FLOOD_WAIT_(\d+)/.exec(code);
  const secs = m ? Number(m[1]) : typeof e?.seconds === "number" ? e.seconds : null;
  if (secs !== null) return `Telegram juda ko'p urinish uchun vaqtincha to'xtatdi. ${Math.max(1, Math.ceil(secs / 60))} daqiqadan keyin qayta urinib ko'ring.`;
  const map: Record<string, string> = {
    PHONE_NUMBER_INVALID: "Telefon raqami noto'g'ri. +998 bilan to'liq yozing.",
    PHONE_NUMBER_BANNED: "Bu raqam Telegram'da bloklangan.",
    PHONE_NUMBER_UNOCCUPIED: "Bu raqamda Telegram akkaunt yo'q.",
    PHONE_CODE_INVALID: "Kod noto'g'ri.",
    PHONE_CODE_EXPIRED: "Kod eskirgan. «Bekor» bosib, kodni qayta oling.",
    PASSWORD_HASH_INVALID: "Bulutli parol noto'g'ri.",
    SESSION_PASSWORD_NEEDED: "Bulutli parol kerak.",
    AUTH_RESTART: "Telegram ulanishni qayta boshlashni so'radi. Qaytadan urinib ko'ring.",
  };
  return map[code] ?? code;
}

const CATCHUP_MS = 24 * 3_600_000;
type OnProblem = (shop: Shop, message: string) => Promise<void>;

interface PendingLogin {
  client: TelegramClient;
  phone: string;
  phoneCodeHash: string;
  shopId: number;
  startedAt: number;
}

const LOGIN_TTL = 10 * 60_000;

function newClient(session = ""): TelegramClient {
  const s = settings();
  const c = new TelegramClient(new sessions.StringSession(session), s.apiId, s.apiHash, {
    connectionRetries: 5,
    deviceModel: "Avto to'lov",
    appVersion: "1.0",
  });
  c.setLogLevel("error" as any);
  return c;
}

export class UserbotManager {
  private clients = new Map<number, TelegramClient>();
  private logins = new Map<number, PendingLogin>(); // kalit: egasining tg id

  constructor(private core: Core, private onNotice: OnNotice, private onProblem: OnProblem, private log = console) {}

  // ---------------------------------------------------------- ulash (login)

  async sendCode(ownerId: number, shopId: number, phone: string): Promise<void> {
    await this.cancelLogin(ownerId);
    const s = settings();
    const client = newClient();
    await client.connect();
    let sent;
    try {
      sent = await client.invoke(new Api.auth.SendCode({
        phoneNumber: phone, apiId: s.apiId, apiHash: s.apiHash, settings: new Api.CodeSettings({}),
      }));
    } catch (e) {
      await client.disconnect().catch(() => undefined);
      throw new Error(tgErrorText(e));
    }
    if (!(sent instanceof Api.auth.SentCode)) {
      await client.disconnect();
      throw new Error("Telegram kod yubormadi");
    }
    this.logins.set(ownerId, { client, phone, phoneCodeHash: sent.phoneCodeHash, shopId, startedAt: Date.now() });
  }

  private pending(ownerId: number): PendingLogin {
    const p = this.logins.get(ownerId);
    if (!p || Date.now() - p.startedAt > LOGIN_TTL) throw new Error("Avval telefon raqamini yuboring");
    return p;
  }

  /** needPassword = 2FA paroli so'ralsin */
  async signIn(ownerId: number, code: string): Promise<{ needPassword: boolean; bots?: string[] }> {
    const p = this.pending(ownerId);
    try {
      await p.client.invoke(new Api.auth.SignIn({
        phoneNumber: p.phone, phoneCodeHash: p.phoneCodeHash, phoneCode: code.replace(/\D/g, ""),
      }));
    } catch (e: any) {
      if (e?.errorMessage === "SESSION_PASSWORD_NEEDED") return { needPassword: true };
      throw new Error(tgErrorText(e));
    }
    return { needPassword: false, bots: await this.finishLogin(ownerId) };
  }

  async password(ownerId: number, pw: string): Promise<string[]> {
    const p = this.pending(ownerId);
    const info = await p.client.invoke(new Api.account.GetPassword());
    const check = await tgPassword.computeCheck(info, pw);
    try {
      await p.client.invoke(new Api.auth.CheckPassword({ password: check }));
    } catch (e: any) {
      throw new Error(tgErrorText(e));
    }
    return this.finishLogin(ownerId);
  }

  private async finishLogin(ownerId: number): Promise<string[]> {
    const p = this.pending(ownerId);
    this.logins.delete(ownerId);
    const me = (await p.client.getMe()) as Api.User;
    const accountId = Number(me.id.toString());
    const other = this.core.db.prepare("SELECT id FROM shops WHERE tg_account_id = ? AND id != ?").get(accountId, p.shopId);
    if (other) {
      await p.client.invoke(new Api.auth.LogOut()).catch(() => undefined);
      await p.client.disconnect();
      throw new Error("Bu akkaunt boshqa do'konga ulangan");
    }
    const found = await this.bankBotsInDialogs(p.client);
    const session = (p.client.session as sessions.StringSession).save();
    await p.client.disconnect();
    if (!found.length) {
      // Sessiyani saqlamaymiz: bank boti yo'q akkaunt foydasiz.
      const tmp = newClient(session);
      await tmp.connect();
      await tmp.invoke(new Api.auth.LogOut()).catch(() => undefined);
      await tmp.disconnect();
      throw new Error(`Akkauntda ${settings().bankBots.map((b) => "@" + b).join(" yoki ")} bilan chat topilmadi`);
    }
    this.core.db.prepare("UPDATE shops SET session_enc = ?, tg_account_id = ?, userbot_ok = 0 WHERE id = ?")
      .run(encrypt(session), accountId, p.shopId);
    await this.start(this.core.getShop(p.shopId)!);
    return found;
  }

  async cancelLogin(ownerId: number) {
    const p = this.logins.get(ownerId);
    this.logins.delete(ownerId);
    if (p) await p.client.disconnect().catch(() => undefined);
  }

  private async bankBotsInDialogs(client: TelegramClient): Promise<string[]> {
    const wanted = new Set(settings().bankBots.map((b) => b.toLowerCase()));
    const found: string[] = [];
    for (const d of await client.getDialogs({ limit: 300 })) {
      const ent = d.entity;
      if (ent instanceof Api.User && ent.bot && ent.username && wanted.has(ent.username.toLowerCase())) found.push(ent.username);
    }
    return found;
  }

  // ---------------------------------------------------------- ishlatish

  async startAll() {
    const shops = this.core.db.prepare("SELECT * FROM shops WHERE session_enc IS NOT NULL AND status = 'active'").all() as Shop[];
    for (const shop of shops) {
      if (!this.core.shopActive(shop)) continue;
      await this.start(shop).catch((e) => this.log.error(`userbot start shop=${shop.id}: ${e.message}`));
    }
  }

  async start(shop: Shop) {
    await this.stop(shop.id);
    if (!shop.session_enc) return;
    const client = newClient(decrypt(shop.session_enc));
    await client.connect();
    if (!(await client.checkAuthorization())) {
      await client.disconnect();
      await this.markBroken(shop, "Akkaunt sessiyasi tugatilgan. Panelda akkauntni qayta ulang.");
      return;
    }
    const botIds = new Set<string>();
    const bots: Api.User[] = [];
    for (const uname of settings().bankBots) {
      try {
        const ent = await client.getEntity(uname);
        if (ent instanceof Api.User && ent.bot) { botIds.add(ent.id.toString()); bots.push(ent); }
      } catch {
        /* bot topilmadi */
      }
    }
    if (!botIds.size) {
      await client.disconnect();
      await this.markBroken(shop, "Bank botlari topilmadi.");
      return;
    }
    client.addEventHandler(async (event: NewMessageEvent) => {
      const m = event.message;
      // Ikki marta tekshiruv: shaxsiy chat va yuboruvchi aynan bank boti
      if (!m || m.out || !m.isPrivate || !botIds.has(String(m.senderId))) return;
      const key = `userbot:${shop.id}:${m.chatId}:${m.id}`;
      try {
        await this.onNotice(shop.id, key, m.message ?? "", m.date * 1000);
      } catch (e: any) {
        this.log.error(`notice shop=${shop.id}: ${e.message}`);
      }
    }, new NewMessage({ incoming: true, fromUsers: [...botIds] }));
    this.clients.set(shop.id, client);
    this.core.db.prepare("UPDATE shops SET userbot_ok = 1 WHERE id = ?").run(shop.id);
    this.log.info(`userbot ishga tushdi shop=${shop.id}`);
    await this.catchUp(shop, client, bots).catch((e) => this.log.error(`catch-up shop=${shop.id}: ${e.message}`));
  }

  /**
   * Server o'chiq turgan paytda kelgan bank xabarlarini o'qish (oxirgi 24 soat).
   * Takroriylar bazada UNIQUE kalit bilan to'xtaydi; eski xabar o'zidan keyin yaratilgan hisobni to'lamaydi.
   */
  private async catchUp(shop: Shop, client: TelegramClient, bots: Api.User[]) {
    const last = this.core.lastNoticeAt(shop.id);
    const since = Math.max(Date.now() - CATCHUP_MS, last ? last - 10 * 60_000 : 0);
    let n = 0;
    for (const bot of bots) {
      const msgs = await client.getMessages(bot, { limit: 50 });
      for (const m of [...msgs].reverse()) {
        if (!m || m.out || m.date * 1000 < since || String(m.senderId) !== bot.id.toString()) continue;
        await this.onNotice(shop.id, `userbot:${shop.id}:${m.chatId}:${m.id}`, m.message ?? "", m.date * 1000);
        n++;
      }
    }
    if (n) this.log.info(`catch-up shop=${shop.id}: ${n} ta xabar tekshirildi`);
  }

  async stop(shopId: number) {
    const c = this.clients.get(shopId);
    this.clients.delete(shopId);
    if (c) await c.disconnect().catch(() => undefined);
  }

  /** Sessiyadan chiqish va bazadan o'chirish */
  async disconnect(shopId: number) {
    const shop = this.core.getShop(shopId);
    let c = this.clients.get(shopId);
    if (!c && shop?.session_enc) {
      c = newClient(decrypt(shop.session_enc));
      await c.connect().catch(() => undefined);
    }
    if (c) {
      await c.invoke(new Api.auth.LogOut()).catch(() => undefined);
      await c.disconnect().catch(() => undefined);
    }
    this.clients.delete(shopId);
    this.core.db.prepare("UPDATE shops SET session_enc = NULL, tg_account_id = NULL, userbot_ok = 0 WHERE id = ?").run(shopId);
  }

  private async markBroken(shop: Shop, msg: string) {
    this.core.db.prepare("UPDATE shops SET userbot_ok = 0 WHERE id = ?").run(shop.id);
    await this.onProblem(shop, msg);
  }

  /** Har 5 daqiqada: sessiya tirikmi */
  async healthCheck() {
    for (const [shopId, c] of this.clients) {
      const shop = this.core.getShop(shopId);
      if (!shop) continue;
      if (!this.core.shopActive(shop)) {
        await this.stop(shopId);
        continue;
      }
      try {
        if (!(await c.checkAuthorization())) throw new Error("unauthorized");
      } catch {
        await this.stop(shopId);
        await this.markBroken(shop, "Akkaunt bilan aloqa uzildi. Panelda akkauntni qayta ulang.");
      }
    }
    // Obunasi yangilangan do'konlarni qayta yoqish
    const idle = this.core.db.prepare("SELECT * FROM shops WHERE session_enc IS NOT NULL AND status = 'active'").all() as Shop[];
    for (const shop of idle) {
      if (!this.clients.has(shop.id) && this.core.shopActive(shop) && shop.userbot_ok) {
        await this.start(shop).catch(() => undefined);
      }
    }
  }

  isRunning(shopId: number) { return this.clients.has(shopId); }
}
