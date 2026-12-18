/** Userbot sessiyasi va bot tokenlarni AES-256-GCM bilan shifrlash. */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { settings } from "./config.js";

function key(): Buffer {
  const raw = settings().encryptionKey;
  if (!raw) throw new Error("ENCRYPTION_KEY o'rnatilmagan");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY 32 baytlik base64 bo'lishi kerak");
  return k;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

export function decrypt(token: string): string {
  const [v, iv, tag, body] = token.split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new Error("Shifr formati noto'g'ri");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
}

export const newKey = () => randomBytes(32).toString("base64");
