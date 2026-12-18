import { useCallback, useEffect, useState } from "react";
import { api, tg, type Me, type ShopV } from "./api";
import { Err } from "./ui";
import { Onboarding } from "./pages/Onboarding";
import { Home } from "./pages/Home";
import { Payments } from "./pages/Payments";
import { Settings } from "./pages/Settings";
import { Subscribe } from "./pages/Subscribe";
import { Admin } from "./pages/Admin";
import { Pay } from "./pages/Pay";

type Tab = "home" | "payments" | "settings" | "sub" | "admin";

function payParam(): string | null {
  const q = new URLSearchParams(location.search).get("pay");
  if (q) return q;
  const sp = tg?.initDataUnsafe.start_param;
  return sp?.startsWith("p_") ? sp : null;
}

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const pay = payParam();

  const load = useCallback(async () => {
    try {
      setMe(await api<Me>("/api/me"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!pay) load();
  }, [load, pay]);

  if (pay) return <div className="app"><Pay param={pay} /></div>;

  if (!tg?.initData) {
    return (
      <div className="app center">
        <h1>Avto to'lov</h1>
        <p className="hint">Bu sahifa Telegram ichida, bot orqali ochiladi.</p>
      </div>
    );
  }
  if (error) return <div className="app"><Err msg={error} /></div>;
  if (!me) return <div className="app center hint">Yuklanmoqda…</div>;
  if (!me.shop) return <div className="app"><Onboarding me={me} onDone={load} /></div>;

  const shop = me.shop;
  const setShop = (s: ShopV) => setMe({ ...me, shop: s });
  const tabs: [Tab, string][] = [
    ["home", "🏠 Asosiy"],
    ["payments", "💳 To'lovlar"],
    ...(shop.isOwner ? ([["settings", "⚙️ Sozlamalar"], ["sub", "⭐ Obuna"]] as [Tab, string][]) : []),
    ...(me.isSuperAdmin ? ([["admin", "🛡 Admin"]] as [Tab, string][]) : []),
  ];

  return (
    <div className="app">
      {tab === "home" && <Home me={me} shop={shop} go={setTab} reload={load} />}
      {tab === "payments" && <Payments />}
      {tab === "settings" && <Settings me={me} shop={shop} setShop={setShop} reload={load} />}
      {tab === "sub" && <Subscribe me={me} shop={shop} />}
      {tab === "admin" && <Admin />}
      <nav className="tabs">
        {tabs.map(([id, label]) => (
          <button key={id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>
    </div>
  );
}
