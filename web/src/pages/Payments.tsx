import { useEffect, useState } from "react";
import { Check, Clock, CreditCard, Hourglass, Plus } from "lucide-react";
import { api, fmtDate, fmtSum, type InvoiceV } from "../api";
import type { PageProps } from "../App";
import { Empty, Err, PageTop, invoicePill, useAction, useLive } from "../ui";

type Filter = "all" | "paid" | "unpaid" | "expired";

export function Payments({ nav }: PageProps) {
  const [rows, setRows] = useState<InvoiceV[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const { error, run } = useAction();

  const load = () => api<InvoiceV[]>("/api/invoices").then(setRows);
  useEffect(() => { run(load); }, []);
  useLive(() => { load().catch(() => undefined); });

  const list = (rows ?? []).filter((r) => r.kind === "order" && (filter === "all" || r.status === filter));
  const icon = (s: string) => s === "paid" ? <Check size={19} color="var(--ok)" /> : s === "unpaid" ? <Hourglass size={19} color="var(--warn)" /> : <Clock size={19} color="var(--muted)" />;

  return (
    <>
      <PageTop title="To'lovlar" onBack={nav.back} />
      <div className="seg" role="tablist">
        {([["all", "Hammasi"], ["paid", "To'langan"], ["unpaid", "Kutilmoqda"], ["expired", "Tugagan"]] as [Filter, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <Err msg={error} />
      <div className="glass panel">
        {rows === null ? <p className="hint center m0">Yuklanmoqda…</p> : !list.length ? (
          <Empty icon={<CreditCard size={30} />} title="Hali to'lov yo'q" text="Mijozga havola yuboring — u ochgan hisoblar shu yerda ko'rinadi.">
            <button className="btn primary sm" onClick={() => nav.go("links")}><Plus size={18} />Havola yaratish</button>
          </Empty>
        ) : (
          <div className="list">
            {list.map((i) => (
              <div className="item" key={i.id}>
                <span className="item-ic">{icon(i.status)}</span>
                <div className="item-main">
                  <div className="item-title">{i.customerName || "Mijoz"} <span className="hint">· {i.ref}</span></div>
                  <div className="item-sub">
                    {fmtDate(i.paidAt ?? i.createdAt)}
                    {i.confirmedBy && (i.confirmedBy === "auto" ? " · avtomatik" : " · qo'lda")}
                  </div>
                </div>
                <div className="item-end">
                  <div className="amount">{fmtSum(i.paidAmount ?? i.uniqueAmount)}</div>
                  <div style={{ marginTop: 4 }}>{invoicePill(i.status)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
