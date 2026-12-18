import { describe, expect, it } from "vitest";
import { tgErrorText } from "../src/userbots.js";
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
});
