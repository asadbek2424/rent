import { useEffect, useState } from "react";
import { api, fmtCard, fmtSum, tg, type InvoiceV } from "../api";
import { CopyField, Err } from "../ui";

interface PayData { shopTitle: string; invoice: InvoiceV; card: { number: string; holder: string } | null }

/** Mijoz sahifasi: noyob summa, karta, taymer, to'lov holati */
export function Pay({ param }: { param: string }) {
  const [data, setData] = useState<PayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    api<PayData>("/api/pay", { body: { param } }).then(setData).catch((e) => setError(e.message));
  }, [param]);

  // Har 4 soniyada holat, har soniyada taymer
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

  if (error) return <><h1>To'lov</h1><Err msg={error} /></>;
  if (!data) return <p className="hint center">Yuklanmoqda…</p>;

  const { invoice, card, shopTitle } = data;
  const left = Math.max(0, invoice.expiresAt - now);
  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");

  if (invoice.status === "paid") {
    return (
      <div className="card center" style={{ marginTop: 40 }}>
        <div className="big ok">✓</div>
        <h1>To'lov qabul qilindi</h1>
        <p className="hint">{shopTitle} · buyurtma {invoice.ref} · {fmtSum(invoice.paidAmount ?? invoice.uniqueAmount)} so'm</p>
        <button className="full" onClick={() => tg?.close()}>Yopish</button>
      </div>
    );
  }

  return (
    <>
      <h1>{shopTitle}</h1>
      <div className="card">
        <div className="hint">Buyurtma <span className="mono">{invoice.ref}</span></div>
        <div className="big" style={{ margin: "8px 0" }}>{fmtSum(invoice.uniqueAmount)} so'm</div>
        <div className="warn" style={{ fontSize: 14 }}>
          Aynan <b>{fmtSum(invoice.uniqueAmount)}</b> so'm o'tkazing — aks holda avtomatik tasdiqlanmaydi.
        </div>
        <CopyField value={String(invoice.uniqueAmount)} label="Summa" />
        {card && <CopyField value={card.number} label={`Karta${card.holder ? " · " + card.holder : ""}`} />}
        {card && <p className="hint mono">{fmtCard(card.number)}</p>}
      </div>
      <div className="card center">
        {invoice.status === "unpaid" && left > 0 ? (
          <>
            <div className="hint">To'lovni kutyapmiz</div>
            <div className="big mono">{mm}:{ss}</div>
            <div className="hint">Pul tushishi bilan sahifa o'zi yangilanadi.</div>
          </>
        ) : (
          <div className="hint">Muddat tugadi. Agar pul o'tkazgan bo'lsangiz, do'kon uni qo'lda tekshiradi.</div>
        )}
      </div>
    </>
  );
}
