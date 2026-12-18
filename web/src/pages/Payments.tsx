import { useEffect, useState } from "react";
import { api, fmtDate, fmtSum, type InvoiceV, type NoticeV } from "../api";
import { Err, invoiceBadge, resultBadge, useAction } from "../ui";

const ACTIONABLE = ["ambiguous", "pending_admin", "late", "already_paid", "unmatched", "no_card"];

export function Payments() {
  const [view, setView] = useState<"invoices" | "notices">("invoices");
  const [invoices, setInvoices] = useState<InvoiceV[]>([]);
  const [notices, setNotices] = useState<NoticeV[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [pick, setPick] = useState<string>("");
  const { busy, error, run } = useAction();

  const load = () => run(async () => {
    const [i, n] = await Promise.all([api<InvoiceV[]>("/api/invoices"), api<NoticeV[]>("/api/notices")]);
    setInvoices(i);
    setNotices(n);
  });
  useEffect(() => { load(); }, []);

  const accept = (noticeId: number) => run(async () => {
    await api(`/api/notices/${noticeId}/accept`, { body: { invoiceId: Number(pick) } });
    setOpen(null);
    await load();
  });
  const reject = (noticeId: number) => run(async () => {
    await api(`/api/notices/${noticeId}/reject`, { body: {} });
    setOpen(null);
    await load();
  });

  const candidates = (n: NoticeV) => invoices.filter((i) => i.status !== "paid" &&
    (n.invoiceId === i.id || (n.amount && (i.uniqueAmount === Math.trunc(Number(n.amount)) || i.baseAmount === Math.trunc(Number(n.amount))))));

  return (
    <>
      <div className="row" style={{ margin: "4px 4px 12px" }}>
        <h1 style={{ margin: 0 }}>To'lovlar</h1>
        <button className="ghost" onClick={load} disabled={busy}>↻</button>
      </div>
      <div className="row" style={{ marginBottom: 10 }}>
        <button className={view === "invoices" ? "" : "ghost"} style={{ flex: 1 }} onClick={() => setView("invoices")}>Hisoblar</button>
        <button className={view === "notices" ? "" : "ghost"} style={{ flex: 1 }} onClick={() => setView("notices")}>Bank xabarlari</button>
      </div>
      <Err msg={error} />

      {view === "invoices" && (
        <div className="card">
          {!invoices.length && <p className="hint center">Hali hisob yo'q</p>}
          {invoices.map((i) => (
            <div key={i.id} className="list-item">
              <div className="row">
                <b className="mono">{i.ref}</b>
                {invoiceBadge(i.status)}
              </div>
              <div className="row hint">
                <span>{fmtSum(i.uniqueAmount)} so'm{i.paidAmount != null && i.paidAmount !== i.uniqueAmount ? ` · tushdi ${fmtSum(i.paidAmount)}` : ""}</span>
                <span>{i.confirmedBy ? (i.confirmedBy === "auto" ? "avto" : "qo'lda") + " · " : ""}{fmtDate(i.paidAt ?? i.createdAt)}</span>
              </div>
              {i.customerName && <div className="hint">{i.customerName}</div>}
            </div>
          ))}
        </div>
      )}

      {view === "notices" && (
        <div className="card">
          {!notices.length && <p className="hint center">Hali bank xabari kelmagan</p>}
          {notices.map((n) => (
            <div key={n.id} className="list-item">
              <div className="row" onClick={() => { setOpen(open === n.id ? null : n.id); setPick(String(n.invoiceId ?? "")); }} style={{ cursor: "pointer" }}>
                <b>{n.amount ? fmtSum(n.amount) + " so'm" : "—"}</b>
                {resultBadge(n.result)}
              </div>
              <div className="hint">{fmtDate(n.createdAt)}{n.cardLast4 ? ` · *${n.cardLast4}` : ""}{n.source === "forward" ? " · forward" : ""}</div>
              {open === n.id && (
                <>
                  <pre>{n.text}</pre>
                  {ACTIONABLE.includes(n.result) && (
                    <>
                      <label>Qaysi hisobga yozilsin</label>
                      <select value={pick} onChange={(e) => setPick(e.target.value)}>
                        <option value="">— tanlang —</option>
                        {candidates(n).map((i) => (
                          <option key={i.id} value={i.id}>{i.ref} · {fmtSum(i.uniqueAmount)} · {i.status}</option>
                        ))}
                      </select>
                      <div className="row" style={{ marginTop: 10 }}>
                        <button style={{ flex: 1 }} disabled={busy || !pick} onClick={() => accept(n.id)}>✅ Qabul qilish</button>
                        <button className="ghost" style={{ flex: 1 }} disabled={busy} onClick={() => reject(n.id)}>❌ Rad etish</button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
