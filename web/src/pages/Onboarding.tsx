import { useState } from "react";
import { api, type Me } from "../api";
import { Err, useAction } from "../ui";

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
      <h1>Avto to'lov</h1>
      <div className="card">
        <p style={{ marginTop: 0 }}>
          Mijoz kartangizga pul o'tkazadi → bank boti xabar yuboradi → Avto to'lov uni o'qib,
          buyurtmani <b>avtomatik tasdiqlaydi</b>. Admin qo'lda tekshirishi shart emas.
        </p>
        <p className="hint">
          {me.config.trialDays} kun bepul, keyin oyiga {me.config.subPrice.toLocaleString("ru-RU")} so'm.
          Qo'llab-quvvatlanadi: {me.config.bankBots.map((b) => "@" + b).join(", ")}.
        </p>
      </div>

      <h2>Do'kon ochish</h2>
      <div className="card">
        <label>Do'kon nomi (mijozga ko'rinadi)</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: RentaGift" maxLength={64} />

        <div className="card" style={{ background: "var(--bg2)", marginTop: 14, fontSize: 13, lineHeight: 1.45 }}>
          <b>Shartlar</b>
          <ul style={{ paddingLeft: 18, margin: "6px 0 0" }}>
            <li>Siz ulagan Telegram akkauntdan faqat bank botlarining kirim xabarlari o'qiladi. Boshqa chatlar o'qilmaydi va saqlanmaydi, akkaunt nomidan hech narsa yuborilmaydi.</li>
            <li>Akkaunt sessiyasi va bot tokeni shifrlangan holda saqlanadi. «Uzish» bosilganda sessiyadan chiqiladi va o'chiriladi.</li>
            <li>Shaxsiy akkauntingizni emas, CardXabar/HUMOcard ulangan <b>alohida akkaunt</b> ulashingiz tavsiya etiladi: Telegram userbotlarni cheklashi mumkin.</li>
            <li>Shubhali to'lovlar avtomatik tasdiqlanmaydi — sizga tekshirish uchun yuboriladi.</li>
          </ul>
        </div>
        <label style={{ display: "flex", gap: 10, alignItems: "center", color: "var(--text)", fontSize: 15 }}>
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} style={{ width: 20, height: 20 }} />
          Shartlarni o'qidim va qabul qilaman
        </label>
        <Err msg={error} />
        <button className="full" disabled={busy || title.trim().length < 3 || !terms} onClick={create}>
          Do'kon ochish
        </button>
      </div>
    </>
  );
}
