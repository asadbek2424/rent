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
      };
    };
  }
}

export const tg = window.Telegram?.WebApp;

export class ApiError extends Error {}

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
  if (!res.ok) throw new ApiError(data.error ?? `Xato ${res.status}`);
  return data as T;
}

export interface CardV { id: number; number: string; last4: string; holder: string }
export interface ShopV {
  id: number; code: string; title: string; status: string; isOwner: boolean; active: boolean;
  subUntil: number; autoConfirm: boolean; notifyChatId: number | null; customRegex: string | null;
  linkSecret: string | null; botUsername: string | null; hasBotToken: boolean;
  userbotConnected: boolean; userbotOk: boolean; cards: CardV[]; admins: number[]; extraProfit: number;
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
export const fmtDate = (ms: number) =>
  new Date(ms).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const fmtDay = (ms: number) => new Date(ms).toLocaleDateString("uz-UZ");
