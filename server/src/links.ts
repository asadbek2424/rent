/** Imzolangan to'lov havolasi: t.me/<bot>?start=p_<kod>_<summa>_<ref>_<imzo> */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SIG_LEN = 12;
const REF_RE = /^[A-Za-z0-9-]{1,16}$/;
const PARAM_RE = /^p_([a-z0-9]{5})_(\d{1,9})_([A-Za-z0-9-]{1,16})_([0-9a-f]{12})$/;

export interface PayLink { code: string; amount: number; ref: string; sig: string }

export const validRef = (ref: string) => REF_RE.test(ref);
export const newRef = () => randomBytes(4).toString("hex").toUpperCase();
export const newSecret = () => randomBytes(16).toString("hex");
export const newShopCode = () => {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(5), (b) => abc[b % abc.length]).join("");
};

export function sign(secret: string, code: string, amount: number, ref: string): string {
  return createHmac("sha256", secret).update(`${code}:${amount}:${ref}`).digest("hex").slice(0, SIG_LEN);
}

export function makeStartParam(secret: string, code: string, amount: number, ref: string): string {
  if (!validRef(ref)) throw new Error("ref: 1-16 belgi, faqat A-Z a-z 0-9 va -");
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("summa butun musbat son bo'lishi kerak");
  return `p_${code}_${amount}_${ref}_${sign(secret, code, amount, ref)}`;
}

export const makeLink = (botUsername: string, secret: string, code: string, amount: number, ref: string) =>
  `https://t.me/${botUsername}?start=${makeStartParam(secret, code, amount, ref)}`;

export function parseStartParam(param: string): PayLink | null {
  const m = PARAM_RE.exec(param ?? "");
  if (!m) return null;
  return { code: m[1], amount: Number(m[2]), ref: m[3], sig: m[4] };
}

export function verifyLink(secret: string, l: PayLink): boolean {
  const a = Buffer.from(sign(secret, l.code, l.amount, l.ref));
  const b = Buffer.from(l.sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function luhnOk(n: string): boolean {
  let sum = 0;
  [...n].reverse().forEach((ch, i) => {
    let d = Number(ch);
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  });
  return sum % 10 === 0;
}

export function normalizeCard(raw: string): string | null {
  const n = raw.replace(/\D/g, "");
  return n.length === 16 && luhnOk(n) ? n : null;
}

export const formatCard = (n: string) => n.replace(/(\d{4})(?=\d)/g, "$1 ");
export const fmtSum = (v: number | string) =>
  Math.trunc(Number(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
