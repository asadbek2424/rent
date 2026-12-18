import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Copy } from "lucide-react";
import { tg } from "./api";

export function Err({ msg }: { msg: string | null }) {
  return msg ? <div className="err" role="alert">{msg}</div> : null;
}

/** Brend belgisi: ikki qarama-qarshi yarim halqa — "S" shaklidagi to'lov oqimi */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="bm" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      <path d="M34 6H20a10 10 0 0 0-6.7 17.4l5.4 4.9L28 18.6l-4.6-4.2H34a4 4 0 0 0 0-8.4Z" fill="url(#bm)" />
      <path d="M14 42h14a10 10 0 0 0 6.7-17.4l-5.4-4.9L20 29.4l4.6 4.2H14a4 4 0 0 0 0 8.4Z" fill="url(#bm)" opacity=".85" />
    </svg>
  );
}

export function PageTop({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return (
    <div className="page-top">
      <button className="icon-btn sm" onClick={onBack} aria-label="Orqaga"><ArrowLeft size={20} /></button>
      <h1>{title}</h1>
      {right}
    </div>
  );
}

export function CopyField({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const el = document.createElement("textarea");
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    tg?.HapticFeedback?.notificationOccurred("success");
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <div className="field">
      {label && <label>{label}</label>}
      <div className="copy">
        <input readOnly value={value} onFocus={(e) => e.target.select()} className="input mono" aria-label={label} />
        <button className="btn sm" onClick={copy} aria-label="Nusxa olish" style={{ minHeight: 50 }}>
          {done ? <Check size={18} /> : <Copy size={18} />}
        </button>
      </div>
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className="switch">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span />
    </span>
  );
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError((e as Error).message);
      tg?.HapticFeedback?.notificationOccurred("error");
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

export function Panel({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <>
      {title && (
        <div className="sec-head">
          <h2 style={{ fontSize: 16 }}>{title}</h2>
          {action}
        </div>
      )}
      <div className="glass panel">{children}</div>
    </>
  );
}

export function Empty({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <b>{title}</b>
      {text && <div>{text}</div>}
      {children && <div className="mt">{children}</div>}
    </div>
  );
}

/** Silliq chiziqli grafik (Catmull-Rom → Bezier) */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const w = 300, h = 100, pad = 8;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [
    (i / Math.max(values.length - 1, 1)) * w,
    h - pad - (v / max) * (h - pad * 2.4),
  ]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="spf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity=".28" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sps" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset=".35" stopColor="var(--accent)" stopOpacity=".9" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
        <filter id="spg" x="-10%" y="-40%" width="120%" height="180%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill="url(#spf)" />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="5" opacity=".45" filter="url(#spg)" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke="url(#sps)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="bars" aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} className={i === values.length - 1 ? "now" : ""} style={{ height: `${Math.max(14, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

const RESULT: Record<string, [string, "" | "warn" | "bad" | "muted"]> = {
  matched: ["Avto-tasdiq", ""],
  accepted: ["Qo'lda tasdiqlandi", ""],
  rejected: ["Rad etildi", "bad"],
  ambiguous: ["Bir nechta mos", "warn"],
  pending_admin: ["Tasdiq kutyapti", "warn"],
  late: ["Kech keldi", "warn"],
  already_paid: ["Ikkinchi to'lov", "warn"],
  unmatched: ["Mos hisob yo'q", "warn"],
  no_card: ["Karta topilmadi", "warn"],
  ignored: ["Hisobga olinmadi", "muted"],
  sub_expired: ["Obuna tugagan", "bad"],
  duplicate: ["Takroriy", "muted"],
  processing: ["Ishlanmoqda", "muted"],
};
export const resultPill = (r: string) => {
  const [t, c] = RESULT[r] ?? [r, "muted"];
  return <span className={`pill ${c}`}>{t}</span>;
};

const INV: Record<string, [string, "" | "warn" | "muted"]> = {
  paid: ["To'landi", ""], unpaid: ["Kutilmoqda", "warn"], expired: ["Muddati o'tdi", "muted"],
};
export const invoicePill = (s: string) => {
  const [t, c] = INV[s] ?? [s, "muted"];
  return <span className={`pill ${c}`}>{t}</span>;
};

export function confirmAsk(msg: string, fn: () => void) {
  if (tg?.showConfirm) tg.showConfirm(msg, (ok) => ok && fn());
  else if (window.confirm(msg)) fn();
}

/** Jonli yangilanish: har `ms` da va ilova qayta ochilganda fn chaqiriladi */
export function useLive(fn: () => void, ms = 15_000) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") ref.current(); };
    const t = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [ms]);
}
