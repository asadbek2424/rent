import { describe, expect, it } from "vitest";
import { createApi } from "../src/api.js";
import { signInitDataForTest } from "../src/auth.js";
import { setSettings } from "../src/config.js";
import { Core } from "../src/core.js";
import { newKey } from "../src/crypto.js";
import { openDb } from "../src/db.js";
import { parseStartParam } from "../src/links.js";

const TOKEN = "1000:test-token";

async function setup() {
  setSettings({
    botToken: TOKEN, botUsername: "AvtoTolovBot", encryptionKey: newKey(), platformShopCode: "",
    uniqueAmountMax: 99, invoiceTtlMinutes: 30, trialDays: 7, superAdminIds: new Set([1]),
  });
  const core = new Core(openDb(":memory:"));
  const paid: number[] = [];
  const notifier = { paid: async (i: { id: number }) => { paid.push(i.id); }, forgetShopApi: () => {}, toSuper: async () => {} } as any;
  const userbots = { disconnect: async () => {}, stop: async () => {}, cancelLogin: async () => {}, sendCode: async () => {} } as any;
  const app = await createApi(core, userbots, () => notifier);
  const as = (id: number) => ({ "x-init-data": signInitDataForTest(TOKEN, { id, first_name: "U" + id }, Math.floor(Date.now() / 1000)) });
  const call = async (id: number, method: string, url: string, payload?: object) => {
    const r = await app.inject({ method: method as any, url, headers: as(id), payload });
    return { status: r.statusCode, body: r.json() };
  };
  return { core, app, call, paid };
}

describe("Mini App API", () => {
  it("initData'siz so'rov rad etiladi", async () => {
    const { app } = await setup();
    expect((await app.inject({ method: "GET", url: "/api/me" })).statusCode).toBe(401);
  });

  it("do'kon ochish → karta → havola → mijoz hisobi → bank xabari → to'landi", async () => {
    const { core, call } = await setup();
    expect((await call(10, "POST", "/api/shop", { title: "Gul do'koni" })).status).toBe(400); // shartlarsiz
    const shop = (await call(10, "POST", "/api/shop", { title: "Gul do'koni", acceptTerms: true })).body;
    expect(shop.code).toHaveLength(5);

    expect((await call(10, "POST", "/api/shop/cards", { number: "4111 1111 1111 1112" })).status).toBe(400);
    const withCard = (await call(10, "POST", "/api/shop/cards", { number: "4111 1111 1111 1111", holder: "ALI" })).body;
    expect(withCard.cards[0].last4).toBe("1111");
    // Boshqa do'kon xuddi shu kartani ulay olmaydi
    await call(20, "POST", "/api/shop", { title: "Boshqa", acceptTerms: true });
    expect((await call(20, "POST", "/api/shop/cards", { number: "4111111111111111" })).status).toBe(409);

    core.db.prepare("UPDATE shops SET userbot_ok = 1 WHERE id = ?").run(shop.id);
    const { link } = (await call(10, "POST", "/api/links", { amount: 50_000, ref: "ORD-7" })).body;
    const param = link.split("start=")[1];
    expect(parseStartParam(param)?.ref).toBe("ORD-7");

    // Mijoz (id 99) sahifani ochadi; qayta ochsa, o'sha hisob
    const p1 = (await call(99, "POST", "/api/pay", { param })).body;
    const p2 = (await call(99, "POST", "/api/pay", { param })).body;
    expect(p2.invoice.id).toBe(p1.invoice.id);
    expect(p1.card.number).toBe("4111111111111111");

    // Soxta summa bilan havola
    expect((await call(99, "POST", "/api/pay", { param: param.replace("_50000_", "_500_") })).status).toBe(400);

    const amount = p1.invoice.uniqueAmount;
    const r = core.processNotice(shop.id, "k1", `🟢 Popolnenie\n➕ ${amount}.00 UZS\n💳 ***1111\n💵 900 000.00 UZS`);
    expect(r.result).toBe("matched");
    expect((await call(99, "GET", `/api/pay/${p1.invoice.id}`)).body.status).toBe("paid");
    // Boshqa foydalanuvchi mijoz hisobini ko'ra olmaydi
    expect((await call(55, "GET", `/api/pay/${p1.invoice.id}`)).status).toBe(404);
    // To'langan ref qayta ochilsa
    expect((await call(99, "POST", "/api/pay", { param })).body.invoice.status).toBe("paid");
  });

  it("do'kon B, A do'kon xabarlarini ko'ra olmaydi; super-admin bo'lmagan admin paneliga kira olmaydi", async () => {
    const { call } = await setup();
    await call(10, "POST", "/api/shop", { title: "A do'kon", acceptTerms: true });
    expect((await call(30, "GET", "/api/notices")).status).toBe(404);
    expect((await call(10, "GET", "/api/admin/shops")).status).toBe(403);
    expect((await call(1, "GET", "/api/admin/shops")).body.shops).toHaveLength(1);
  });

  it("admin shubhali to'lovni panel orqali qabul qiladi", async () => {
    const { core, call, paid } = await setup();
    const shop = (await call(10, "POST", "/api/shop", { title: "A do'kon", acceptTerms: true })).body;
    await call(10, "POST", "/api/shop/cards", { number: "4111111111111111" });
    await call(10, "PATCH", "/api/shop", { autoConfirm: false });
    await call(10, "POST", "/api/shop/admins", { tgId: 77 });
    const inv = core.createInvoice({ shopId: shop.id, base: 70_000, ref: "X1" });
    const r = core.processNotice(shop.id, "k1", `Popolnenie\n➕ ${inv.unique_amount} UZS\n*1111`);
    expect(r.result).toBe("pending_admin");
    const ok = await call(77, "POST", `/api/notices/${r.noticeId}/accept`, { invoiceId: inv.id });
    expect(ok.body.status).toBe("paid");
    expect(paid).toEqual([inv.id]);
    expect((await call(77, "POST", `/api/notices/${r.noticeId}/accept`, { invoiceId: inv.id })).status).toBe(409);
  });

  it("noto'g'ri regex saqlanmaydi", async () => {
    const { call } = await setup();
    await call(10, "POST", "/api/shop", { title: "A do'kon", acceptTerms: true });
    expect((await call(10, "PATCH", "/api/shop", { customRegex: "(\\d+" })).status).toBe(400);
    expect((await call(10, "PATCH", "/api/shop", { customRegex: "(?<amount>\\d+)" })).body.customRegex).toBe("(?<amount>\\d+)");
  });

  it("/health avtorizatsiyasiz ishlaydi", async () => {
    const { app } = await setup();
    const r = await app.inject({ url: "/health" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ok: true });
  });

  it("kod so'rash soatiga 5 marta bilan cheklangan", async () => {
    const { call } = await setup();
    await call(10, "POST", "/api/shop", { title: "A do'kon", acceptTerms: true });
    for (let i = 0; i < 5; i++) expect((await call(10, "POST", "/api/userbot/send-code", { phone: "+998901234567" })).status).toBe(200);
    const r = await call(10, "POST", "/api/userbot/send-code", { phone: "+998901234567" });
    expect(r.status).toBe(429);
  });
});
