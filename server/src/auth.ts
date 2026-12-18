/** Telegram Mini App initData tekshiruvi (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app) */
import { createHmac, timingSafeEqual } from "node:crypto";

export interface TgUser { id: number; first_name: string; last_name?: string; username?: string }

const MAX_AGE_SEC = 24 * 3600;

function dataCheckString(params: URLSearchParams): string {
  return [...params.entries()]
    .filter(([k]) => k !== "hash")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
}

function calcHash(botToken: string, dcs: string): string {
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  return createHmac("sha256", secret).update(dcs).digest("hex");
}

export function checkInitData(raw: string, botToken: string, nowSec = Math.floor(Date.now() / 1000)): TgUser | null {
  if (!raw || !botToken) return null;
  const params = new URLSearchParams(raw);
  const hash = params.get("hash");
  if (!hash) return null;
  const expected = calcHash(botToken, dataCheckString(params));
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const authDate = Number(params.get("auth_date"));
  if (!authDate || nowSec - authDate > MAX_AGE_SEC) return null;
  try {
    const user = JSON.parse(params.get("user") ?? "null") as TgUser | null;
    return user && Number.isInteger(user.id) ? user : null;
  } catch {
    return null;
  }
}

/** Faqat testlar va lokal ishlab chiqish uchun */
export function signInitDataForTest(botToken: string, user: TgUser, authDate: number): string {
  const params = new URLSearchParams({ auth_date: String(authDate), user: JSON.stringify(user) });
  params.set("hash", calcHash(botToken, dataCheckString(params)));
  return params.toString();
}
