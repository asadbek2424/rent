import { useState } from "react";
import { Check, Smartphone, X } from "lucide-react";
import { api, type Me } from "../api";
import { Err, useAction } from "../ui";

type Step = "phone" | "code" | "password" | "done";

/** Telegram akkauntni ulash: telefon → kod → (2FA parol) */
export function Connect({ me, onDone, onCancel }: { me: Me; onDone: () => void; onCancel: () => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("+998");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [bots, setBots] = useState<string[]>([]);
  const { busy, error, run } = useAction();
  const bankBots = me.config.bankBots.map((b) => "@" + b).join(" yoki ");

  const sendCode = () => run(async () => {
    await api("/api/userbot/send-code", { body: { phone } });
    setStep("code");
  });
  const sendSignIn = () => run(async () => {
    const r = await api<{ needPassword: boolean; bots?: string[] }>("/api/userbot/code", { body: { code } });
    if (r.needPassword) setStep("password");
    else { setBots(r.bots ?? []); setStep("done"); }
  });
  const sendPassword = () => run(async () => {
    const r = await api<{ bots: string[] }>("/api/userbot/password", { body: { password: pw } });
    setPw("");
    setBots(r.bots);
    setStep("done");
  });
  const cancel = async () => {
    await api("/api/userbot/cancel", { body: {} }).catch(() => undefined);
    onCancel();
  };

  return (
    <div className="glass panel">
      <div className="item" style={{ paddingTop: 0 }}>
        <span className="item-ic"><Smartphone size={20} /></span>
        <div className="item-main">
          <div className="item-title">Akkauntni ulash</div>
          <div className="item-sub">{step === "done" ? "Tayyor" : step === "phone" ? "1 / 2 — telefon" : "2 / 2 — tasdiqlash"}</div>
        </div>
        {step !== "done" && <button className="icon-btn sm" onClick={cancel} aria-label="Bekor qilish"><X size={18} /></button>}
      </div>

      {step === "phone" && (
        <>
          <p className="hint">{bankBots} ulangan Telegram akkauntning raqamini kiriting. Telegram shu akkauntga kod yuboradi.</p>
          <div className="field">
            <label htmlFor="ph">Telefon raqami</label>
            <input id="ph" className="input mono" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
          </div>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy || phone.replace(/\D/g, "").length < 9} onClick={sendCode}>
            {busy ? "Yuborilmoqda…" : "Kod olish"}
          </button>
        </>
      )}

      {step === "code" && (
        <>
          <p className="hint">Kod Telegram ilovasidagi «Telegram» chatiga keldi. Kodni hech kimga yubormang — faqat shu yerga yozing.</p>
          <div className="field">
            <label htmlFor="cd">Kod</label>
            <input id="cd" className="input mono" inputMode="numeric" autoComplete="one-time-code" value={code}
              onChange={(e) => setCode(e.target.value)} maxLength={8} style={{ fontSize: 24, letterSpacing: "0.3em", textAlign: "center" }} />
          </div>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy || code.replace(/\D/g, "").length < 5} onClick={sendSignIn}>
            {busy ? "Tekshirilmoqda…" : "Tasdiqlash"}
          </button>
        </>
      )}

      {step === "password" && (
        <>
          <p className="hint">Akkauntda ikki bosqichli himoya yoqilgan. Bulutli parolni kiriting — u saqlanmaydi.</p>
          <div className="field">
            <label htmlFor="pw">Bulutli parol</label>
            <input id="pw" className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
          </div>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy || !pw} onClick={sendPassword}>
            {busy ? "Tekshirilmoqda…" : "Kirish"}
          </button>
        </>
      )}

      {step === "done" && (
        <>
          <div className="okmsg"><Check size={16} style={{ verticalAlign: -3 }} /> Ulandi. Topilgan bank botlari: {bots.map((b) => "@" + b).join(", ")}</div>
          <p className="hint m0">Endi shu botlardan keladigan kirim xabarlari avtomatik o'qiladi.</p>
          <button className="btn primary block mt" onClick={onDone}>Tayyor</button>
        </>
      )}
    </div>
  );
}
