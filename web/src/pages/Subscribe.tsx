import { useEffect, useState } from "react";
import { api, fmtCard, fmtDay, fmtSum, type InvoiceV, type Me, type ShopV } from "../api";
import { CopyField, Err, useAction } from "../ui";

export function Subscribe({ me, shop }: { me: Me; shop: ShopV }) {
  const [months, setMonths] = useState(1);
  const [inv, setInv] = useState<{ invoice: InvoiceV; card: { number: string; holder: string } } | null>(null);
  const [until, setUntil] = useState(shop.subUntil);
  const { busy, error, run } = useAction();

  const create = () => run(async () => setInv(await api("/api/subscribe", { body: { months } })));

  // To'lov kutilayotganda holatni tekshirib turish
  useEffect(() => {
    if (!inv || inv.invoice.status === "paid") return;
    const t = setInterval(async () => {
      const m = await api<Me>("/api/me").catch(() => null);
      if (m?.shop && m.shop.subUntil > until) {
        setUntil(m.shop.subUntil);
        setInv({ ...inv, invoice: { ...inv.invoice, status: "paid" } });
      }
    }, 5000);
    return () => clearInterval(t);
  }, [inv, until]);

  return (
    <>
      <h1>Obuna</h1>
      <div className="card">
        <div className="row"><span>Amal qiladi</span><b>{fmtDay(until)} gacha</b></div>
        <div className="row"><span>Narx</span><span>{fmtSum(me.config.subPrice)} so'm / oy</span></div>
      </div>

      {!inv && (
        <div className="card">
          <label>Muddat</label>
          <div className="row">
            {[1, 3, 6, 12].map((m) => (
              <button key={m} className={months === m ? "" : "ghost"} style={{ flex: 1 }} onClick={() => setMonths(m)}>{m} oy</button>
            ))}
          </div>
          <p className="hint">Jami: {fmtSum(me.config.subPrice * months)} so'm</p>
          <Err msg={error} />
          <button className="full" disabled={busy} onClick={create}>To'lash</button>
        </div>
      )}

      {inv && inv.invoice.status !== "paid" && (
        <div className="card">
          <p className="hint" style={{ marginTop: 0 }}>Aynan shu summani o'tkazing — to'lov avtomatik tasdiqlanadi:</p>
          <div className="big">{fmtSum(inv.invoice.uniqueAmount)} so'm</div>
          <CopyField value={String(inv.invoice.uniqueAmount)} label="Summa" />
          <CopyField value={inv.card.number} label={`Karta · ${inv.card.holder}`} />
          <p className="hint">{fmtCard(inv.card.number)} · 30 daqiqa ichida. Sahifa to'lovni o'zi kutadi.</p>
        </div>
      )}

      {inv?.invoice.status === "paid" && (
        <div className="card center">
          <div className="big ok">✓</div>
          <p>Obuna {fmtDay(until)} gacha uzaytirildi.</p>
        </div>
      )}
    </>
  );
}
