import { useEffect, useState } from "react";
import { Store } from "lucide-react";
import { api, fmtDay, fmtSum } from "../api";
import type { PageProps } from "../App";
import { Empty, Err, PageTop, useAction } from "../ui";

interface Row {
  id: number; code: string; title: string; ownerTgId: number; status: string;
  subUntil: number; active: boolean; userbotOk: boolean; paidCount: number;
}

export function Admin({ nav }: PageProps) {
  const [data, setData] = useState<{ revenue: number; shops: Row[] } | null>(null);
  const { busy, error, run } = useAction();

  const load = () => run(async () => setData(await api("/api/admin/shops")));
  useEffect(() => { load(); }, []);

  const act = (id: number, body: object) => run(async () => {
    await api(`/api/admin/shops/${id}`, { body });
    await load();
  });

  return (
    <>
      <PageTop title="Platforma" onBack={nav.back} />
      <Err msg={error} />
      {data && (
        <>
          <div className="kpis">
            <div className="glass kpi"><div className="stat-l">Do'konlar</div><div className="stat-v">{data.shops.length}</div></div>
            <div className="glass kpi"><div className="stat-l">Faol</div><div className="stat-v">{data.shops.filter((s) => s.active).length}</div></div>
          </div>
          <div className="glass panel">
            <div className="hero-label">Obunalardan daromad</div>
            <div className="big-amount">{fmtSum(data.revenue)} <span style={{ fontSize: 22 }}>so'm</span></div>
          </div>
          <div className="glass panel">
            {!data.shops.length ? <Empty icon={<Store size={28} />} title="Hali do'kon yo'q" /> : (
              <div className="list">
                {data.shops.map((s) => (
                  <div key={s.id} style={{ padding: "12px 0" }}>
                    <div className="row">
                      <b>{s.title}</b>
                      {s.status === "blocked" ? <span className="pill bad">Bloklangan</span> : s.active ? <span className="pill">Faol</span> : <span className="pill warn">Obuna tugagan</span>}
                    </div>
                    <div className="hint" style={{ marginTop: 4 }}>
                      Kod {s.code} · ega {s.ownerTgId} · {fmtDay(s.subUntil)} gacha · {s.paidCount} to'lov · akkaunt {s.userbotOk ? "ishlayapti" : "ulanmagan"}
                    </div>
                    <div className="row" style={{ marginTop: 10, justifyContent: "flex-start", gap: 8 }}>
                      <button className="btn sm" disabled={busy} onClick={() => act(s.id, { addDays: 30 })}>+30 kun</button>
                      {s.status === "blocked"
                        ? <button className="btn sm" disabled={busy} onClick={() => act(s.id, { status: "active" })}>Blokdan chiqarish</button>
                        : <button className="btn danger sm" disabled={busy} onClick={() => act(s.id, { status: "blocked" })}>Bloklash</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
