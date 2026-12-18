import { useState } from "react";
import { api, fmtDay, fmtSum, type Me, type ShopV } from "../api";
import { CopyField, Err, useAction } from "../ui";
import { Connect } from "./Connect";

export function Home({ me, shop, go, reload }: {
  me: Me; shop: ShopV; go: (t: "settings" | "sub") => void; reload: () => void;
}) {
  const [connecting, setConnecting] = useState(false);
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const steps = [
    { done: shop.cards.length > 0, text: "Karta qo'shish", action: () => go("settings") },
    { done: shop.userbotConnected && shop.userbotOk, text: "Bank xabarlari keladigan akkauntni ulash", action: () => setConnecting(true) },
    { done: shop.hasBotToken, text: "Do'kon botini ulash (ixtiyoriy)", action: () => go("settings"), optional: true },
  ];
  const ready = shop.cards.length > 0 && shop.userbotOk && shop.active;
  const daysLeft = Math.ceil((shop.subUntil - Date.now()) / 86_400_000);

  const makeLink = () => run(async () => {
    const r = await api<{ link: string }>("/api/links", { body: { amount: Number(amount.replace(/\D/g, "")), ref: ref.trim() || undefined } });
    setLink(r.link);
  });

  return (
    <>
      <h1>{shop.title}</h1>

      <div className="card">
        <div className="row">
          <span>Holat</span>
          {ready ? <span className="badge ok">Ishlayapti</span>
            : !shop.active ? <span className="badge bad">{shop.status === "blocked" ? "Bloklangan" : "Obuna tugagan"}</span>
            : <span className="badge warn">Sozlash kerak</span>}
        </div>
        <div className="row">
          <span>Obuna</span>
          <span className={daysLeft <= 3 ? "warn" : "hint"}>
            {fmtDay(shop.subUntil)} gacha {daysLeft > 0 ? `(${daysLeft} kun)` : ""}
          </span>
        </div>
        <div className="row">
          <span>Qo'shimcha so'mlardan foyda</span>
          <span>{fmtSum(shop.extraProfit)} so'm</span>
        </div>
        {shop.isOwner && daysLeft <= 3 && <button className="full" onClick={() => go("sub")}>Obunani uzaytirish</button>}
      </div>

      {shop.isOwner && (
        <>
          <h2>Sozlash</h2>
          {connecting ? (
            <Connect me={me} onCancel={() => setConnecting(false)} onDone={() => { setConnecting(false); reload(); }} />
          ) : (
            <div className="card">
              <ul className="steps">
                {steps.map((s, i) => (
                  <li key={i}>
                    <span className={`dot ${s.done ? "done" : ""}`}>{s.done ? "✓" : i + 1}</span>
                    <span style={{ flex: 1 }}>{s.text}</span>
                    {!s.done && <button className="ghost" onClick={s.action}>Ochish</button>}
                    {s.done && i === 1 && <button className="ghost" onClick={() => setConnecting(true)}>Qayta</button>}
                  </li>
                ))}
              </ul>
              {shop.userbotConnected && !shop.userbotOk && (
                <p className="warn" style={{ marginBottom: 0 }}>Akkaunt bilan aloqa yo'q — qayta ulang.</p>
              )}
            </div>
          )}
        </>
      )}

      <h2>To'lov havolasi</h2>
      <div className="card">
        <p className="hint" style={{ marginTop: 0 }}>
          Havolani mijozga yuboring. U ochganda noyob summa va karta raqamini ko'radi; pul tushishi bilan buyurtma tasdiqlanadi.
        </p>
        <label>Summa, so'm</label>
        <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="50000" />
        <label>Buyurtma raqami (ixtiyoriy)</label>
        <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="ORD-1042" maxLength={16} />
        <Err msg={error} />
        <button className="full" disabled={busy || !amount || !ready} onClick={makeLink}>Havola yaratish</button>
        {!ready && <p className="hint">Havola yaratish uchun avval sozlashni tugating.</p>}
        {link && <CopyField value={link} label="Havola" />}
      </div>
    </>
  );
}
