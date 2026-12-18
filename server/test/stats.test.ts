import { describe, expect, it } from "vitest";
import { notice, pick, setup, T0 } from "./helpers.js";

const DAY = 86_400_000;

describe("statistika va mijozlar", () => {
  it("jami, bugun, kecha va kunlik qatorlar", () => {
    const { core, shop, clock } = setup();
    // Kecha: 1 ta to'lov
    clock.t = T0 - DAY;
    const a = core.createInvoice({ shopId: shop.id, base: 30_000, ref: "Y1", customerTgId: 5, customerName: "Ali", rand: pick(3) });
    expect(core.processNotice(shop.id, "k0", notice(String(a.unique_amount))).result).toBe("matched");
    // Bugun: 2 ta to'lov, 1 ta ochiq hisob, 1 ta muammo
    clock.t = T0;
    const b = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "T1", customerTgId: 5, customerName: "Ali", rand: pick(7) });
    const c = core.createInvoice({ shopId: shop.id, base: 20_000, ref: "T2", customerTgId: 6, customerName: "Vali", rand: pick(9) });
    core.processNotice(shop.id, "k1", notice(String(b.unique_amount)));
    core.processNotice(shop.id, "k2", notice(String(c.unique_amount)));
    core.createInvoice({ shopId: shop.id, base: 10_000, ref: "T3", customerTgId: 7, rand: pick(1) });
    core.processNotice(shop.id, "k3", notice("12 345.50"));

    const s = core.stats(shop.id, 14);
    expect(s.totalPaid).toBe(30_003 + 50_007 + 20_009);
    expect(s.totalCount).toBe(3);
    expect(s.today).toEqual({ sum: 70_016, paid: 2, pending: 1, problems: 1 });
    expect(s.yesterdaySum).toBe(30_003);
    expect(s.daily).toHaveLength(14);
    expect(s.daily.at(-1)!.sum).toBe(70_016);
    expect(s.daily.at(-2)!.sum).toBe(30_003);

    const cs = core.customers(shop.id);
    expect(cs[0]).toMatchObject({ tgId: 5, name: "Ali", paidCount: 2, paidSum: 80_010 });
    expect(cs.find((x) => x.tgId === 7)).toMatchObject({ paidCount: 0, invoiceCount: 1 });
  });

  it("kun chegarasi Toshkent vaqti bo'yicha", () => {
    const { core } = setup();
    // 2026-12-18 19:30 UTC = 19-dekabr 00:30 Toshkent
    const t = Date.UTC(2026, 11, 18, 19, 30);
    expect(new Date(core.dayStart(t)).toISOString()).toBe("2026-12-18T19:00:00.000Z");
  });
});
