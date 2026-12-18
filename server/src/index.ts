import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { GrammyError } from "grammy";
import { createApi } from "./api.js";
import { createBot } from "./bot.js";
import { settings } from "./config.js";
import { Core } from "./core.js";
import { openDb, type DB } from "./db.js";
import { Notifier } from "./notify.js";
import { UserbotManager } from "./userbots.js";

const MIN = 60_000;

/** Kunlik zaxira nusxa: bazaning yonidagi backups/ papkasiga, oxirgi 7 tasi saqlanadi. */
async function backup(db: DB, dbPath: string) {
  if (dbPath === ":memory:") return;
  const dir = join(dirname(resolve(dbPath)), "backups");
  mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  await db.backup(join(dir, `avto-${day}.db`));
  const files = readdirSync(dir).filter((f) => /^avto-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
  for (const f of files.slice(0, Math.max(0, files.length - 7))) unlinkSync(join(dir, f));
  console.info(`zaxira nusxa: ${join(dir, `avto-${day}.db`)}`);
}

async function main() {
  const s = settings();
  const required: [keyof typeof s, string][] = [
    ["botToken", "BOT_TOKEN"], ["botUsername", "BOT_USERNAME"], ["apiId", "API_ID"],
    ["apiHash", "API_HASH"], ["encryptionKey", "ENCRYPTION_KEY"], ["webappUrl", "WEBAPP_URL"],
  ];
  const missing = required.filter(([k]) => !s[k]).map(([, env]) => env);
  if (missing.length) throw new Error("Muhit o'zgaruvchilari yetishmaydi (Railway → Variables yoki .env): " + missing.join(", "));

  const core = new Core(openDb(s.databasePath));
  let notifier!: Notifier;
  const bot = createBot(core, () => notifier);
  notifier = new Notifier(core, bot.api);

  const userbots = new UserbotManager(
    core,
    async (shopId, key, text, msgDate) => notifier.handle(core.processNotice(shopId, key, text, "userbot", msgDate)),
    async (shop, msg) => notifier.toAdmins(shop, "⚠️ " + msg),
  );

  const api = await createApi(core, userbots, () => notifier);
  await api.listen({ port: s.port, host: "0.0.0.0" });

  await bot.api.setMyCommands([
    { command: "start", description: "Boshlash / panel" },
    { command: "link", description: "To'lov havolasi: /link 50000 ORD-1" },
    { command: "bind", description: "Bildirishnomani shu guruhga" },
  ]).catch((e) => console.error("setMyCommands:", e.message));
  await bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: "Panel", web_app: { url: s.webappUrl } } })
    .catch((e) => console.error("setChatMenuButton:", e.message));

  // Yangi deploy paytida eski nusxa hali ishlayotgan bo'lsa Telegram 409 qaytaradi — kutib qayta urinamiz.
  const startBot = (attempt = 1) => {
    bot.start({ allowed_updates: ["message", "callback_query"], drop_pending_updates: false })
      .catch((e) => {
        const conflict = e instanceof GrammyError && e.error_code === 409;
        console.error(`bot to'xtadi (${conflict ? "boshqa nusxa ishlayapti" : e.message}), ${attempt}-qayta urinish 10 soniyadan keyin`);
        setTimeout(() => startBot(attempt + 1), 10_000);
      });
  };
  startBot();

  await userbots.startAll();

  // Har daqiqa: muddati o'tgan hisoblar → mijozga xabar
  setInterval(async () => {
    for (const inv of core.expireStaleReturning()) await notifier.expired(inv).catch(() => undefined);
  }, MIN);

  // Har 5 daqiqa: userbot salomatligi va obuna eslatmalari
  setInterval(async () => {
    await userbots.healthCheck().catch((e) => console.error("healthCheck:", e));
    for (const shop of core.shopsToWarn()) {
      const days = Math.ceil((shop.sub_until - Date.now()) / 86_400_000);
      await bot.api.sendMessage(shop.owner_tg_id,
        `⏳ «${shop.title}» obunasi ${days} kundan keyin tugaydi. Panel → Obuna.`).catch(() => undefined);
      core.db.prepare("UPDATE shops SET last_sub_warn_at = ? WHERE id = ?").run(Date.now(), shop.id);
    }
  }, 5 * MIN);

  // Kunlik zaxira (ishga tushganda ham bir marta)
  const doBackup = () => backup(core.db, s.databasePath).catch((e) => console.error("zaxira:", e.message));
  setTimeout(doBackup, 2 * MIN);
  setInterval(doBackup, 24 * 60 * MIN);

  const stop = async () => {
    await bot.stop().catch(() => undefined);
    await api.close();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
