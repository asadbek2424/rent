import type { ReactElement } from "react";
import { useCallback, useEffect, useState } from "react";
import { Home as HomeIc, Layers, Plus, Repeat2, User } from "lucide-react";
import { api, tg, type Me, type ShopV } from "./api";
import { Err } from "./ui";
import { Onboarding } from "./pages/Onboarding";
import { Dashboard } from "./pages/Dashboard";
import { Payments } from "./pages/Payments";
import { Links } from "./pages/Links";
import { Subscribe } from "./pages/Subscribe";
import { Customers } from "./pages/Customers";
import { Stats } from "./pages/Stats";
import { History } from "./pages/History";
import { Settings } from "./pages/Settings";
import { Security } from "./pages/Security";
import { Profile } from "./pages/Profile";
import { Admin } from "./pages/Admin";
import { Pay } from "./pages/Pay";
import { Intro } from "./Intro";

export type Page =
  | "home" | "payments" | "links" | "sub" | "customers" | "stats"
  | "history" | "alerts" | "settings" | "security" | "profile" | "admin";

export type Theme = "dark" | "light";

export interface Nav { go: (p: Page) => void; back: () => void }

function payParam(): string | null {
  const q = new URLSearchParams(location.search).get("pay");
  if (q) return q;
  const sp = tg?.initDataUnsafe.start_param;
  return sp?.startsWith("p_") ? sp : null;
}

function savedTheme(): Theme {
  try {
    const t = localStorage.getItem("avto-theme");
    if (t === "dark" || t === "light") return t;
  } catch { /* storage yo'q */ }
  return "dark";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(savedTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const bg = theme === "dark" ? "#0a211a" : "#f4faf7";
    tg?.setHeaderColor?.(bg);
    tg?.setBackgroundColor?.(bg);
    try { localStorage.setItem("avto-theme", theme); } catch { /* storage yo'q */ }
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}

export function App() {
  const { theme, toggle } = useTheme();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stack, setStack] = useState<Page[]>(["home"]);
  const page = stack[stack.length - 1];
  const pay = payParam();
  // Panelga har kirishda logo animatsiyasi bir marta (mijozning to'lov sahifasida yo'q — u tez ochilishi kerak)
  const [intro, setIntro] = useState(() => !pay && !!tg?.initData && !matchMedia("(prefers-reduced-motion: reduce)").matches);

  const load = useCallback(async () => {
    try {
      setMe(await api<Me>("/api/me"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { if (!pay) load(); }, [load, pay]);

  const nav: Nav = {
    go: (p) => {
      setStack((s) => (["home", "payments", "links", "sub", "profile"].includes(p) ? (p === "home" ? ["home"] : ["home", p]) : [...s, p]));
      window.scrollTo({ top: 0 });
    },
    back: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
  };

  // Telegram'ning o'z "Orqaga" tugmasi
  useEffect(() => {
    const bb = tg?.BackButton;
    if (!bb) return;
    const handler = () => nav.back();
    if (stack.length > 1) { bb.show(); bb.onClick(handler); } else bb.hide();
    return () => bb.offClick(handler);
  }, [stack.length]);

  if (pay) return <div className="app"><Pay param={pay} /></div>;

  if (!tg?.initData) {
    return (
      <div className="app splash">
        <div>
          <h1 style={{ color: "var(--text)" }}>Avto to'lov</h1>
          <p>Bu sahifa Telegram ichida, bot orqali ochiladi.</p>
        </div>
      </div>
    );
  }
  const overlay = intro ? <Intro onDone={() => setIntro(false)} /> : null;
  if (error) return <>{overlay}<div className="app"><Err msg={error} /></div></>;
  if (!me) return <>{overlay}<div className="app splash">Yuklanmoqda…</div></>;
  if (!me.shop) return <>{overlay}<div className="app"><Onboarding me={me} onDone={load} /></div></>;

  const shop = me.shop;
  const setShop = (s: ShopV) => setMe({ ...me, shop: s });
  const props = { me, shop, nav, reload: load, setShop };

  const tabs: [Page, ReactElement, string][] = [
    ["home", <HomeIc size={24} />, "Bosh sahifa"],
    ["payments", <Repeat2 size={24} />, "To'lovlar"],
    ["links", <Plus size={30} strokeWidth={2.4} />, "Havola yaratish"],
    ["sub", <Layers size={24} />, "Obuna"],
    ["profile", <User size={24} />, "Profil"],
  ];
  const active = stack[1] && ["payments", "links", "sub", "profile"].includes(stack[1]) ? stack[1] : "home";

  return (
    <div className="app">
      {overlay}
      {page === "home" && <Dashboard {...props} theme={theme} toggleTheme={toggle} />}
      {page === "payments" && <Payments {...props} />}
      {page === "links" && <Links {...props} />}
      {page === "sub" && <Subscribe {...props} />}
      {page === "customers" && <Customers {...props} />}
      {page === "stats" && <Stats {...props} />}
      {page === "history" && <History {...props} />}
      {page === "alerts" && <History {...props} onlyProblems />}
      {page === "settings" && <Settings {...props} />}
      {page === "security" && <Security {...props} />}
      {page === "profile" && <Profile {...props} theme={theme} toggleTheme={toggle} />}
      {page === "admin" && <Admin {...props} />}

      <nav className="nav" aria-label="Asosiy menyu">
        {tabs.map(([id, icon, label]) => (
          <button key={id} className={active === id ? "on" : ""} onClick={() => nav.go(id)} aria-label={label}
            aria-current={active === id ? "page" : undefined}>
            {id === "links" ? <span className="plus">{icon}</span> : <span className="nav-ic">{icon}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}

export interface PageProps {
  me: Me;
  shop: ShopV;
  nav: Nav;
  reload: () => Promise<void>;
  setShop: (s: ShopV) => void;
}
