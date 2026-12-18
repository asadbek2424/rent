import { useEffect, useState } from "react";
import { ArrowLeft, Check, Eye, EyeOff, RefreshCw, Smartphone, X } from "lucide-react";
import { api, ApiError, tg, type Me } from "../api";
import { Err } from "../ui";

type Step = "phone" | "code" | "password" | "nobot" | "done";

interface Done { done: true; bots: string[]; account: string; movedFrom: string[] }

const STEPS: [Step[], string][] = [
  [["phone"], "Raqam"],
  [["code", "password"], "Tasdiqlash"],
  [["nobot", "done"], "Tayyor"],
];

/** Bank xabarlari keladigan Telegram akkauntni ulash: telefon → kod → (bulutli parol) → tayyor */
export function Connect({ me, onDone, onCancel }: { me: Me; onDone: () => void; onCancel: () => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("+998 ");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [via, setVia] = useState("app");
  const [resendIn, setResendIn] = useState(0);
  const [result, setResult] = useState<Done | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const bankBots = me.config.bankBots.map((b) => "@" + b);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  /** Har bir qadam: xatoni kodiga qarab tushunarli joyga yo'naltiramiz */
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (e) {
      const err = e as ApiError;
      tg?.HapticFeedback?.notificationOccurred("error");
      if (err.code === "LOGIN_EXPIRED" || err.code === "PHONE_CODE_EXPIRED") {
        setStep("phone");
        setCode("");
        setPw("");
      }
      if (err.code === "NO_BANK_BOT") {
        setStep("nobot");
        setInfo(err.message);
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const finish = (r: Done) => {
    setResult(r);
    setStep("done");
    setPw("");
    tg?.HapticFeedback?.notificationOccurred("success");
  };

  const sendCode = () => run(async () => {
    const r = await api<{ via: string }>("/api/userbot/send-code", { body: { phone } });
    setVia(r.via);
    setCode("");
    setResendIn(60);
    setStep("code");
  });
  const sendSignIn = () => run(async () => {
    const r = await api<{ needPassword: true } | Done>("/api/userbot/code", { body: { code } });
    if ("needPassword" in r) setStep("password"); else finish(r);
  });
  const sendPassword = () => run(async () => finish(await api<Done>("/api/userbot/password", { body: { password: pw } })));
  const recheck = () => run(async () => finish(await api<Done>("/api/userbot/recheck", { body: {} })));
  const cancel = async () => {
    await api("/api/userbot/cancel", { body: {} }).catch(() => undefined);
    onCancel();
  };

  const stepIndex = STEPS.findIndex(([s]) => s.includes(step));
  const codeDigits = code.replace(/\D/g, "");

  return (
    <div className="glass panel connect">
      <div className="item" style={{ paddingTop: 0 }}>
        <span className="item-ic"><Smartphone size={20} /></span>
        <div className="item-main">
          <div className="item-title">Bank akkauntini ulash</div>
          <div className="item-sub">{bankBots.join(" yoki ")} xabarlari keladigan akkaunt</div>
        </div>
        {step !== "done" && <button className="icon-btn sm" onClick={cancel} aria-label="Bekor qilish"><X size={18} /></button>}
      </div>

      <ol className="stepper" aria-label="Bosqichlar">
        {STEPS.map(([, label], i) => (
          <li key={label} className={i < stepIndex ? "done" : i === stepIndex ? "on" : ""} aria-current={i === stepIndex ? "step" : undefined}>
            <span>{i < stepIndex ? <Check size={13} strokeWidth={3} /> : i + 1}</span>{label}
          </li>
        ))}
      </ol>

      {step === "phone" && (
        <>
          <p className="hint">
            CardXabar yoki HUMOcard ulangan Telegram akkauntning raqami. Bu siz hozir foydalanayotgan akkaunt ham, boshqasi ham bo'lishi mumkin.
          </p>
          <div className="field">
            <label htmlFor="ph">Telefon raqami</label>
            <input id="ph" className="input mono" inputMode="tel" value={phone} autoComplete="tel"
              onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendCode()} />
          </div>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy || phone.replace(/\D/g, "").length < 9} onClick={sendCode}>
            {busy ? "Yuborilmoqda…" : "Kod olish"}
          </button>
        </>
      )}

      {step === "code" && (
        <>
          <p className="hint">
            {via === "sms" ? `Kod ${phone} raqamiga SMS bo'lib keldi.` : <>Kod shu akkauntning Telegram ilovasiga, <b>«Telegram»</b> nomli rasmiy chatga keldi.</>}
            {" "}Kodni hech kimga yubormang — faqat shu yerga yozing.
          </p>
          <div className="field">
            <label htmlFor="cd">Kod</label>
            <input id="cd" className="input mono code-input" inputMode="numeric" autoComplete="one-time-code" autoFocus
              value={code} maxLength={8} onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && codeDigits.length >= 5 && sendSignIn()} />
          </div>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy || codeDigits.length < 5} onClick={sendSignIn}>
            {busy ? "Tekshirilmoqda…" : "Tasdiqlash"}
          </button>
          <div className="row mt">
            <button className="link-btn" onClick={() => { setStep("phone"); setError(null); }}><ArrowLeft size={15} />Boshqa raqam</button>
            <button className="link-btn" disabled={busy || resendIn > 0} onClick={sendCode}>
              <RefreshCw size={15} />{resendIn > 0 ? `Qayta yuborish · ${resendIn}` : "Qayta yuborish"}
            </button>
          </div>
        </>
      )}

      {step === "password" && (
        <>
          <p className="hint">Kod to'g'ri. Akkauntda ikki bosqichli himoya yoqilgan — bulutli parolni kiriting. U saqlanmaydi.</p>
          <div className="field">
            <label htmlFor="pw">Bulutli parol</label>
            <div className="copy">
              <input id="pw" className="input" type={showPw ? "text" : "password"} value={pw} autoFocus autoComplete="current-password"
                onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && pw && sendPassword()} />
              <button className="btn sm" style={{ minHeight: 50 }} onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Parolni yashirish" : "Parolni ko'rsatish"}>
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy || !pw} onClick={sendPassword}>
            {busy ? "Tekshirilmoqda…" : "Kirish"}
          </button>
        </>
      )}

      {step === "nobot" && (
        <>
          <div className="warnmsg">{info}</div>
          <ol className="hint howto">
            <li>Shu akkauntda {bankBots.map((b, i) => (
              <span key={b}>{i > 0 && " yoki "}<a href={`https://t.me/${b.slice(1)}`} onClick={(e) => { e.preventDefault(); tg ? tg.openTelegramLink(`https://t.me/${b.slice(1)}`) : window.open(`https://t.me/${b.slice(1)}`); }}>{b}</a></span>
            ))} ni oching va «Start» bosing.</li>
            <li>Bot ichida kartangizni ulang — kirim xabarlari shu chatga kela boshlaydi.</li>
            <li>Shu yerga qaytib, «Qayta tekshirish»ni bosing. Kod qayta so'ralmaydi.</li>
          </ol>
          <Err msg={error} />
          <button className="btn primary block mt" disabled={busy} onClick={recheck}>
            <RefreshCw size={18} />{busy ? "Tekshirilmoqda…" : "Qayta tekshirish"}
          </button>
        </>
      )}

      {step === "done" && result && (
        <>
          <div className="okmsg">
            <Check size={16} style={{ verticalAlign: -3 }} /> <b>Ulandi.</b> Endi {result.bots.map((b) => "@" + b).join(" va ")} kirim xabarlari avtomatik o'qiladi.
          </div>
          <div className="item" style={{ padding: "4px 0" }}>
            <span className="item-ic"><Smartphone size={18} /></span>
            <div className="item-main">
              <div className="item-title" style={{ whiteSpace: "normal" }}>{result.account}</div>
              <div className="item-sub">Ulangan akkaunt</div>
            </div>
          </div>
          {result.movedFrom.length > 0 && (
            <p className="hint">Bu akkaunt avval «{result.movedFrom.join("», «")}» do'koniga ulangan edi — u yerdan uzildi va endi shu do'konda ishlaydi.</p>
          )}
          <button className="btn primary block mt" onClick={onDone}>Tayyor</button>
        </>
      )}
    </div>
  );
}
