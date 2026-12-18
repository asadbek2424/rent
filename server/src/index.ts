import { createApi } from "./api.js";
import { createBot } from "./bot.js";
import { settings } from "./config.js";
import { Core } from "./core.js";
import { openDb } from "./db.js";
import { Notifier } from "./notify.js";
import { UserbotManager } from "./userbots.js";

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
    async (shopId, key, text) => notifier.handle(core.processNotice(shopId, key, text, "userbot")),
    async (shop, msg) => notifier.toAdmins(shop, "⚠️ " + msg),
  );

  const api = await createApi(core, userbots, () => notifier);
  await api.listen({ port: s.port, host: "0.0.0.0" });

  await bot.api.setMyCommands([
    { command: "start", description: "Boshlash / panel" },
    { command: "link", description: "To'lov havolasi: /link 50000 ORD-1" },
    { command: "bind", description: "Bildirishnomani shu guruhga" },
  ]);
  await bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: "Panel", web_app: { url: s.webappUrl } } });
  bot.start({ allowed_updates: ["message", "callback_query"] });

  await userbots.startAll();

  // Har daqiqa: eskirgan hisoblar; har 5 daqiqa: userbot salomatligi va obuna eslatmalari
  setInterval(() => core.expireStale(), 60_000);
  setInterval(async () => {
    await userbots.healthCheck().catch((e) => console.error("healthCheck:", e));
    for (const shop of core.shopsToWarn()) {
      const days = Math.ceil((shop.sub_until - Date.now()) / 86_400_000);
      await bot.api.sendMessage(shop.owner_tg_id,
        `⏳ «${shop.title}» obunasi ${days} kundan keyin tugaydi. Panel → Obuna.`).catch(() => undefined);
      core.db.prepare("UPDATE shops SET last_sub_warn_at = ? WHERE id = ?").run(Date.now(), shop.id);
    }
  }, 5 * 60_000);

  const stop = async () => {
    await bot.stop();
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
