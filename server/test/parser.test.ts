import { describe, expect, it } from "vitest";
import { parseNotice, isValidCustomRegex } from "../src/parser.js";

const CARDXABAR = `🟢 Popolnenie scheta
➕ 381 216.00 UZS
💳 ***4625
📍 TOSHKENT SH., ORIENT FINANS KHAT BANKI, UZ
🕓 27.07.26 14:34
💵 381 810.84 UZS`;

// Taxminiy HUMOcard formati - haqiqiy namuna olingach shu yerga qo'shing.
const HUMO = `🎉 Пополнение
➕ 125 000,00 UZS
💳 HUMOCARD *4625
📍 PAYME P2P
🕓 18.12.2026 10:15
💰 1 250 300,00 UZS`;

describe("parser", () => {
  it("CardXabar: summa faqat ➕ qatoridan, qoldiq olinmaydi", () => {
    expect(parseNotice(CARDXABAR)).toEqual({ direction: "in", amount: "381216", last4: "4625" });
  });
  it("test 3: faqat qoldiq qatori - summa yo'q", () => {
    expect(parseNotice("🟢 Popolnenie\n💵 50 037.00 UZS\n💳 ***4625")?.amount).toBeNull();
  });
  it("test 4: chiqim xabari", () => {
    expect(parseNotice("🔴 Spisanie\n➖ 50 037.00 UZS\n💳 ***4625")?.direction).toBe("out");
  });
  it("test 17: HUMOcard formati", () => {
    expect(parseNotice(HUMO)).toEqual({ direction: "in", amount: "125000", last4: "4625" });
  });
  it("kasrli summa saqlanadi", () => {
    expect(parseNotice("➕ 50 037.50 UZS\n💳 ***4625")?.amount).toBe("50037.50");
  });
  it("formatlar: 381216, 381 216,00, so'm", () => {
    expect(parseNotice("Popolnenie\n➕ 381216 so'm\n*4625")?.amount).toBe("381216");
    expect(parseNotice("Popolnenie\n➕ 381 216,00 сум\n*4625")?.amount).toBe("381216");
  });
  it("bank xabari emas", () => {
    expect(parseNotice("Salom, qalaysiz?")).toBeNull();
  });
  it("custom regex", () => {
    const re = "Kirim: (?<amount>[\\d ]+) so'm.*karta (?<last4>\\d{4})";
    expect(isValidCustomRegex(re)).toBeNull();
    expect(parseNotice("Kirim: 70 012 so'm, karta 4625", re)).toEqual({ direction: "in", amount: "70012", last4: "4625" });
    expect(isValidCustomRegex("(\\d+)")).toMatch(/amount/);
  });
});
