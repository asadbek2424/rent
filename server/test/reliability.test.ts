import { describe, expect, it } from "vitest";
import { maskPhone, tgErrorText } from "../src/userbots.js";
import { notice, pick, setup } from "./helpers.js";

const MIN = 60_000;

describe("haqiqiy ishlatish uchun himoyalar", () => {
  it("eski bank xabari undan keyin yaratilgan hisobni to'lamaydi (qayta o'qish / forward)", () => {
    const { core, shop, clock } = setup();
    const oldMsgAt = clock.t;
    clock.t += 30 * MIN; // xabar kelgandan 30 daqiqa keyin yangi buyurtma
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "NEW", rand: pick(37) });
    const r = core.processNotice(shop.id, "old", notice("50 037.00"), "userbot", oldMsgAt);
    expect(r.result).toBe("unmatched");
    expect(core.getInvoice(inv.id)!.status).toBe("unpaid");
  });

  it("server o'chiq paytida kelgan xabar keyin o'qilsa ham to'g'ri hisobni to'laydi", () => {
    const { core, shop, clock } = setup();
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    const msgAt = clock.t + 5 * MIN;
    clock.t += 12 * MIN; // server qayta yongach o'qildi
    expect(core.processNotice(shop.id, "late-read", notice("50 037.00"), "userbot", msgAt).result).toBe("matched");
    expect(core.getInvoice(inv.id)!.status).toBe("paid");
  });

  it("muddati o'tgan hisoblar qaytariladi va yopiladi", () => {
    const { core, shop, clock } = setup();
    const a = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", customerTgId: 9, rand: pick(1) });
    core.createInvoice({ shopId: shop.id, base: 60_000, ref: "A2", rand: pick(2) });
    clock.t += 31 * MIN;
    const expired = core.expireStaleReturning();
    expect(expired.map((i) => i.id)).toContain(a.id);
    expect(expired).toHaveLength(2);
    expect(core.getInvoice(a.id)!.status).toBe("expired");
    expect(core.expireStaleReturning()).toHaveLength(0);
  });

  it("Telegram xatolari tushunarli matnga aylanadi", () => {
    expect(tgErrorText({ errorMessage: "PHONE_CODE_INVALID" })).toBe("Kod noto'g'ri.");
    expect(tgErrorText({ errorMessage: "FLOOD_WAIT_300" })).toMatch(/5 daqiqadan/);
    expect(tgErrorText({ seconds: 30 })).toMatch(/1 daqiqadan/);
  });

  it("akkaunt boshqa do'konda bo'lsa — yangi egasiga ko'chadi, eskisidan uziladi", () => {
    const { core, shop } = setup();
    const other = core.createShop(222, "Eski do'kon");
    core.claimAccount(other.id, 5555, "enc-old", "Ali · @ali");
    expect(core.getShop(other.id)!.tg_account_id).toBe(5555);

    const moved = core.claimAccount(shop.id, 5555, "enc-new", "Ali · @ali");
    expect(moved.map((m) => m.title)).toEqual(["Eski do'kon"]);
    const a = core.getShop(shop.id)!, b = core.getShop(other.id)!;
    expect([a.tg_account_id, a.session_enc, a.account_label]).toEqual([5555, "enc-new", "Ali · @ali"]);
    expect([b.tg_account_id, b.session_enc, b.userbot_ok]).toEqual([null, null, 0]);
    // O'z do'koniga qayta ulash — hech kim uzilmaydi
    expect(core.claimAccount(shop.id, 5555, "enc-3", "Ali")).toEqual([]);
  });

  it("do'kon ochish ikki marta bosilsa ham bitta do'kon", () => {
    const { core } = setup();
    const a = core.createShop(333, "Bir");
    const b = core.createShop(333, "Ikki");
    expect(b.id).toBe(a.id);
    expect(() => core.db.prepare("INSERT INTO shops (code, title, owner_tg_id, created_at, sub_until, link_secret) VALUES ('zzzzz','x',333,0,0,'s')").run())
      .toThrow(/UNIQUE/);
  });

  it("telefon raqami yashiriladi", () => {
    expect(maskPhone("998901234567")).toBe("+998 ** *** 45 67");
    expect(maskPhone(null)).toBe("");
  });
});
