import { useState } from "react";
import { ShieldCheck, Store } from "lucide-react";
import { api, fmtSum, type Me } from "../api";
import { BrandMark, Err, useAction } from "../ui";

export function Onboarding({ me, onDone }: { me: Me; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [terms, setTerms] = useState(false);
  const { busy, error, run } = useAction();

  const create = () => run(async () => {
    await api("/api/shop", { body: { title, acceptTerms: terms } });
    onDone();
  });

  return (
    <>
      <header className="top">
        <div className="brand">
          <BrandMark />
          <div>
            <div className="brand-name">AVTO TO'LOV</div>
            <div className="brand-sub">Avtomatik to'lov tizimi</div>
          </div>
        </div>
      </header>

      <section className="glass hero" style={{ minHeight: 0 }}>
        <div className="hero-value" style={{ fontSize: 26, lineHeight: 1.25, marginTop: 0 }}>
          Kartaga tushgan pul — buyurtma o'zi tasdiqlanadi
        </div>
        <p className="hint" style={{ marginBottom: 0 }}>
          Mijoz pul o'tkazadi, bank boti xabar yuboradi, Avto to'lov uni o'qib buyurtmani tasdiqlaydi.
          {" "}{me.config.trialDays} kun bepul, keyin oyiga {fmtSum(me.config.subPrice)} so'm.
        </p>
      </section>

      <div className="sec-head"><h2>Do'kon ochish</h2></div>
      <div className="glass panel">
        <div className="field">
          <label htmlFor="nm">Do'kon nomi — mijozga ko'rinadi</label>
          <input id="nm" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: RentaGift" maxLength={64} />
        </div>

        <div className="list mt">
          {[
            "Siz ulagan akkauntdan faqat bank botlarining kirim xabarlari o'qiladi. Boshqa chatlar o'qilmaydi, akkaunt nomidan hech narsa yuborilmaydi.",
            "Akkaunt sessiyasi va bot tokeni shifrlangan holda saqlanadi. «Uzish» bosilsa, sessiyadan chiqiladi va o'chiriladi.",
            "CardXabar/HUMOcard ulangan alohida akkaunt ulang: Telegram userbotlarni cheklashi mumkin.",
            "Shubhali to'lovlar avtomatik tasdiqlanmaydi — sizga tekshirish uchun yuboriladi.",
          ].map((t) => (
            <div className="item" key={t} style={{ alignItems: "flex-start" }}>
              <ShieldCheck size={18} color="var(--accent)" style={{ flex: "none", marginTop: 2 }} />
              <span className="hint m0" style={{ color: "var(--text)" }}>{t}</span>
            </div>
          ))}
        </div>

        <label className="check mt">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>Shartlarni o'qidim va qabul qilaman</span>
        </label>
        <Err msg={error} />
        <button className="btn primary block mt" disabled={busy || title.trim().length < 3 || !terms} onClick={create}>
          <Store size={20} />Do'kon ochish
        </button>
      </div>
    </>
  );
}
