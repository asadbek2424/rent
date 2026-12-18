import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import {
  ArrowDownRight, ArrowUpRight, Bell, Check, Clock, CreditCard, Crown, Download, Layers, Link2,
  Moon, MoreVertical, Plus, Settings as SettingsIc, ShieldCheck, Sun, Users, X, BarChart3, ArrowRight,
} from "lucide-react";
import { api, fmtSum, type Stats } from "../api";
import type { PageProps, Theme } from "../App";
import { BrandMark, MiniBars, Sparkline, useLive } from "../ui";
import { Connect } from "./Connect";

export function Dashboard({ me, shop, nav, reload, theme, toggleTheme }: PageProps & { theme: Theme; toggleTheme: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [connecting, setConnecting] = useState(false);

  const loadStats = () => api<Stats>("/api/stats?days=14").then(setStats).catch(() => undefined);
  useEffect(() => { loadStats(); }, []);
  // Yangi to'lov tushsa bosh sahifa o'zi yangilanadi; holat (akkaunt, obuna) ham
  useLive(() => { loadStats(); if (!connecting) reload(); }, 20_000);

  const ready = shop.cards.length > 0 && shop.userbotOk && shop.active;
  const status = ready
    ? <span className="pill"><i />Ishlayapti</span>
    : !shop.active
      ? <span className="pill bad"><i />{shop.status === "blocked" ? "Bloklangan" : "Obuna tugagan"}</span>
      : <span className="pill warn"><i />Sozlash kerak</span>;

  const today = stats?.today;
  const y = stats?.yesterdaySum ?? 0;
  const delta = today && y > 0 ? Math.round(((today.sum - y) / y) * 100) : null;
  const week = stats?.daily.slice(-7).map((d) => d.sum) ?? [0, 0, 0, 0, 0, 0, 0];
  const spark = stats?.daily.map((d) => d.sum) ?? [];
  // Ma'lumot bo'lmasa tekis chiziq — soxta grafik ko'rsatmaymiz
  const sparkVals = spark.length ? spark : Array(14).fill(0);

  const tiles: [string, ReactElement, () => void, number?][] = [
    ["To'lovlar", <CreditCard size={26} />, () => nav.go("payments")],
    ["Havolalar", <Link2 size={26} />, () => nav.go("links")],
    ["Obuna", <Layers size={26} />, () => nav.go("sub")],
    ["Mijozlar", <Users size={26} />, () => nav.go("customers")],
    ["Statistika", <BarChart3 size={26} />, () => nav.go("stats")],
    ["Tarix", <Clock size={26} />, () => nav.go("history"), stats?.openProblems],
    ["Sozlamalar", <SettingsIc size={26} />, () => nav.go("settings")],
    ["Xavfsizlik", <ShieldCheck size={26} />, () => nav.go("security")],
  ];

  const steps = [
    { done: shop.cards.length > 0, text: "Karta qo'shing", go: () => nav.go("settings") },
    { done: shop.userbotOk, text: "Bank xabarlari keladigan akkauntni ulang", go: () => setConnecting(true) },
  ];

  return (
    <>
      <header className="top">
        <div className="brand">
          <BrandMark />
          <div>
            <div className="brand-name">AVTO TO'LOV</div>
            <div className="brand-sub">Avtomatik to'lov tizimi</div>
          </div>
        </div>
        <button className="icon-btn" onClick={toggleTheme} aria-label={theme === "dark" ? "Yorug' mavzu" : "Qorong'i mavzu"}>
          {theme === "dark" ? <Sun size={22} /> : <Moon size={22} />}
        </button>
        <button className="icon-btn" onClick={() => nav.go("alerts")} aria-label="Bildirishnomalar">
          <Bell size={22} />
          {!!stats?.openProblems && <span className="ping" />}
        </button>
      </header>

      <div className="welcome">
        <div className="avatar">
          {(me.user.first_name || "?").slice(0, 1).toUpperCase()}
          {shop.isOwner && <span className="crown"><Crown size={12} strokeWidth={2.6} /></span>}
        </div>
        <div>
          <div className="welcome-hi">Xush kelibsiz,</div>
          <div className="welcome-name">{shop.title}</div>
        </div>
      </div>

      <section className="glass hero" aria-label="Jami tushum">
        <div className="hero-tools">
          {status}
          <button className="icon-btn sm" onClick={() => nav.go("profile")} aria-label="Ko'proq"><MoreVertical size={20} /></button>
        </div>
        <div className="hero-label">Jami tushum</div>
        <div className="hero-value">{fmtSum(stats?.totalPaid ?? 0)}<small>so'm</small></div>
        <Sparkline className="hero-spark" values={sparkVals} />
        <div className="hero-meta">{stats ? `${stats.totalCount} ta to'lov, so'nggi 14 kun grafigi` : " "}</div>
      </section>

      <div className="btn-row">
        <button className="btn" onClick={() => nav.go("settings")}><Download size={20} />Karta ulash</button>
        <button className="btn primary" onClick={() => nav.go("links")} disabled={!shop.active}><Plus size={22} strokeWidth={2.4} />Havola yaratish</button>
      </div>

      {shop.isOwner && !ready && shop.active && (
        connecting ? (
          <Connect me={me} onCancel={() => setConnecting(false)} onDone={() => { setConnecting(false); reload(); }} />
        ) : (
          <div className="glass panel steps">
            <div className="row" style={{ marginBottom: 10 }}>
              <b>To'lovlarni avtomatik qabul qilish uchun</b>
            </div>
            <div className="list">
              {steps.map((s, i) => (
                <div className="item" key={i}>
                  <span className={`item-ic ${s.done ? "done" : ""}`}>{s.done ? <Check size={18} /> : i + 1}</span>
                  <span className="item-main">{s.text}</span>
                  {!s.done && <button className="btn sm" onClick={s.go}>Boshlash</button>}
                </div>
              ))}
            </div>
            {shop.userbotConnected && !shop.userbotOk && <p className="hint" style={{ color: "var(--warn)", marginBottom: 0 }}>Akkaunt bilan aloqa uzilgan — qayta ulang.</p>}
          </div>
        )
      )}

      <div className="sec-head">
        <h2>Asosiy bo'limlar</h2>
        <button className="link-btn" onClick={() => nav.go("profile")}>Barchasi <ArrowRight size={16} /></button>
      </div>
      <div className="tiles">
        {tiles.map(([label, icon, onClick, badge]) => (
          <button key={label} className="tile" onClick={onClick}>
            {icon}
            <span>{label}</span>
            {!!badge && <span className="badge-n">{badge}</span>}
          </button>
        ))}
      </div>

      <section className="glass today" aria-label="Bugungi tushum">
        <div className="today-head">
          <div className="hero-label">Bugungi tushum</div>
          {delta !== null && (
            <span className={`pill delta ${delta < 0 ? "bad" : ""}`} title="Kechagiga nisbatan">
              {delta < 0 ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />}
              {delta > 0 ? "+" : ""}{delta}%
            </span>
          )}
        </div>
        <div className="today-top">
          <div className="today-value">{fmtSum(today?.sum ?? 0)}<small>so'm</small></div>
          <MiniBars values={week} />
        </div>
        <div className="today-stats">
          <div>
            <span className="stat-ic ok"><Check size={18} strokeWidth={2.6} /></span>
            <div><div className="stat-l">To'landi</div><div className="stat-v">{today?.paid ?? 0}</div></div>
          </div>
          <div>
            <span className="stat-ic warn"><Clock size={18} strokeWidth={2.4} /></span>
            <div><div className="stat-l">Kutilmoqda</div><div className="stat-v">{today?.pending ?? 0}</div></div>
          </div>
          <button style={{ background: "none", border: 0, display: "flex", alignItems: "center", gap: 10, padding: "14px 4px 16px 12px", borderLeft: "1px solid var(--line)", textAlign: "left" }}
            onClick={() => nav.go("alerts")} aria-label="Xatoliklarni ko'rish">
            <span className="stat-ic bad"><X size={18} strokeWidth={2.6} /></span>
            <div><div className="stat-l">Xatolik</div><div className="stat-v">{today?.problems ?? 0}</div></div>
          </button>
        </div>
      </section>
    </>
  );
}
