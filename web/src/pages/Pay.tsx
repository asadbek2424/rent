import { useEffect, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { api, fmtCard, fmtSum, tg, type InvoiceV } from "../api";
import { BrandMark, CopyField, Err } from "../ui";
import { useTheme } from "../App";

interface PayData { shopTitle: string; invoice: InvoiceV; card: { number: string; holder: string } | null }

/** Mijoz sahifasi: noyob summa, karta, taymer, to'lov holati */
export function Pay({ param }: { param: string }) {
  useTheme();
  const [data, setData] = useState<PayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    api<PayData>("/api/pay", { body: { param } }).then(setData).catch((e) => setError(e.message));
  }, [param]);

  useEffect(() => {
    if (!data || data.invoice.status !== "unpaid") return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      const inv = await api<InvoiceV>(`/api/pay/${data.invoice.id}`).catch(() => null);
      if (inv && inv.status !== data.invoice.status) {
        setData({ ...data, invoice: inv });
        if (inv.status === "paid") tg?.HapticFeedback?.notificationOccurred("success");
      }
    }, 4000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [data]);

  const header = (
    <header className="top">
      <div className="brand">
        <BrandMark />
        <div>
          <div className="brand-name" style={{ fontSize: 19 }}>{data?.shopTitle ?? "To'lov"}</div>
          <div className="brand-sub">Avto to'lov orqali</div>
        </div>
      </div>
    </header>
  );

  if (error) return <>{header}<Err msg={error} /></>;
  if (!data) return <div className="splash">Yuklanmoqda…</div>;

  const { invoice, card } = data;
  const left = Math.max(0, invoice.expiresAt - now);
  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");

  if (invoice.status === "paid") {
    return (
      <>
        {header}
        <div className="glass panel center" style={{ padding: "34px 20px" }}>
          <span className="stat-ic ok" style={{ width: 72, height: 72, margin: "0 auto 14px" }}><Check size={36} strokeWidth={2.6} /></span>
          <div style={{ fontSize: 22, fontWeight: 800 }}>To'lov qabul qilindi</div>
          <p className="hint">Buyurtma {invoice.ref} · {fmtSum(invoice.paidAmount ?? invoice.uniqueAmount)} so'm</p>
          <button className="btn primary block mt" onClick={() => tg?.close()}>Yopish</button>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <section className="glass hero" style={{ minHeight: 0 }}>
        <div className="hero-label">O'tkazish kerak · buyurtma {invoice.ref}</div>
        <div className="hero-value">{fmtSum(invoice.uniqueAmount)}<small>so'm</small></div>
        <div className="hint" style={{ color: "var(--warn)", marginTop: 10, display: "flex", gap: 8, alignItems: "flex-start" }}>
          <TriangleAlert size={18} style={{ flex: "none", marginTop: 1 }} />
          <span>Aynan shu summani o'tkazing — oxirgi raqamlar to'lovingizni aniqlaydi. Boshqa summa avtomatik tasdiqlanmaydi.</span>
        </div>
      </section>

      <div className="glass panel">
        <CopyField value={String(invoice.uniqueAmount)} label="Summa" />
        {card && <CopyField value={card.number} label={`Karta${card.holder ? " · " + card.holder : ""}`} />}
        {card && <p className="hint m0 mt mono">{fmtCard(card.number)}</p>}
      </div>

      <div className="glass panel center">
        {invoice.status === "unpaid" && left > 0 ? (
          <>
            <div className="hint">To'lovni kutyapmiz</div>
            <div className="timer">{mm}:{ss}</div>
            <div className="hint">Pul tushishi bilan sahifa o'zi yangilanadi.</div>
          </>
        ) : (
          <div className="hint">Vaqt tugadi. Pul o'tkazgan bo'lsangiz, do'kon uni qo'lda tekshiradi.</div>
        )}
      </div>
    </>
  );
}
