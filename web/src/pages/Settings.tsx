import { useState } from "react";
import { Bot, CreditCard, Plus, Trash2, UserPlus } from "lucide-react";
import { api, fmtCard, type ShopV } from "../api";
import type { PageProps } from "../App";
import { CopyField, Err, PageTop, Panel, confirmAsk, useAction } from "../ui";

export function Settings({ me, shop, setShop, nav }: PageProps) {
  const [cardNo, setCardNo] = useState("");
  const [holder, setHolder] = useState("");
  const [token, setToken] = useState("");
  const [adminId, setAdminId] = useState("");
  const [title, setTitle] = useState(shop.title);
  const [regex, setRegex] = useState(shop.customRegex ?? "");
  const { busy, error, run } = useAction();

  const call = (path: string, opts: { method?: string; body?: unknown } = {}) =>
    run(async () => setShop(await api<ShopV>(path, opts)));

  if (!shop.isOwner) {
    return (<><PageTop title="Sozlamalar" onBack={nav.back} /><div className="glass panel"><p className="hint m0">Sozlamalarni faqat do'kon egasi o'zgartiradi.</p></div></>);
  }

  const sampleCode = `import { createHmac } from "node:crypto";

const SECRET = process.env.AVTO_TOLOV_SECRET;
const CODE = "${shop.code}";

export function payLink(amount, ref) {
  const sig = createHmac("sha256", SECRET)
    .update(\`\${CODE}:\${amount}:\${ref}\`).digest("hex").slice(0, 12);
  return \`https://t.me/${me.config.botUsername}?start=p_\${CODE}_\${amount}_\${ref}_\${sig}\`;
}`;

  return (
    <>
      <PageTop title="Sozlamalar" onBack={nav.back} />
      <Err msg={error} />

      <Panel title="Kartalar">
        {shop.cards.length > 0 && (
          <div className="list" style={{ marginBottom: 14 }}>
            {shop.cards.map((c) => (
              <div className="item" key={c.id}>
                <span className="item-ic"><CreditCard size={18} /></span>
                <div className="item-main">
                  <div className="item-title mono">{fmtCard(c.number)}</div>
                  <div className="item-sub">{c.holder || "Egasi ko'rsatilmagan"}</div>
                </div>
                <button className="icon-btn sm" aria-label="Kartani o'chirish"
                  onClick={() => confirmAsk("Kartani o'chirasizmi? Unga tushgan pullar endi hisoblanmaydi.", () => call(`/api/shop/cards/${c.id}`, { method: "DELETE" }))}>
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="field">
          <label htmlFor="cn">Karta raqami</label>
          <input id="cn" className="input mono" inputMode="numeric" placeholder="8600 0000 0000 0000"
            value={fmtCard(cardNo.replace(/\D/g, "").slice(0, 16))} onChange={(e) => setCardNo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="ch">Karta egasi — mijozga ko'rinadi</label>
          <input id="ch" className="input" placeholder="ALI VALIYEV" value={holder} onChange={(e) => setHolder(e.target.value)} />
        </div>
        <button className="btn primary block mt" disabled={busy || cardNo.replace(/\D/g, "").length !== 16}
          onClick={async () => { await call("/api/shop/cards", { body: { number: cardNo, holder } }); setCardNo(""); setHolder(""); }}>
          <Plus size={20} />Karta qo'shish
        </button>
      </Panel>

      <Panel title="Do'kon">
        <div className="field">
          <label htmlFor="tt">Nomi — mijozga ko'rinadi</label>
          <div className="copy">
            <input id="tt" className="input" value={title} maxLength={64} onChange={(e) => setTitle(e.target.value)} />
            <button className="btn sm" style={{ minHeight: 50 }} disabled={busy || title.trim() === shop.title || title.trim().length < 3}
              onClick={() => call("/api/shop", { method: "PATCH", body: { title } })}>Saqlash</button>
          </div>
        </div>
      </Panel>

      <Panel title="Do'kon boti">
        <p className="hint" style={{ marginTop: 0 }}>
          Ulansa, «to'lov qabul qilindi» xabari mijozga sizning botingiz nomidan boradi. Botingizning o'zi avvalgidek ishlayveradi.
        </p>
        {shop.hasBotToken ? (
          <div className="item" style={{ padding: 0 }}>
            <span className="item-ic"><Bot size={18} /></span>
            <div className="item-main"><div className="item-title">@{shop.botUsername}</div><div className="item-sub">Ulangan</div></div>
            <button className="btn danger sm" onClick={() => call("/api/shop/bot-token", { method: "DELETE" })}>Uzish</button>
          </div>
        ) : (
          <>
            <div className="field">
              <label htmlFor="tk">Bot tokeni — @BotFather'dan</label>
              <input id="tk" className="input mono" placeholder="123456:ABC…" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
            </div>
            <button className="btn block mt" disabled={busy || !token} onClick={async () => { await call("/api/shop/bot-token", { body: { token } }); setToken(""); }}>
              <Bot size={19} />Botni ulash
            </button>
          </>
        )}
      </Panel>

      <Panel title="Bildirishnomalar">
        <p className="hint" style={{ marginTop: 0 }}>
          Hozir {shop.notifyChatId === me.user.id ? "shaxsiy chatingizga" : "guruhga"} keladi. Guruhga yo'naltirish uchun @{me.config.botUsername} ni guruhga qo'shing va u yerda /bind yozing.
        </p>
        {shop.notifyChatId !== me.user.id && (
          <button className="btn sm" onClick={() => call("/api/shop", { method: "PATCH", body: { notifyPrivate: true } })}>Shaxsiy chatga qaytarish</button>
        )}
      </Panel>

      <Panel title="Adminlar">
        <p className="hint" style={{ marginTop: 0 }}>Adminlar to'lov xabarlarini oladi va shubhali to'lovlarni tasdiqlaydi. Telegram ID'ni @userinfobot ko'rsatadi.</p>
        {shop.admins.length > 0 && (
          <div className="list" style={{ marginBottom: 12 }}>
            {shop.admins.map((id) => (
              <div className="item" key={id}>
                <span className="item-ic"><UserPlus size={17} /></span>
                <div className="item-main mono">{id}</div>
                <button className="icon-btn sm" aria-label="Adminni o'chirish" onClick={() => call(`/api/shop/admins/${id}`, { method: "DELETE" })}><Trash2 size={17} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="copy">
          <input className="input mono" inputMode="numeric" placeholder="Telegram ID" value={adminId} onChange={(e) => setAdminId(e.target.value)} aria-label="Admin Telegram ID" />
          <button className="btn sm" style={{ minHeight: 50 }} disabled={busy || !adminId}
            onClick={async () => { await call("/api/shop/admins", { body: { tgId: Number(adminId) } }); setAdminId(""); }}>Qo'shish</button>
        </div>
      </Panel>

      <Panel title="Dasturchilar uchun">
        <p className="hint" style={{ marginTop: 0 }}>O'z botingiz har buyurtma uchun havolani o'zi yaratishi mumkin. Sirni kodga emas, muhit o'zgaruvchisiga qo'ying.</p>
        <CopyField value={shop.code} label="Do'kon kodi" />
        <CopyField value={shop.linkSecret ?? ""} label="Sir" />
        <pre className="raw">{sampleCode}</pre>
        <div className="field mt">
          <label htmlFor="rx">Bank xabari formati (regex) — faqat bank formatni o'zgartirsa</label>
          <input id="rx" className="input mono" placeholder="Bo'sh — standart" value={regex} onChange={(e) => setRegex(e.target.value)} />
        </div>
        <button className="btn sm mt" disabled={busy || regex === (shop.customRegex ?? "")}
          onClick={() => call("/api/shop", { method: "PATCH", body: { customRegex: regex || null } })}>Formatni saqlash</button>
      </Panel>
    </>
  );
}
