import { useState, type ReactNode } from "react";
import { tg } from "./api";

export function Err({ msg }: { msg: string | null }) {
  return msg ? <div className="err">{msg}</div> : null;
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
    <>
      {label && <label>{label}</label>}
      <div className="copy">
        <input readOnly value={value} onFocus={(e) => e.target.select()} className="mono" />
        <button className="ghost" onClick={copy}>{done ? "✓" : "Nusxa"}</button>
      </div>
    </>
  );
}

export function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch" style={{ margin: 0 }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span />
    </label>
  );
}

/** Tugma bosilganda async amal: loading + xato */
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

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2>{title}</h2>
      <div className="card">{children}</div>
    </>
  );
}

const RESULT_LABELS: Record<string, [string, string]> = {
  matched: ["Avto-tasdiq", "ok"],
  accepted: ["Admin tasdiqladi", "ok"],
  rejected: ["Rad etildi", "bad"],
  ambiguous: ["Bir nechta mos", "warn"],
  pending_admin: ["Tasdiq kutyapti", "warn"],
  late: ["Kech keldi", "warn"],
  already_paid: ["Ikkinchi to'lov", "warn"],
  unmatched: ["Mos emas", "warn"],
  no_card: ["Karta yo'q", "warn"],
  ignored: ["E'tiborsiz", ""],
  sub_expired: ["Obuna tugagan", "bad"],
  processing: ["...", ""],
};
export const resultBadge = (r: string) => {
  const [t, c] = RESULT_LABELS[r] ?? [r, ""];
  return <span className={`badge ${c}`}>{t}</span>;
};

const INV_LABELS: Record<string, [string, string]> = {
  paid: ["To'langan", "ok"], unpaid: ["Kutilmoqda", "warn"], expired: ["Muddati o'tgan", ""],
};
export const invoiceBadge = (s: string) => {
  const [t, c] = INV_LABELS[s] ?? [s, ""];
  return <span className={`badge ${c}`}>{t}</span>;
};
