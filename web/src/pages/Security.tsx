import { useState } from "react";
import { KeyRound, LogOut, ShieldCheck, Smartphone, Trash2, Zap } from "lucide-react";
import { api, type ShopV } from "../api";
import type { PageProps } from "../App";
import { Err, PageTop, Panel, Switch, confirmAsk, useAction } from "../ui";
import { Connect } from "./Connect";

export function Security({ me, shop, setShop, reload, nav }: PageProps) {
  const [connecting, setConnecting] = useState(false);
  const { busy, error, run } = useAction();
  const call = (path: string, opts: { method?: string; body?: unknown } = {}) =>
    run(async () => setShop(await api<ShopV>(path, opts)));

  if (!shop.isOwner) {
    return (<><PageTop title="Xavfsizlik" onBack={nav.back} /><div className="glass panel"><p className="hint m0">Bu bo'limni faqat do'kon egasi boshqaradi.</p></div></>);
  }

  const acc = !shop.userbotConnected
    ? <span className="pill muted">Ulanmagan</span>
    : shop.userbotOk ? <span className="pill"><i />Ishlayapti</span> : <span className="pill bad"><i />Aloqa yo'q</span>;

  return (
    <>
      <PageTop title="Xavfsizlik" onBack={nav.back} />
      <Err msg={error} />

      {connecting ? (
        <Connect me={me} onCancel={() => setConnecting(false)} onDone={() => { setConnecting(false); reload(); }} />
      ) : (
        <Panel title="Bank xabarlari keladigan akkaunt">
          <div className="item" style={{ paddingTop: 0 }}>
            <span className="item-ic"><Smartphone size={18} /></span>
            <div className="item-main">
              <div className="item-title">{shop.accountLabel ?? "Telegram akkaunt"}</div>
              <div className="item-sub">Faqat {me.config.bankBots.map((b) => "@" + b).join(", ")} xabarlari o'qiladi</div>
            </div>
            {acc}
          </div>
          <div className="btn-row" style={{ margin: "8px 0 0" }}>
            <button className="btn sm" onClick={() => setConnecting(true)}>{shop.userbotConnected ? "Qayta ulash" : "Ulash"}</button>
            {shop.userbotConnected && (
              <button className="btn danger sm" disabled={busy}
                onClick={() => confirmAsk("Akkauntdan chiqilsinmi? To'lovlar avtomatik o'qilmay qoladi.", () => call("/api/userbot/disconnect", { body: {} }))}>
                <LogOut size={17} />Uzish
              </button>
            )}
          </div>
        </Panel>
      )}

      <Panel title="Tasdiqlash">
        <div className="item" style={{ padding: 0 }}>
          <span className="item-ic"><Zap size={18} /></span>
          <div className="item-main">
            <div className="item-title">Avto-tasdiq</div>
            <div className="item-sub" style={{ whiteSpace: "normal" }}>O'chirilsa, mos to'lov ham siz tasdiqlamaguningizcha kutadi</div>
          </div>
          <Switch label="Avto-tasdiq" checked={shop.autoConfirm} onChange={(v) => call("/api/shop", { method: "PATCH", body: { autoConfirm: v } })} />
        </div>
      </Panel>

      <Panel title="Himoya qanday ishlaydi">
        <div className="list">
          {[
            "Akkaunt sessiyasi va bot tokeni shifrlangan holda saqlanadi. 2FA parol saqlanmaydi.",
            "Faqat do'kon kartasiga tushgan, butun so'mli va aniq bitta buyurtmaga mos pul avtomatik tasdiqlanadi.",
            "Bir xil bank xabari ikki marta hisoblanmaydi, bitta buyurtma ikki marta tasdiqlanmaydi.",
            "To'lov havolasi imzolangan — mijoz summani o'zgartira olmaydi.",
          ].map((t) => (
            <div className="item" key={t} style={{ alignItems: "flex-start" }}>
              <ShieldCheck size={18} color="var(--accent)" style={{ flex: "none", marginTop: 2 }} />
              <span className="hint m0" style={{ color: "var(--text)" }}>{t}</span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Havola siri">
        <p className="hint" style={{ marginTop: 0 }}>Sir begona qo'lga tushgan bo'lsa, yangilang. Eski havolalar ishlamay qoladi.</p>
        <button className="btn sm" disabled={busy}
          onClick={() => confirmAsk("Sir yangilansa, avval yuborilgan havolalar ishlamay qoladi. Davom etasizmi?", () => call("/api/shop/secret/rotate", { body: {} }))}>
          <KeyRound size={17} />Sirni yangilash
        </button>
      </Panel>

      <Panel title="Do'konni o'chirish">
        <p className="hint" style={{ marginTop: 0 }}>Do'kon, kartalar, to'lovlar tarixi va akkaunt sessiyasi butunlay o'chiriladi.</p>
        <button className="btn danger sm" disabled={busy}
          onClick={() => confirmAsk("Do'kon butunlay o'chiriladi. Buni qaytarib bo'lmaydi. O'chirilsinmi?", () =>
            run(async () => { await api("/api/shop", { method: "DELETE" }); await reload(); }))}>
          <Trash2 size={17} />Do'konni o'chirish
        </button>
      </Panel>
    </>
  );
}
