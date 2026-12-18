import { useEffect, useState } from "react";
import { api, fmtDay, fmtSum } from "../api";
import { Err, useAction } from "../ui";

interface Row {
  id: number; code: string; title: string; ownerTgId: number; status: string;
  subUntil: number; active: boolean; userbotOk: boolean; paidCount: number;
}

export function Admin() {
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
      <h1>Platforma</h1>
      <Err msg={error} />
      {data && (
        <>
          <div className="card">
            <div className="row"><span>Do'konlar</span><b>{data.shops.length}</b></div>
            <div className="row"><span>Faol</span><b>{data.shops.filter((s) => s.active).length}</b></div>
            <div className="row"><span>Obuna daromadi</span><b>{fmtSum(data.revenue)} so'm</b></div>
          </div>
          <div className="card">
            {data.shops.map((s) => (
              <div key={s.id} className="list-item">
                <div className="row">
                  <b>{s.title}</b>
                  <span className={`badge ${s.status === "blocked" ? "bad" : s.active ? "ok" : "warn"}`}>
                    {s.status === "blocked" ? "Blok" : s.active ? "Faol" : "Tugagan"}
                  </span>
                </div>
                <div className="hint">
                  {s.code} · ega {s.ownerTgId} · {fmtDay(s.subUntil)} gacha · {s.paidCount} to'lov · userbot {s.userbotOk ? "✓" : "✗"}
                </div>
                <div className="row" style={{ marginTop: 6, justifyContent: "flex-start" }}>
                  <button className="ghost" disabled={busy} onClick={() => act(s.id, { addDays: 30 })}>+30 kun</button>
                  {s.status === "blocked"
                    ? <button className="ghost" disabled={busy} onClick={() => act(s.id, { status: "active" })}>Blokdan chiqarish</button>
                    : <button className="ghost" disabled={busy} onClick={() => act(s.id, { status: "blocked" })}>Bloklash</button>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
