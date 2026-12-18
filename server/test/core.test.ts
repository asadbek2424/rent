import { describe, expect, it } from "vitest";
import { TooManyInvoices } from "../src/core.js";
import { notice, pick, setup } from "./helpers.js";

const MIN = 60_000;

describe("moslashtirish (TZ 13-bo'lim)", () => {
  it("1: aniq summa -> tasdiq, foyda +37", () => {
    const { core, shop } = setup();
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(inv.unique_amount).toBe(50_037);
    const r = core.processNotice(shop.id, "k1", notice("50 037.00"));
    expect(r.result).toBe("matched");
    const paid = core.getInvoice(inv.id)!;
    expect(paid.status).toBe("paid");
    expect(paid.paid_amount).toBe(50_037);
    expect(paid.confirmed_by).toBe("auto");
    expect(core.extraProfit(shop.id)).toBe(37);
  });

  it("2: dublikat xabar ikkinchi marta tasdiqlamaydi", () => {
    const { core, shop } = setup();
    core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", notice("50 037.00")).result).toBe("matched");
    expect(core.processNotice(shop.id, "k1", notice("50 037.00")).result).toBe("duplicate");
  });

  it("3: faqat qoldiq qatori -> ignored", () => {
    const { core, shop } = setup();
    core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", "🟢 Popolnenie\n💵 50 037.00 UZS\n💳 ***4625").result).toBe("ignored");
  });

  it("4: chiqim -> ignored", () => {
    const { core, shop } = setup();
    core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", "🔴 Spisanie\n➖ 50 037.00 UZS\n💳 ***4625").result).toBe("ignored");
  });

  it("5: boshqa karta -> ignored", () => {
    const { core, shop } = setup();
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", notice("50 037.00", "1111")).result).toBe("ignored");
    expect(core.getInvoice(inv.id)!.status).toBe("unpaid");
  });

  it("6: ikki hisob bir xil summada -> ambiguous", () => {
    const { core, shop } = setup();
    const a = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    const b = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A2", rand: pick(1) });
    // Mijoz qo'shimchasiz 50 000 yubordi - ikkala hisob ham mos
    const r = core.processNotice(shop.id, "k1", notice("50 000.00"));
    expect(r.result).toBe("ambiguous");
    expect(r.invoiceIds.sort()).toEqual([a.id, b.id].sort());
    expect(core.getInvoice(a.id)!.status).toBe("unpaid");
  });

  it("7: yaxlit summa, yagona hisob -> tasdiq, paid_amount = kelgan", () => {
    const { core, shop } = setup();
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", notice("50 000.00")).result).toBe("matched");
    expect(core.getInvoice(inv.id)!.paid_amount).toBe(50_000);
  });

  it("8: muddati o'tgan hisob -> late, admin qabul qiladi", () => {
    const { core, shop, clock } = setup();
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    clock.t += 60 * MIN; // 30 daqiqa oldin muddati tugagan
    core.expireStale();
    const r = core.processNotice(shop.id, "k1", notice("50 037.00"));
    expect(r.result).toBe("late");
    expect(core.adminAccept(r.noticeId!, inv.id, 111).ok).toBe(true);
    expect(core.getInvoice(inv.id)!.confirmed_by).toBe("admin:111");
  });

  it("9: avto-tasdiq o'chiq -> pending_admin", () => {
    const { core, shop } = setup({ auto: false });
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    const r = core.processNotice(shop.id, "k1", notice("50 037.00"));
    expect(r.result).toBe("pending_admin");
    expect(core.getInvoice(inv.id)!.status).toBe("unpaid");
  });

  it("10: ikki xabar bitta hisob uchun -> faqat bittasi tasdiqlaydi", async () => {
    const { core, shop } = setup();
    core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    const results = await Promise.all([
      Promise.resolve().then(() => core.processNotice(shop.id, "k1", notice("50 037.00"))),
      Promise.resolve().then(() => core.processNotice(shop.id, "k2", notice("50 037.00"))),
    ]);
    expect(results.filter((r) => r.result === "matched")).toHaveLength(1);
  });

  it("10b: ikki admin bir vaqtda bosadi -> bittasi o'tadi", () => {
    const { core, shop } = setup({ auto: false });
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    const r = core.processNotice(shop.id, "k1", notice("50 037.00"));
    const a = core.adminAccept(r.noticeId!, inv.id, 111);
    const b = core.adminAccept(r.noticeId!, inv.id, 222);
    expect([a.ok, b.ok]).toEqual([true, false]);
  });

  it("11: kasrli summa -> unmatched", () => {
    const { core, shop } = setup();
    core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", notice("50 037.50")).result).toBe("unmatched");
  });

  it("12: boshqa do'kon hisobiga tegmaydi", () => {
    const { core, shop } = setup();
    const other = core.createShop(222, "B do'kon");
    core.db.prepare("INSERT INTO cards (shop_id, number, last4) VALUES (?, ?, ?)").run(other.id, "8600000000001111", "1111");
    const invB = core.createInvoice({ shopId: other.id, base: 50_000, ref: "B1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", notice("50 037.00")).result).toBe("unmatched");
    expect(core.getInvoice(invB.id)!.status).toBe("unpaid");
  });

  it("13: obunasi tugagan do'kon -> sub_expired", () => {
    const { core, shop, clock } = setup();
    clock.t += 8 * 86_400_000;
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    expect(core.processNotice(shop.id, "k1", notice("50 037.00")).result).toBe("sub_expired");
    expect(core.getInvoice(inv.id)!.status).toBe("unpaid");
  });

  it("15: 99 ta ochiq hisobdan keyin takroriy summa berilmaydi", () => {
    const { core, shop } = setup();
    const amounts = new Set<number>();
    for (let i = 0; i < 99; i++) amounts.add(core.createInvoice({ shopId: shop.id, base: 50_000, ref: `R${i}` }).unique_amount);
    expect(amounts.size).toBe(99);
    expect(() => core.createInvoice({ shopId: shop.id, base: 50_000, ref: "R99" })).toThrow(TooManyInvoices);
  });

  it("15b: noyob summa boshqa narxdagi hisob bilan ham to'qnashmaydi", () => {
    const { core, shop } = setup();
    const a = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A", rand: pick(37) }); // 50 037
    const b = core.createInvoice({ shopId: shop.id, base: 50_010, ref: "B", rand: pick(27) }); // 50 037 band -> boshqasi
    expect(b.unique_amount).not.toBe(a.unique_amount);
  });

  it("16: obuna hisobi to'lansa, to'lovchi do'kon muddati 30 kunga uzayadi", () => {
    const { core, shop, clock } = setup();
    const platform = core.createShop(999, "Platforma");
    core.db.prepare("UPDATE shops SET code = 'plat1' WHERE id = ?").run(platform.id);
    core.db.prepare("INSERT INTO cards (shop_id, number, last4) VALUES (?, ?, ?)").run(platform.id, "8600000000009999", "9999");
    const before = core.getShop(shop.id)!.sub_until;
    core.createInvoice({ shopId: platform.id, base: 50_000, ref: "SUB-1", kind: "sub", payerShopId: shop.id, subMonths: 1, rand: pick(5) });
    clock.t += MIN;
    expect(core.processNotice(platform.id, "p1", notice("50 005.00", "9999")).result).toBe("matched");
    expect(core.getShop(shop.id)!.sub_until).toBe(before + 30 * 86_400_000);
  });

  it("admin rad etsa, keyin qabul qilib bo'lmaydi", () => {
    const { core, shop } = setup({ auto: false });
    const inv = core.createInvoice({ shopId: shop.id, base: 50_000, ref: "A1", rand: pick(37) });
    const r = core.processNotice(shop.id, "k1", notice("50 037.00"));
    expect(core.adminReject(r.noticeId!)).toBe(true);
    expect(core.adminAccept(r.noticeId!, inv.id, 111).ok).toBe(false);
  });
});
