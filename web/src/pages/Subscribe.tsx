import { useEffect, useState } from "react";
import { Check, Layers } from "lucide-react";
import { api, fmtCard, fmtDay, fmtSum, type InvoiceV, type Me } from "../api";
import type { PageProps } from "../App";
import { CopyField, Err, PageTop, useAction } from "../ui";

export function Subscribe({ me, shop, nav }: PageProps) {
  const [months, setMonths] = useState(1);
  const [inv, setInv] = useState<{ invoice: InvoiceV; card: { number: string; holder: string } } | null>(null);
  const [until, setUntil] = useState(shop.subUntil);
  const [paid, setPaid] = useState(false);
  const { busy, error, run } = useAction();
  const daysLeft = Math.ceil((until - Date.now()) / 86_400_000);

  const create = () => run(async () => setInv(await api("/api/subscribe", { body: { months } })));

  useEffect(() => {
    if (!inv || paid) return;
    const t = setInterval(async () => {
      const m = await api<Me>("/api/me").catch(() => null);
      if (m?.shop && m.shop.subUntil > until) { setUntil(m.shop.subUntil); setPaid(true); }
    }, 5000);
    return () => clearInterval(t);
  }, [inv, paid, until]);

  if (!shop.isOwner) {
    return (<><PageTop title="Obuna" onBack={nav.back} /><div className="glass panel"><p className="hint m0">Obunani faqat do'kon egasi boshqaradi.</p></div></>);
  }

  return (
    <>
      <PageTop title="Obuna" onBack={nav.back} />
      <section className="glass hero" style={{ minHeight: 0 }}>
        <div className="hero-tools">
          {daysLeft > 3 ? <span className="pill"><i />Faol</span> : daysLeft > 0 ? <span className="pill warn"><i />{daysLeft} kun qoldi</span> : <span className="pill bad"><i />Tugagan</span>}
        </div>
        <div className="hero-label">Amal qiladi</div>
        <div className="hero-value" style={{ fontSize: 32 }}>{fmtDay(until)}</div>
        <div className="hero-meta">{fmtSum(me.config.subPrice)} so'm / oy</div>
      </section>

      {paid ? (
        <div className="glass panel center">
          <span className="stat-ic ok" style={{ width: 56, height: 56, margin: "4px auto 10px" }}><Check size={28} /></span>
          <b style={{ fontSize: 18 }}>Obuna uzaytirildi</b>
          <p className="hint">{fmtDay(until)} gacha amal qiladi.</p>
        </div>
      ) : !inv ? (
        <div className="glass panel">
          <div className="field"><label>Muddat</label></div>
          <div className="seg" style={{ marginBottom: 0 }}>
            {[1, 3, 6, 12].map((m) => (
              <button key={m} className={months === m ? "on" : ""} onClick={() => setMonths(m)}>{m} oy</button>
            ))}
          </div>
          <div className="row mt"><span className="hint">Jami</span><b className="amount" style={{ fontSize: 20 }}>{fmtSum(me.config.subPrice * months)} so'm</b></div>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy} onClick={create}><Layers size={20} />To'lash</button>
        </div>
      ) : (
        <div className="glass panel">
          <p className="hint" style={{ marginTop: 0 }}>Aynan shu summani o'tkazing — obuna avtomatik uzayadi:</p>
          <div className="big-amount">{fmtSum(inv.invoice.uniqueAmount)} <span style={{ fontSize: 22 }}>so'm</span></div>
          <CopyField value={String(inv.invoice.uniqueAmount)} label="Summa" />
          <CopyField value={inv.card.number} label={`Karta${inv.card.holder ? " · " + inv.card.holder : ""}`} />
          <p className="hint m0 mt">{fmtCard(inv.card.number)} · 30 daqiqa ichida. Sahifa to'lovni o'zi kutadi.</p>
        </div>
      )}
    </>
  );
}
