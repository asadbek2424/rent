import { useEffect, useState } from "react";
import { api, fmtShort, fmtSum, type Stats as S } from "../api";
import type { PageProps } from "../App";
import { Err, PageTop, useAction } from "../ui";

const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const dayLabel = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

export function Stats({ nav }: PageProps) {
  const [days, setDays] = useState(14);
  const [s, setS] = useState<S | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { error, run } = useAction();

  useEffect(() => { run(async () => setS(await api<S>(`/api/stats?days=${days}`))); }, [days]);

  const daily = s?.daily ?? [];
  const sum = daily.reduce((a, d) => a + d.sum, 0);
  const count = daily.reduce((a, d) => a + d.count, 0);
  const max = Math.max(...daily.map((d) => d.sum), 1);
  const W = 340, H = 170, bw = W / Math.max(daily.length, 1);
  const sel = hover !== null ? daily[hover] : daily[daily.length - 1];

  return (
    <>
      <PageTop title="Statistika" onBack={nav.back} />
      <div className="seg" role="tablist">
        {[7, 14, 30].map((d) => (
          <button key={d} role="tab" aria-selected={days === d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>{d} kun</button>
        ))}
      </div>
      <Err msg={error} />

      <div className="glass panel">
        <div className="hero-label">{days} kunlik tushum</div>
        <div className="big-amount">{fmtSum(sum)} <span style={{ fontSize: 22 }}>so'm</span></div>
        <div className="hint m0">{sel ? `${dayLabel(sel.day)}: ${fmtSum(sel.sum)} so'm, ${sel.count} ta to'lov` : " "}</div>
        <svg className="chart mt" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${days} kunlik tushum grafigi`}
          onMouseLeave={() => setHover(null)}>
          <line x1="0" x2={W} y1={H} y2={H} stroke="var(--line-2)" />
          {daily.map((d, i) => {
            const h = (d.sum / max) * (H - 10);
            const on = hover === i || (hover === null && i === daily.length - 1);
            return (
              <g key={d.day} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
                <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
                <rect x={i * bw + bw * 0.2} y={H - Math.max(h, 2)} width={bw * 0.6} height={Math.max(h, 2)} rx={Math.min(5, bw * 0.3)}
                  fill={on ? "var(--accent)" : "color-mix(in srgb, var(--accent) 35%, transparent)"} />
              </g>
            );
          })}
          {daily.length > 0 && (
            <>
              <text x="0" y={H + 15} fontSize="11" fill="var(--muted)">{dayLabel(daily[0].day)}</text>
              <text x={W} y={H + 15} fontSize="11" fill="var(--muted)" textAnchor="end">{dayLabel(daily[daily.length - 1].day)}</text>
              <text x={W} y="11" fontSize="11" fill="var(--muted)" textAnchor="end">eng ko'p {fmtShort(max === 1 ? 0 : max)}</text>
            </>
          )}
        </svg>
      </div>

      <div className="kpis">
        <div className="glass kpi"><div className="stat-l">To'lovlar soni</div><div className="stat-v">{count}</div></div>
        <div className="glass kpi"><div className="stat-l">O'rtacha chek</div><div className="stat-v">{fmtShort(count ? Math.round(sum / count) : 0)}</div></div>
        <div className="glass kpi"><div className="stat-l">Jami, butun davr</div><div className="stat-v">{fmtShort(s?.totalPaid ?? 0)}</div></div>
        <div className="glass kpi"><div className="stat-l">Qo'shimcha so'mlar</div><div className="stat-v">{fmtSum(s?.extraProfit ?? 0)}</div></div>
      </div>
    </>
  );
}
