import { useState } from "react";
import { Link2, Send, Trash2 } from "lucide-react";
import { api, fmtSum, tg } from "../api";
import type { PageProps } from "../App";
import { CopyField, Empty, Err, PageTop, Panel, useAction } from "../ui";

interface SavedLink { link: string; ref: string; amount: number; at: number }

/** Yaratilgan havolalar faqat shu qurilmada eslab qolinadi (serverda saqlanmaydi). */
function loadSaved(shopId: number): SavedLink[] {
  try { return JSON.parse(localStorage.getItem(`avto-links-${shopId}`) ?? "[]"); } catch { return []; }
}
function storeSaved(shopId: number, list: SavedLink[]) {
  try { localStorage.setItem(`avto-links-${shopId}`, JSON.stringify(list.slice(0, 30))); } catch { /* storage yo'q */ }
}

export function Links({ me, shop, nav }: PageProps) {
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [created, setCreated] = useState<SavedLink | null>(null);
  const [saved, setSaved] = useState<SavedLink[]>(() => loadSaved(shop.id));
  const { busy, error, run } = useAction();
  const ready = shop.cards.length > 0 && shop.userbotOk && shop.active;
  const num = Number(amount.replace(/\D/g, ""));

  const create = () => run(async () => {
    const r = await api<{ link: string; ref: string; amount: number }>("/api/links", { body: { amount: num, ref: ref.trim() || undefined } });
    const item = { ...r, at: Date.now() };
    const next = [item, ...saved.filter((s) => s.link !== r.link)];
    setCreated(item);
    setSaved(next);
    storeSaved(shop.id, next);
    setAmount("");
    setRef("");
    tg?.HapticFeedback?.notificationOccurred("success");
  });

  const share = (l: SavedLink) => {
    const text = `${shop.title}: ${fmtSum(l.amount)} so'm to'lov (${l.ref})`;
    const url = `https://t.me/share/url?url=${encodeURIComponent(l.link)}&text=${encodeURIComponent(text)}`;
    if (tg) tg.openTelegramLink(url); else window.open(url, "_blank");
  };

  const remove = (l: SavedLink) => {
    const next = saved.filter((s) => s.link !== l.link);
    setSaved(next);
    storeSaved(shop.id, next);
  };

  return (
    <>
      <PageTop title="Havolalar" onBack={nav.back} />

      <Panel>
        {!ready && (
          <div className="err" style={{ marginTop: 0 }}>
            Havola yaratish uchun avval karta qo'shing va akkauntni ulang.{" "}
            <button className="link-btn" style={{ color: "inherit", textDecoration: "underline" }} onClick={() => nav.go(shop.cards.length ? "security" : "settings")}>Sozlash</button>
          </div>
        )}
        <div className="field">
          <label htmlFor="amt">Summa, so'm</label>
          <input id="amt" className="input mono" inputMode="numeric" placeholder="50 000" style={{ fontSize: 22, fontWeight: 700 }}
            value={amount ? fmtSum(num) : ""} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="ref">Buyurtma raqami — ixtiyoriy</label>
          <input id="ref" className="input" placeholder="ORD-1042" maxLength={16} value={ref} onChange={(e) => setRef(e.target.value)} />
        </div>
        <p className="hint" style={{ marginBottom: 0 }}>
          Mijoz havolani ochganda summaga 1–99 so'm qo'shilgan noyob summani ko'radi. Pul tushishi bilan buyurtma tasdiqlanadi. Eng kami {fmtSum(me.config.minAmount)} so'm.
        </p>
        <Err msg={error} />
        <button className="btn primary block mt" disabled={busy || !ready || num < me.config.minAmount} onClick={create}>
          <Link2 size={20} />Havola yaratish
        </button>
      </Panel>

      {created && (
        <Panel title="Tayyor">
          <div className="row"><span className="hint">{created.ref}</span><b className="amount">{fmtSum(created.amount)} so'm</b></div>
          <CopyField value={created.link} />
          <button className="btn block mt" onClick={() => share(created)}><Send size={18} />Telegram orqali yuborish</button>
        </Panel>
      )}

      <Panel title="So'nggi havolalar">
        {!saved.length ? (
          <Empty icon={<Link2 size={28} />} title="Hali havola yo'q" text="Yaratgan havolalaringiz shu qurilmada saqlanadi." />
        ) : (
          <div className="list">
            {saved.map((l) => (
              <div className="item" key={l.link}>
                <span className="item-ic"><Link2 size={18} /></span>
                <div className="item-main">
                  <div className="item-title">{fmtSum(l.amount)} so'm</div>
                  <div className="item-sub">{l.ref}</div>
                </div>
                <button className="icon-btn sm" onClick={() => share(l)} aria-label="Yuborish"><Send size={17} /></button>
                <button className="icon-btn sm" onClick={() => remove(l)} aria-label="Ro'yxatdan olib tashlash"><Trash2 size={17} /></button>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
