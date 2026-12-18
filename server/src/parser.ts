/** Bank botlari (CardXabar, HUMOcard) xabarlarini o'qish. Summalar tiyinda emas, so'mda (kasr bilan). */

export const INCOME_WORDS = [
  "popolnenie", "пополнение", "zachislenie", "зачисление", "поступление",
  "to'ldirish", "kirim", "perevod na kartu", "перевод на карту", "credit", "🟢",
];
export const OUTCOME_WORDS = [
  "spisanie", "списание", "oplata", "оплата", "pokupka", "покупка",
  "снятие", "to'lov", "🔴",
];
/** Shu belgilar bor qator - kartadagi qoldiq, to'lov emas. */
export const BALANCE_MARKERS = [
  "💵", "💰", "balans", "баланс", "ostatok", "остаток", "qoldiq", "доступно", "dostupno",
];

export interface ParsedNotice {
  direction: "in" | "out";
  /** So'm. Kasr bo'lishi mumkin: "50037.50" */
  amount: string | null;
  last4: string | null;
}

const AMOUNT_RE = /(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?!\d)/g;
const CARD_RE = /(?:\*+|•+|[xX]{2,})\s?(\d{4})\b/;
const DATE_LIKE = /\d{1,2}[.:/]\d{2}/;
const CURRENCY = /uzs|so'm|сум|sum\b|➕/;

const norm = (s: string) => s.replace(/[‘’ʻʼ`]/g, "'").toLowerCase();

/** "381 216", "00" -> "381216.00" (kasr faqat bo'lsa) */
export function parseAmount(intPart: string, frac?: string): string {
  const digits = intPart.replace(/[ \u00a0\u202f]/g, "").replace(/^0+(?=\d)/, "");
  if (!frac || /^0+$/.test(frac)) return digits;
  return `${digits}.${frac.padEnd(2, "0")}`;
}

function amountInLine(line: string): string | null {
  if (DATE_LIKE.test(line) && !CURRENCY.test(norm(line))) return null;
  const cleaned = line.replace(new RegExp(CARD_RE.source, "g"), " ");
  for (const m of cleaned.matchAll(AMOUNT_RE)) {
    const v = parseAmount(m[1], m[2]);
    if (Number(v) > 0) return v;
  }
  return null;
}

function findCard(text: string): string | null {
  return CARD_RE.exec(text)?.[1] ?? null;
}

/** null = bu bank kirim/chiqim xabari emas */
export function parseNotice(text: string, customRegex?: string | null): ParsedNotice | null {
  if (!text) return null;
  const low = norm(text);

  if (OUTCOME_WORDS.some((w) => low.includes(w))) {
    return { direction: "out", amount: null, last4: findCard(text) };
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const hasPlus = lines.some((l) => l.startsWith("➕") || l.startsWith("+"));
  if (!hasPlus && !INCOME_WORDS.some((w) => low.includes(w))) return null;

  if (customRegex) {
    const m = new RegExp(customRegex, "is").exec(text);
    const raw = m?.groups?.amount;
    if (!raw) return { direction: "in", amount: null, last4: findCard(text) };
    AMOUNT_RE.lastIndex = 0;
    const am = [...raw.matchAll(AMOUNT_RE)][0];
    return {
      direction: "in",
      amount: am ? parseAmount(am[1], am[2]) : null,
      last4: m?.groups?.last4 ?? findCard(text),
    };
  }

  const candidates = lines.filter((l) => !BALANCE_MARKERS.some((b) => norm(l).includes(b)));
  const pick = (pred: (l: string) => boolean) => {
    for (const l of candidates) {
      if (!pred(l)) continue;
      const a = amountInLine(l);
      if (a) return a;
    }
    return null;
  };
  const amount =
    pick((l) => l.startsWith("➕") || l.startsWith("+")) ??
    pick((l) => INCOME_WORDS.some((w) => norm(l).includes(w))) ??
    pick((l) => /uzs|so'm|сум/.test(norm(l)));

  return { direction: "in", amount, last4: findCard(text) };
}

export function isValidCustomRegex(re: string): string | null {
  try {
    new RegExp(re, "is");
  } catch (e) {
    return "Regex xato: " + (e as Error).message;
  }
  if (!re.includes("(?<amount>")) return "Regexda (?<amount>...) guruhi bo'lishi shart";
  return null;
}
