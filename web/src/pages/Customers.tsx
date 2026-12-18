import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { api, fmtDate, fmtSum, type Customer } from "../api";
import type { PageProps } from "../App";
import { Empty, Err, PageTop, useAction } from "../ui";

export function Customers({ nav }: PageProps) {
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [q, setQ] = useState("");
  const { error, run } = useAction();

  useEffect(() => { run(async () => setRows(await api<Customer[]>("/api/customers"))); }, []);

  const list = (rows ?? []).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || String(c.tgId).includes(q));

  return (
    <>
      <PageTop title="Mijozlar" onBack={nav.back} />
      {!!rows?.length && (
        <input className="input" placeholder="Ism yoki Telegram ID" value={q} onChange={(e) => setQ(e.target.value)}
          style={{ marginBottom: 14 }} aria-label="Mijozni qidirish" />
      )}
      <Err msg={error} />
      <div className="glass panel">
        {rows === null ? <p className="hint center m0">Yuklanmoqda…</p> : !list.length ? (
          <Empty icon={<Users size={30} />} title={q ? "Topilmadi" : "Hali mijoz yo'q"} text={q ? undefined : "Havolani ochgan har bir mijoz shu yerda ko'rinadi."} />
        ) : (
          <div className="list">
            {list.map((c) => (
              <div className="item" key={c.tgId}>
                <span className="item-ic" style={{ fontWeight: 800 }}>{(c.name || "?").slice(0, 1).toUpperCase()}</span>
                <div className="item-main">
                  <div className="item-title">{c.name || "Ismsiz"}</div>
                  <div className="item-sub">ID {c.tgId} · oxirgi {fmtDate(c.lastAt)}</div>
                </div>
                <div className="item-end">
                  <div className="amount">{fmtSum(c.paidSum)}</div>
                  <div className="hint">{c.paidCount} / {c.invoiceCount} to'langan</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
