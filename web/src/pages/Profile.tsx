import type { ReactElement } from "react";
import { BarChart3, ChevronRight, Clock, CreditCard, Crown, Layers, Link2, Moon, Settings as SettingsIc, Shield, ShieldCheck, Sun, Users } from "lucide-react";
import { fmtDay } from "../api";
import type { PageProps, Page, Theme } from "../App";
import { CopyField, PageTop, Switch } from "../ui";

export function Profile({ me, shop, nav, theme, toggleTheme }: PageProps & { theme: Theme; toggleTheme: () => void }) {
  const links: [Page, string, ReactElement][] = [
    ["payments", "To'lovlar", <CreditCard size={18} />],
    ["links", "Havolalar", <Link2 size={18} />],
    ["sub", "Obuna", <Layers size={18} />],
    ["customers", "Mijozlar", <Users size={18} />],
    ["stats", "Statistika", <BarChart3 size={18} />],
    ["history", "Tarix", <Clock size={18} />],
    ["settings", "Sozlamalar", <SettingsIc size={18} />],
    ["security", "Xavfsizlik", <ShieldCheck size={18} />],
    ...(me.isSuperAdmin ? [["admin", "Platforma boshqaruvi", <Shield size={18} />] as [Page, string, ReactElement]] : []),
  ];

  return (
    <>
      <PageTop title="Profil" onBack={nav.back} />
      <div className="glass panel">
        <div className="welcome" style={{ margin: 0 }}>
          <div className="avatar">
            {(me.user.first_name || "?").slice(0, 1).toUpperCase()}
            {shop.isOwner && <span className="crown"><Crown size={12} strokeWidth={2.6} /></span>}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="welcome-name">{me.user.first_name}</div>
            <div className="welcome-hi">{shop.isOwner ? "Do'kon egasi" : "Admin"} · {shop.title}</div>
          </div>
        </div>
        <div className="row mt">
          <span className="hint">Obuna</span>
          <span>{fmtDay(shop.subUntil)} gacha</span>
        </div>
        <CopyField value={String(me.user.id)} label="Telegram ID — admin qo'shishda kerak" />
      </div>

      <div className="glass panel">
        <div className="item" style={{ padding: 0 }}>
          <span className="item-ic">{theme === "dark" ? <Moon size={18} /> : <Sun size={18} />}</span>
          <div className="item-main"><div className="item-title">Qorong'i mavzu</div></div>
          <Switch label="Qorong'i mavzu" checked={theme === "dark"} onChange={toggleTheme} />
        </div>
      </div>

      <div className="glass panel">
        <div className="list">
          {links.map(([p, label, icon]) => (
            <button key={p} className="item" style={{ width: "100%", background: "none", border: 0, textAlign: "left" }} onClick={() => nav.go(p)}>
              <span className="item-ic">{icon}</span>
              <span className="item-main item-title">{label}</span>
              <ChevronRight size={18} color="var(--muted)" />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
