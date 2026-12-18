import { useEffect, useState } from "react";
import { Bell, Check, ChevronDown, Landmark, X } from "lucide-react";
import { api, fmtDate, fmtSum, type InvoiceV, type NoticeV } from "../api";
import type { PageProps } from "../App";
import { Empty, Err, PageTop, resultPill, useAction, useLive } from "../ui";

const NEEDS = ["ambiguous", "pending_admin", "late", "already_paid", "unmatched", "no_card"];

/** Bank xabarlari tarixi. onlyProblems = qo'ng'iroqcha: faqat tekshirish kerak bo'lganlar */
export function History({ nav, onlyProblems }: PageProps & { onlyProblems?: boolean }) {
  const [notices, setNotices] = useState<NoticeV[] | null>(null);
  const [invoices, setInvoices] = useState<InvoiceV[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [pick, setPick] = useState("");
  const { busy, error, run } = useAction();

  const load = () => run(async () => {
    const [n, i] = await Promise.all([api<NoticeV[]>("/api/notices"), api<InvoiceV[]>("/api/invoices")]);
    setNotices(n);
    setInvoices(i);
  });
  useEffect(() => { load(); }, []);
  // Ochiq xabar bo'lmasa (admin tanlov qilmayotgan bo'lsa) o'zi yangilanadi
  useLive(() => { if (open === null) Promise.all([api<NoticeV[]>("/api/notices"), api<InvoiceV[]>("/api/invoices")]).then(([n, i]) => { setNotices(n); setInvoices(i); }).catch(() => undefined); });

  const accept = (id: number) => run(async () => {
    await api(`/api/notices/${id}/accept`, { body: { invoiceId: Number(pick) } });
    setOpen(null);
    await load();
  });
  const reject = (id: number) => run(async () => {
    await api(`/api/notices/${id}/reject`, { body: {} });
    setOpen(null);
    await load();
  });

  const candidates = (n: NoticeV) => {
    const a = n.amount ? Math.trunc(Number(n.amount)) : -1;
    return invoices.filter((i) => i.status !== "paid" && (i.id === n.invoiceId || i.uniqueAmount === a || i.baseAmount === a));
  };
  const list = (notices ?? []).filter((n) => !onlyProblems || NEEDS.includes(n.result));

  return (
    <>
      <PageTop title={onlyProblems ? "Tekshirish kerak" : "Tarix"} onBack={nav.back} />
      <Err msg={error} />
      <div className="glass panel">
        {notices === null ? <p className="hint center m0">Yuklanmoqda…</p> : !list.length ? (
          onlyProblems
            ? <Empty icon={<Bell size={30} />} title="Hammasi joyida" text="Tekshirishingiz kerak bo'lgan to'lov yo'q." />
            : <Empty icon={<Landmark size={30} />} title="Bank xabari hali kelmagan" text="Kartangizga pul tushganda CardXabar/HUMOcard xabari shu yerda ko'rinadi." />
        ) : (
          <div className="list">
            {list.map((n) => {
              const isOpen = open === n.id;
              const actionable = NEEDS.includes(n.result);
              return (
                <div key={n.id}>
                  <button className="item" style={{ width: "100%", background: "none", border: 0, textAlign: "left" }}
                    aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? null : n.id); setPick(String(n.invoiceId ?? "")); }}>
                    <span className="item-ic"><Landmark size={18} /></span>
                    <div className="item-main">
                      <div className="item-title">{n.amount ? `+${fmtSum(n.amount)} so'm` : "Summa yo'q"}</div>
                      <div className="item-sub">{fmtDate(n.createdAt)}{n.cardLast4 ? ` · *${n.cardLast4}` : ""}{n.source === "forward" ? " · forward" : ""}</div>
                    </div>
                    <div className="item-end">{resultPill(n.result)}</div>
                    <ChevronDown size={18} style={{ transform: isOpen ? "rotate(180deg)" : "none", color: "var(--muted)" }} />
                  </button>
                  {isOpen && (
                    <div style={{ paddingBottom: 14 }}>
                      <pre className="raw">{n.text}</pre>
                      {actionable && (
                        <>
                          <div className="field">
                            <label htmlFor={`p${n.id}`}>Qaysi buyurtmaga yozilsin</label>
                            <select id={`p${n.id}`} className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
                              <option value="">— tanlang —</option>
                              {candidates(n).map((i) => (
                                <option key={i.id} value={i.id}>{i.ref} · {fmtSum(i.uniqueAmount)} so'm · {i.customerName || "mijoz"}</option>
                              ))}
                            </select>
                          </div>
                          <div className="btn-row" style={{ margin: "12px 0 0" }}>
                            <button className="btn primary sm" disabled={busy || !pick} onClick={() => accept(n.id)}><Check size={18} />Qabul qilish</button>
                            <button className="btn danger sm" disabled={busy} onClick={() => reject(n.id)}><X size={18} />Rad etish</button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
