import { useState } from "react";
import { ArrowRight, ChevronDown, Gift, Layers, Lock, ShieldCheck, Store, Zap } from "lucide-react";
import { api, fmtSum, type Me } from "../api";
import { BrandMark, Err, useAction } from "../ui";

/** Bank kartasi → Telegram → tasdiq: tizim nima qilishining surati */
function HeroArt() {
  return (
    <svg className="ob-art" viewBox="0 0 160 150" aria-hidden="true">
      <defs>
        <linearGradient id="obCard" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f7fd8" />
          <stop offset="1" stopColor="#123a7a" />
        </linearGradient>
        <linearGradient id="obCardTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5fb0ff" stopOpacity=".55" />
          <stop offset="1" stopColor="#5fb0ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="obOk" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
        <linearGradient id="obTg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4fb6f2" />
          <stop offset="1" stopColor="#1d8ad6" />
        </linearGradient>
        <filter id="obGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      {/* orbita */}
      <ellipse cx="80" cy="84" rx="74" ry="30" fill="none" stroke="var(--accent)" strokeWidth="5" opacity=".35" filter="url(#obGlow)" />
      <ellipse cx="80" cy="84" rx="74" ry="30" fill="none" stroke="var(--accent)" strokeWidth="1.6" opacity=".9" />
      {/* karta: orqa qatlam + old yuz */}
      <g transform="rotate(-12 70 70)">
        <rect x="32" y="26" width="78" height="92" rx="14" fill="#0e2c5c" />
        <rect x="38" y="20" width="78" height="92" rx="14" fill="url(#obCard)" />
        <rect x="38" y="20" width="78" height="92" rx="14" fill="url(#obCardTop)" />
        {/* bank binosi */}
        <g fill="var(--accent)" transform="translate(56 42)">
          <path d="M21 0 42 11H0Z" />
          <rect x="2" y="13" width="38" height="4" rx="1" />
          <rect x="5" y="19" width="5" height="16" rx="1" />
          <rect x="14" y="19" width="5" height="16" rx="1" />
          <rect x="23" y="19" width="5" height="16" rx="1" />
          <rect x="32" y="19" width="5" height="16" rx="1" />
          <rect x="0" y="37" width="42" height="5" rx="1.5" />
        </g>
      </g>
      {/* yashil tasdiq */}
      <circle cx="84" cy="112" r="22" fill="var(--accent)" opacity=".35" filter="url(#obGlow)" />
      <circle cx="84" cy="112" r="19" fill="url(#obOk)" />
      <path d="m75 112 6.5 6.5L94 106" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Telegram qog'oz samolyoti */}
      <circle cx="134" cy="66" r="19" fill="url(#obTg)" />
      <path d="m124.5 65.5 18-7.2c.9-.35 1.7.4 1.4 1.3l-4.6 15.6c-.3 1-1.5 1.3-2.2.6l-4.3-3.6-2.3 2.2c-.3.3-.8.1-.8-.3v-3.6l7.6-7.1-9.6 5.8-3.4-1.1c-.9-.3-.9-1.5.1-1.9Z" fill="#fff" />
      {/* karta → telegram oqimi */}
      <path d="M112 70h0" stroke="var(--accent)" />
      <circle cx="113" cy="68" r="2.4" fill="var(--accent)" />
    </svg>
  );
}

const FEATURES = [
  { icon: <ShieldCheck size={22} />, title: "Faqat bank xabarlarini o'qiydi", text: "Boshqa chatlar o'qilmaydi va saqlanmaydi." },
  { icon: <Lock size={22} />, title: "Xavfsiz ulanish", text: "Akkaunt sessiyasi va bot tokeni shifrlangan holda saqlanadi." },
  { icon: <Layers size={22} />, title: "CardXabar va HUMOcard bilan ishlaydi", text: "Ulangan akkauntga kelgan kirim xabarlaridan summa va kartani o'qiydi." },
  { icon: <Zap size={22} />, title: "Avtomatik tasdiqlash", text: "Pul tushishi bilan buyurtma tasdiqlanadi, mijoz xabar oladi." },
];

export function Onboarding({ me, onDone }: { me: Me; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [terms, setTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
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
          <div className="brand-name">AVTO TO'LOV</div>
        </div>
      </header>

      <section className="glass ob-hero">
        <div className="ob-hero-main">
          <HeroArt />
          <div>
            <h1 className="ob-title">Kartaga tushgan pul — buyurtma <span>avtomatik tasdiqlanadi</span></h1>
            <p className="ob-sub">Mijoz pul o'tkazadi → bank xabari keladi → Avto to'lov uni o'qib, buyurtmani tasdiqlaydi.</p>
          </div>
        </div>
        <div className="ob-offer">
          <div><Zap size={24} color="var(--warn)" fill="color-mix(in srgb, var(--warn) 30%, transparent)" /><b>{me.config.trialDays} kun bepul</b></div>
          <div>
            <Gift size={26} color="var(--accent)" />
            <span><small>Keyin oyiga</small><b>{fmtSum(me.config.subPrice)} so'm</b></span>
          </div>
        </div>
      </section>

      <div className="ob-sec"><Store size={24} /><h2>Do'kon ochish</h2></div>

      <div className="glass panel">
        <div className="field">
          <label htmlFor="nm">Do'kon nomi — mijozga ko'rinadi</label>
          <div className="input-ic">
            <Store size={20} />
            <input id="nm" className="input" value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="Masalan: RentaGift" maxLength={64} autoComplete="organization" />
          </div>
        </div>
      </div>

      <div className="glass panel">
        <div className="list">
          {FEATURES.map((f) => (
            <div className="item ob-feat" key={f.title}>
              <span className="ob-feat-ic">{f.icon}</span>
              <div className="item-main">
                <div className="ob-feat-title">{f.title}</div>
                <div className="hint m0">{f.text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <label className="check ob-check">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
        <span>
          <button type="button" className="ob-terms-link" onClick={(e) => { e.preventDefault(); setShowTerms((v) => !v); }} aria-expanded={showTerms}>
            Shartlarni
          </button>{" "}
          o'qidim va qabul qilaman
        </span>
      </label>

      {showTerms && (
        <div className="glass panel ob-terms">
          <ul>
            <li>Siz ulagan Telegram akkauntdan faqat {me.config.bankBots.map((b) => "@" + b).join(" va ")} botlaridan kelgan kirim xabarlari o'qiladi. Akkaunt nomidan hech narsa yuborilmaydi.</li>
            <li>Akkaunt sessiyasi va bot tokeni shifrlangan holda saqlanadi, 2FA parol saqlanmaydi. «Uzish» yoki «Do'konni o'chirish» bosilsa, sessiyadan chiqiladi va ma'lumot o'chiriladi.</li>
            <li>Shaxsiy emas, bank boti ulangan alohida akkaunt ulashni tavsiya qilamiz: Telegram userbot ishlatgan akkauntlarni cheklashi mumkin.</li>
            <li>Faqat aniq bitta buyurtmaga mos to'lov avtomatik tasdiqlanadi. Shubhali to'lovlar sizga tekshirish uchun yuboriladi.</li>
            <li>{me.config.trialDays} kunlik sinovdan keyin obuna oyiga {fmtSum(me.config.subPrice)} so'm. To'lanmasa, avtomatik tasdiqlash to'xtaydi, ma'lumotlar o'chirilmaydi.</li>
          </ul>
          <button type="button" className="link-btn" onClick={() => setShowTerms(false)}>Yopish <ChevronDown size={16} style={{ transform: "rotate(180deg)" }} /></button>
        </div>
      )}

      <Err msg={error} />
      <button className="btn primary block ob-cta" disabled={busy || title.trim().length < 3 || !terms} onClick={create}>
        <Store size={22} />{busy ? "Ochilmoqda…" : "Do'kon ochish"}<ArrowRight size={22} />
      </button>
      {!busy && (title.trim().length < 3 || !terms) && (
        <p className="hint center" style={{ marginTop: 10 }}>
          {title.trim().length < 3 ? "Do'kon nomini yozing (kamida 3 harf)" : "Davom etish uchun shartlarni qabul qiling"}
        </p>
      )}
    </>
  );
}
