import { describe, expect, it } from "vitest";
import { setSettings } from "../src/config.js";
import { decrypt, encrypt, newKey } from "../src/crypto.js";
import { makeStartParam, normalizeCard, parseStartParam, verifyLink } from "../src/links.js";
import { checkInitData, signInitDataForTest } from "../src/auth.js";

describe("havola, shifr, initData", () => {
  it("14: imzolangan havola, summa o'zgartirilsa rad etiladi", () => {
    const p = makeStartParam("sir", "rg7k2", 50_000, "ORD-1042");
    expect(p.length).toBeLessThanOrEqual(64);
    const link = parseStartParam(p)!;
    expect(verifyLink("sir", link)).toBe(true);
    const forged = parseStartParam(p.replace("_50000_", "_5000_"))!;
    expect(verifyLink("sir", forged)).toBe(false);
    expect(verifyLink("boshqa-sir", link)).toBe(false);
  });

  it("18: shifrlangan sessiya ochiladi", () => {
    setSettings({ encryptionKey: newKey() });
    const enc = encrypt("1BVtsOK8Bu...session");
    expect(enc).not.toContain("session");
    expect(decrypt(enc)).toBe("1BVtsOK8Bu...session");
  });

  it("karta raqami Luhn bilan tekshiriladi", () => {
    expect(normalizeCard("4111 1111 1111 1111")).toBe("4111111111111111");
    expect(normalizeCard("4111 1111 1111 1112")).toBeNull();
  });

  it("Mini App initData imzosi tekshiriladi", () => {
    const token = "123:ABC";
    const raw = signInitDataForTest(token, { id: 42, first_name: "Ali" }, Math.floor(Date.now() / 1000));
    expect(checkInitData(raw, token)?.id).toBe(42);
    expect(checkInitData(raw.replace("Ali", "Vali"), token)).toBeNull();
  });
});
