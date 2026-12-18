import { useState } from "react";
import { ArrowRight, ChevronDown, Gift, Layers, Lock, ShieldCheck, Store, Zap } from "lucide-react";
import { api, fmtSum, type Me } from "../api";
import { BrandMark, Err, useAction } from "../ui";

/** Kartalar ustidagi neon nur chizig'i */
function Streak({ className }: { className: string }) {
  return (
    <svg className={`streak ${className}`} viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`sg-${className}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset=".55" stopColor="var(--accent)" stopOpacity=".55" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
        <filter id={`sb-${className}`} x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>
      <path d="M-10 118C110 104 220 70 300 34 340 16 372 6 410-4" fill="none" stroke={`url(#sg-${className})`} strokeWidth="10" filter={`url(#sb-${className})`} />
      <path d="M-10 118C110 104 220 70 300 34 340 16 372 6 410-4" fill="none" stroke={`url(#sg-${className})`} strokeWidth="1.6" />
      <path d="M60 120C160 102 250 78 330 40 360 26 384 18 410 12" fill="none" stroke={`url(#sg-${className})`} strokeWidth="1" opacity=".6" />
    </svg>
  );
}

/** Bank kartasi → Telegram → tasdiq */
function HeroArt() {
  return (
    <svg className="ob-art" viewBox="0 0 160 150" aria-hidden="true">
      <defs>
        <linearGradient id="obCard" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b8fe8" />
          <stop offset="1" stopColor="#123a7a" />
        </linearGradient>
        <linearGradient id="obCardTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8cc8ff" stopOpacity=".55" />
          <stop offset=".5" stopColor="#5fb0ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="obOk" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
        <linearGradient id="obTg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4fb6f2" />
          <stop offset="1" stopColor="#1d8ad6" />
        </linearGradient>
        <filter id="obGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" /></filter>
        <radialGradient id="obHalo"><stop offset="0" stopColor="var(--accent)" stopOpacity=".35" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="80" cy="82" rx="80" ry="60" fill="url(#obHalo)" />
      <ellipse cx="80" cy="86" rx="74" ry="28" fill="none" stroke="var(--accent)" strokeWidth="6" opacity=".35" filter="url(#obGlow)" />
      <ellipse cx="80" cy="86" rx="74" ry="28" fill="none" stroke="var(--accent)" strokeWidth="1.6" />
      <ellipse cx="80" cy="90" rx="62" ry="22" fill="none" stroke="var(--accent)" strokeWidth="1" opacity=".5" />
      <g transform="rotate(-12 70 70)">
        <rect x="32" y="26" width="78" height="92" rx="14" fill="#0e2c5c" />
        <rect x="38" y="20" width="78" height="92" rx="14" fill="url(#obCard)" stroke="#7cc0ff" strokeOpacity=".5" />
        <rect x="38" y="20" width="78" height="92" rx="14" fill="url(#obCardTop)" />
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
      <circle cx="84" cy="112" r="24" fill="var(--accent)" opacity=".4" filter="url(#obGlow)" />
      <circle cx="84" cy="112" r="19" fill="url(#obOk)" />
      <path d="m75 112 6.5 6.5L94 106" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="134" cy="66" r="19" fill="url(#obTg)" />
      <path d="m124.5 65.5 18-7.2c.9-.35 1.7.4 1.4 1.3l-4.6 15.6c-.3 1-1.5 1.3-2.2.6l-4.3-3.6-2.3 2.2c-.3.3-.8.1-.8-.3v-3.6l7.6-7.1-9.6 5.8-3.4-1.1c-.9-.3-.9-1.5.1-1.9Z" fill="#fff" />
    </svg>
  );
}

const FEATURES = [
  { icon: <ShieldCheck size={20} />, title: "Faqat bank xabarlarini o'qiydi" },
  { icon: <Lock size={20} />, title: "Sessiya shifrlangan" },
  { icon: <Layers size={20} />, title: "CardXabar va HUMOcard" },
  { icon: <Zap size={20} />, title: "Darhol avto-tasdiq" },
];

export function Onboarding({ me, onDone }: { me: Me; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [terms, setTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const { busy, error, run } = useAction();
  const nameOk = title.trim().length >= 3;

  const create = () => run(async () => {
    await api("/api/shop", { body: { title, acceptTerms: terms } });
    onDone();
  });

  return (
    <div className="ob">
      <svg className="ob-bg" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="obBgG" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
            <stop offset=".5" stopColor="var(--accent)" stopOpacity=".5" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".1" />
          </linearGradient>
          <filter id="obBgB"><feGaussianBlur stdDeviation="6" /></filter>
        </defs>
        <path d="M-20 290C80 240 160 200 250 190S360 150 420 90" fill="none" stroke="url(#obBgG)" strokeWidth="14" filter="url(#obBgB)" />
        <path d="M-20 290C80 240 160 200 250 190S360 150 420 90" fill="none" stroke="url(#obBgG)" strokeWidth="2" />
        <path d="M40 300C130 260 220 236 300 214S390 170 420 140" fill="none" stroke="url(#obBgG)" strokeWidth="1.2" opacity=".6" />
      </svg>

      <header className="neon ob-head">
        <Streak className="s-head" />
        <BrandMark />
        <div>
          <div className="ob-brand">AVTO TO'LOV</div>
          <div className="ob-brand-sub">Avtomatik to'lov tizimi</div>
        </div>
      </header>

      <section className="neon glow ob-hero">
        <Streak className="s-hero-l" />
        <Streak className="s-hero-r" />
        <div className="ob-hero-main">
          <HeroArt />
          <div>
            <h1 className="ob-title">Kartaga tushgan pul — buyurtma <span>avtomatik tasdiqlanadi</span></h1>
            <p className="ob-sub">Mijoz pul o'tkazadi → bank xabari keladi → Avto to'lov uni o'qib, buyurtmani tasdiqlaydi.</p>
          </div>
        </div>
        <div className="neon glow ob-offer">
          <div><Zap size={20} color="#f5c542" fill="rgba(245,197,66,.25)" /><b>{me.config.trialDays} kun bepul</b></div>
          <i aria-hidden="true" />
          <div><Gift size={20} color="var(--accent)" /><span>Keyin <b>{fmtSum(me.config.subPrice)}</b> so'm/oy</span></div>
        </div>
      </section>

      <div className="neon glow ob-form">
        <label htmlFor="nm" className="ob-label"><Store size={22} />Do'kon nomi</label>
        <div className="ob-input">
          <Store size={20} />
          <input id="nm" className="input" value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder="Masalan: RentaGift" maxLength={64} autoComplete="organization" />
        </div>
      </div>

      <div className="ob-feats">
        {FEATURES.map((f) => (
          <div className="neon ob-feat" key={f.title}>
            <span className="ob-feat-ic">{f.icon}</span>
            <span>{f.title}</span>
          </div>
        ))}
      </div>

      <label className="neon ob-check">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
        <span>
          <button type="button" className="ob-terms-link" onClick={(e) => { e.preventDefault(); setShowTerms((v) => !v); }} aria-expanded={showTerms}>
            Shartlarni
          </button>{" "}
          o'qidim va qabul qilaman
        </span>
      </label>

      {showTerms && (
        <div className="neon ob-terms">
          <ul>
            <li>Siz ulagan Telegram akkauntdan faqat {me.config.bankBots.map((b) => "@" + b).join(" va ")} botlaridan kelgan kirim xabarlari o'qiladi. Boshqa chatlar o'qilmaydi va saqlanmaydi, akkaunt nomidan hech narsa yuborilmaydi.</li>
            <li>Akkaunt sessiyasi va bot tokeni shifrlangan holda saqlanadi, 2FA parol saqlanmaydi. «Uzish» yoki «Do'konni o'chirish» bosilsa, sessiyadan chiqiladi va ma'lumot o'chiriladi.</li>
            <li>Shaxsiy emas, bank boti ulangan alohida akkaunt ulashni tavsiya qilamiz: Telegram userbot ishlatgan akkauntlarni cheklashi mumkin.</li>
            <li>Faqat aniq bitta buyurtmaga mos to'lov avtomatik tasdiqlanadi. Shubhali to'lovlar sizga tekshirish uchun yuboriladi.</li>
            <li>{me.config.trialDays} kunlik sinovdan keyin obuna oyiga {fmtSum(me.config.subPrice)} so'm. To'lanmasa, avtomatik tasdiqlash to'xtaydi, ma'lumotlar o'chirilmaydi.</li>
          </ul>
          <button type="button" className="link-btn" onClick={() => setShowTerms(false)}>Yopish <ChevronDown size={16} style={{ transform: "rotate(180deg)" }} /></button>
        </div>
      )}

      <Err msg={error} />

      <div className="neon ob-cta-wrap">
        <button className="btn primary block ob-cta" disabled={busy || !nameOk || !terms} onClick={create}>
          <Store size={22} />{busy ? "Ochilmoqda…" : "Do'kon ochish"}<ArrowRight size={22} />
        </button>
      </div>

      <div className="ob-foot">
        <i aria-hidden="true" />
        <ShieldCheck size={18} />
        <span>{!nameOk ? "Do'kon nomini yozing (kamida 3 harf)" : !terms ? "Shartlarni qabul qiling" : "Hammasi tayyor"}</span>
        <i aria-hidden="true" />
      </div>
    </div>
  );
}
