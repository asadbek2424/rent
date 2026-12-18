import { useState } from "react";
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
    <div className="card">
      <div className="row">
        <b>Akkauntni ulash</b>
        {step !== "done" && <button className="ghost" onClick={cancel}>Bekor</button>}
      </div>

      {step === "phone" && (
        <>
          <p className="hint">
            {me.config.bankBots.map((b) => "@" + b).join(" yoki ")} ulangan Telegram akkauntning raqamini kiriting.
            Telegram shu akkauntga kod yuboradi.
          </p>
          <label>Telefon raqami</label>
          <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
          <Err msg={error} />
          <button className="full" disabled={busy || phone.replace(/\D/g, "").length < 9} onClick={sendCode}>
            {busy ? "Yuborilmoqda…" : "Kod olish"}
          </button>
        </>
      )}

      {step === "code" && (
        <>
          <p className="hint">Kod Telegram ilovasiga «Telegram» nomli chatga keldi. Kodni hech kimga yubormang — faqat shu yerga yozing.</p>
          <label>Kod</label>
          <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={8} />
          <Err msg={error} />
          <button className="full" disabled={busy || code.replace(/\D/g, "").length < 5} onClick={sendSignIn}>
            {busy ? "Tekshirilmoqda…" : "Tasdiqlash"}
          </button>
        </>
      )}

      {step === "password" && (
        <>
          <p className="hint">Akkauntda ikki bosqichli himoya yoqilgan. Bulutli parolni kiriting — u saqlanmaydi.</p>
          <label>Bulutli parol</label>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
          <Err msg={error} />
          <button className="full" disabled={busy || !pw} onClick={sendPassword}>
            {busy ? "Tekshirilmoqda…" : "Kirish"}
          </button>
        </>
      )}

      {step === "done" && (
        <>
          <p className="ok"><b>✓ Ulandi.</b> Topilgan bank botlari: {bots.map((b) => "@" + b).join(", ")}</p>
          <p className="hint">Endi shu botlardan keladigan kirim xabarlari avtomatik o'qiladi.</p>
          <button className="full" onClick={onDone}>Tayyor</button>
        </>
      )}
    </div>
  );
}
