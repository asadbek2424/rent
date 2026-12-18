/* Server API bilan ishlash. Har so'rovga Telegram initData qo'shiladi. */

declare global {
  interface Window {
    Telegram?: {
      WebApp: {
        initData: string;
        initDataUnsafe: { start_param?: string; user?: { id: number } };
        ready(): void;
        expand(): void;
        close(): void;
        openTelegramLink(url: string): void;
        showConfirm(msg: string, cb: (ok: boolean) => void): void;
        HapticFeedback?: { notificationOccurred(t: "success" | "error" | "warning"): void };
        colorScheme: "light" | "dark";
        BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
        setHeaderColor?(color: string): void;
        setBackgroundColor?(color: string): void;
      };
    };
  }
}

export const tg = window.Telegram?.WebApp;

export class ApiError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: {
      "x-init-data": tg?.initData ?? "",
      ...(opts.body ? { "content-type": "application/json" } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Xato ${res.status}`, data.code);
  return data as T;
}

export interface CardV { id: number; number: string; last4: string; holder: string }
export interface ShopV {
  id: number; code: string; title: string; status: string; isOwner: boolean; active: boolean;
  subUntil: number; autoConfirm: boolean; notifyChatId: number | null; customRegex: string | null;
  linkSecret: string | null; botUsername: string | null; hasBotToken: boolean;
  userbotConnected: boolean; userbotOk: boolean; accountLabel: string | null; cards: CardV[]; admins: number[]; extraProfit: number;
}
export interface Me {
  user: { id: number; first_name: string };
  isSuperAdmin: boolean;
  shop: ShopV | null;
  config: { botUsername: string; bankBots: string[]; subPrice: number; trialDays: number; minAmount: number; maxAmount: number };
}
export interface InvoiceV {
  id: number; ref: string; kind: string; baseAmount: number; uniqueAmount: number; status: string;
  createdAt: number; expiresAt: number; paidAt: number | null; paidAmount: number | null;
  confirmedBy: string | null; customerName: string;
}
export interface NoticeV {
  id: number; source: string; text: string; amount: string | null; cardLast4: string | null;
  result: string; invoiceId: number | null; createdAt: number;
}

export const fmtSum = (v: number | string) =>
  Math.trunc(Number(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const fmtCard = (n: string) => n.replace(/(\d{4})(?=\d)/g, "$1 ");
const MON = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const pad = (n: number) => String(n).padStart(2, "0");
/** "18 dek, 14:38" — joriy yil bo'lmasa yil ham qo'shiladi */
export const fmtDate = (ms: number) => {
  const d = new Date(ms);
  const y = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MON[d.getMonth()]}${y}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** "18 dek 2026" */
export const fmtDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
};

export interface Stats {
  totalPaid: number;
  totalCount: number;
  today: { sum: number; paid: number; pending: number; problems: number };
  yesterdaySum: number;
  daily: { day: string; sum: number; count: number }[];
  extraProfit: number;
  openProblems: number;
}
export interface Customer { tgId: number; name: string; paidCount: number; paidSum: number; invoiceCount: number; lastAt: number }

export const fmtShort = (v: number) => {
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(".0", "") + " mln";
  if (v >= 10_000) return Math.round(v / 1000) + " ming";
  return fmtSum(v);
};
