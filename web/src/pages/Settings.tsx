import { useState } from "react";
import { api, fmtCard, tg, type Me, type ShopV } from "../api";
import { CopyField, Err, Section, Switch, useAction } from "../ui";

export function Settings({ me, shop, setShop, reload }: {
  me: Me; shop: ShopV; setShop: (s: ShopV) => void; reload: () => void;
}) {
  const [cardNo, setCardNo] = useState("");
  const [holder, setHolder] = useState("");
  const [token, setToken] = useState("");
  const [adminId, setAdminId] = useState("");
  const [regex, setRegex] = useState(shop.customRegex ?? "");
  const { busy, error, run } = useAction();

  const call = (path: string, opts: { method?: string; body?: unknown } = {}) =>
    run(async () => setShop(await api<ShopV>(path, opts)));

  const confirm = (msg: string, fn: () => void) =>
    tg ? tg.showConfirm(msg, (ok) => ok && fn()) : window.confirm(msg) && fn();

  const sampleCode = `import { createHmac } from "node:crypto";

const SECRET = process.env.AVTO_TOLOV_SECRET; // ${shop.linkSecret?.slice(0, 6)}…
const CODE = "${shop.code}";

export function payLink(amount, ref) {
  const sig = createHmac("sha256", SECRET)
    .update(\`\${CODE}:\${amount}:\${ref}\`).digest("hex").slice(0, 12);
  return \`https://t.me/${me.config.botUsername}?start=p_\${CODE}_\${amount}_\${ref}_\${sig}\`;
}`;

  return (
    <>
      <h1>Sozlamalar</h1>
      <Err msg={error} />

      <Section title="Kartalar">
        {shop.cards.map((c) => (
          <div key={c.id} className="row list-item">
            <div>
              <div className="mono">{fmtCard(c.number)}</div>
              <div className="hint">{c.holder || "—"}</div>
            </div>
            <button className="danger" onClick={() => confirm("Kartani o'chirasizmi?", () => call(`/api/shop/cards/${c.id}`, { method: "DELETE" }))}>O'chirish</button>
          </div>
        ))}
        <label>Karta raqami (16 xona)</label>
        <input inputMode="numeric" value={cardNo} onChange={(e) => setCardNo(e.target.value)} placeholder="8600 0000 0000 0000" />
        <label>Karta egasi</label>
        <input value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="ALI VALIYEV" />
        <button className="full" disabled={busy || cardNo.replace(/\D/g, "").length !== 16}
          onClick={async () => { await call("/api/shop/cards", { body: { number: cardNo, holder } }); setCardNo(""); setHolder(""); }}>
          Karta qo'shish
        </button>
      </Section>

      <Section title="Tasdiqlash">
        <div className="row">
          <div>
            <div>Avto-tasdiq</div>
            <div className="hint">O'chiq bo'lsa, mos to'lov ham siz tugmani bosmaguningizcha tasdiqlanmaydi.</div>
          </div>
          <Switch checked={shop.autoConfirm} onChange={(v) => call("/api/shop", { method: "PATCH", body: { autoConfirm: v } })} />
        </div>
      </Section>

      <Section title="Do'kon boti">
        <p className="hint" style={{ marginTop: 0 }}>
          Token ulansa, «to'lov qabul qilindi» xabari mijozga sizning botingiz nomidan boradi.
          Avto to'lov botingizning yangilanishlarini o'qimaydi — mavjud botingiz ishlashda davom etadi.
        </p>
        {shop.hasBotToken ? (
          <div className="row">
            <span>@{shop.botUsername}</span>
            <button className="danger" onClick={() => call("/api/shop/bot-token", { method: "DELETE" })}>Uzish</button>
          </div>
        ) : (
          <>
            <label>Bot token (@BotFather)</label>
            <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="123456:ABC…" className="mono" />
            <button className="full" disabled={busy || !token} onClick={async () => { await call("/api/shop/bot-token", { body: { token } }); setToken(""); }}>
              Ulash
            </button>
          </>
        )}
      </Section>

      <Section title="Bildirishnomalar">
        <p className="hint" style={{ marginTop: 0 }}>
          Hozir: {shop.notifyChatId === me.user.id ? "shaxsiy chatingiz" : `guruh ${shop.notifyChatId}`}.
          Guruhga yo'naltirish uchun @{me.config.botUsername} ni guruhga qo'shing va u yerda <b>/bind</b> yozing.
        </p>
        {shop.notifyChatId !== me.user.id && (
          <button className="ghost" onClick={() => call("/api/shop", { method: "PATCH", body: { notifyPrivate: true } })}>Shaxsiy chatga qaytarish</button>
        )}
      </Section>

      <Section title="Adminlar">
        <p className="hint" style={{ marginTop: 0 }}>Adminlar bildirishnoma oladi va shubhali to'lovlarni tasdiqlaydi. Telegram ID ni @userinfobot dan bilish mumkin.</p>
        {shop.admins.map((id) => (
          <div key={id} className="row list-item">
            <span className="mono">{id}</span>
            <button className="danger" onClick={() => call(`/api/shop/admins/${id}`, { method: "DELETE" })}>O'chirish</button>
          </div>
        ))}
        <div className="copy" style={{ marginTop: 8 }}>
          <input inputMode="numeric" value={adminId} onChange={(e) => setAdminId(e.target.value)} placeholder="Telegram ID" />
          <button disabled={busy || !adminId} onClick={async () => { await call("/api/shop/admins", { body: { tgId: Number(adminId) } }); setAdminId(""); }}>+</button>
        </div>
      </Section>

      <Section title="Avtomatik havola (dasturchilar uchun)">
        <p className="hint" style={{ marginTop: 0 }}>O'z botingiz har buyurtmaga havolani o'zi yaratishi mumkin. Sirni hech kimga bermang.</p>
        <CopyField value={shop.code} label="Do'kon kodi" />
        <CopyField value={shop.linkSecret ?? ""} label="Sir" />
        <pre>{sampleCode}</pre>
        <button className="ghost full" onClick={() => confirm("Sir yangilansa, eski havolalar ishlamay qoladi. Davom etasizmi?", () => call("/api/shop/secret/rotate", { body: {} }))}>
          Sirni yangilash
        </button>
      </Section>

      <Section title="Bank xabari formati">
        <p className="hint" style={{ marginTop: 0 }}>
          Faqat bank formatini o'zgartirsa kerak. Regexda <code>(?&lt;amount&gt;…)</code> guruhi majburiy, <code>(?&lt;last4&gt;…)</code> ixtiyoriy.
        </p>
        <input value={regex} onChange={(e) => setRegex(e.target.value)} className="mono" placeholder="bo'sh = standart" />
        <button className="ghost full" disabled={busy} onClick={() => call("/api/shop", { method: "PATCH", body: { customRegex: regex || null } })}>Saqlash</button>
      </Section>

      <Section title="Xavfli amallar">
        {shop.userbotConnected && (
          <button className="danger" style={{ display: "block" }}
            onClick={() => confirm("Akkauntdan chiqilsinmi? To'lovlar avtomatik o'qilmay qoladi.", () => call("/api/userbot/disconnect", { body: {} }))}>
            Akkauntni uzish
          </button>
        )}
        <button className="danger" style={{ display: "block" }}
          onClick={() => confirm("Do'kon, kartalar, hisoblar va sessiya butunlay o'chiriladi. Qaytarib bo'lmaydi.", () =>
            run(async () => { await api("/api/shop", { method: "DELETE" }); reload(); }))}>
          Do'konni o'chirish
        </button>
      </Section>
    </>
  );
}
