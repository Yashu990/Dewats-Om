import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Badge } from "../../ui";
import "./charts.css";

/**
 * Small hand-built charts for the staff dashboards (no chart library: three forms, light only).
 * One series each, so no legend: the title names it. One warm series colour (validated: chroma,
 * lightness band, ≥3:1 on the card surface), recessive hairline grid, hover and keyboard readouts,
 * a written summary, and a table view so no value depends on hovering or on colour.
 */

const pct = (v: number) => `${Math.round(v * 100)}%`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function ChartCard({ title, summary, sample, table, children }: {
  title: string; summary: string; sample?: boolean; table: { head: string[]; rows: (string | number)[][] }; children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <section className="chart card" aria-labelledby={`${id}-t`}>
      <div className="chart__head">
        <div className="stack-sm">
          <h3 id={`${id}-t`} className="chart__title">{title}</h3>
          <p className="small muted chart__summary">{summary}</p>
        </div>
        <div className="row">
          {sample && <Badge>Sample data</Badge>}
          <button type="button" className="chart__toggle" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>{asTable ? "Show chart" : "Show as table"}</button>
        </div>
      </div>
      {asTable ? (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">{title}</caption>
            <thead><tr>{table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, n) => <tr key={n}>{r.map((c, i) => <td key={i} className={i ? "num small" : "small"}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : children}
    </section>
  );
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Weekly line with a reference line (e.g. "85% good"), crosshair readout and arrow-key stepping. */
export function TrendLine({ points, reference, label }: { points: { weekEnding: string; value: number }[]; reference?: { value: number; label: string }; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 220, L = 40, R = 48, T = 12, B = 28;
  const n = points.length;
  if (!n) return <p className="muted small">No systems monitoring in this selection.</p>;
  const x = (i: number) => (n === 1 ? L + (width - L - R) / 2 : L + (i * (width - L - R)) / (n - 1));
  const y = (v: number) => T + (1 - v) * (H - T - B);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(n - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const xLabels = n <= 6 ? points.map((_, i) => i) : [0, Math.round((n - 1) / 2), n - 1];
  const last = points[n - 1]!;
  // A period change can shorten the series under a remembered hover: forget it rather than read past the end.
  const h = hover !== null && hover < n ? hover : null;
  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * width;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  };
  return (
    <div ref={ref} className="tl">
      <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" tabIndex={0}
        aria-label={`${label}. ${points.length} weeks, from ${pct(points[0]!.value)} to ${pct(last.value)}. Use the left and right arrow keys to read each week.`}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onFocus={() => setHover(n - 1)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") { e.preventDefault(); setHover((v) => Math.max(0, (v !== null && v < n ? v : n - 1) - 1)); }
          if (e.key === "ArrowRight") { e.preventDefault(); setHover((v) => Math.min(n - 1, (v !== null && v < n ? v : n - 1) + 1)); }
        }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={width - R} y1={y(t)} y2={y(t)} className="tl__grid" />
            <text x={L - 8} y={y(t)} className="tl__tick" textAnchor="end" dominantBaseline="middle">{pct(t)}</text>
          </g>
        ))}
        {xLabels.map((i) => <text key={i} x={x(i)} y={H - 8} className="tl__tick" textAnchor={n > 1 && i === 0 ? "start" : n > 1 && i === n - 1 ? "end" : "middle"}>{shortDate(points[i]!.weekEnding)}</text>)}
        {reference && <>
          <line x1={L} x2={width - R} y1={y(reference.value)} y2={y(reference.value)} className="tl__ref" />
          <text x={L - 8} y={y(reference.value)} className="tl__tick tl__reflabel" textAnchor="end" dominantBaseline="middle">{reference.label}</text>
        </>}
        <path d={area} className="tl__area" />
        <path d={line} className="tl__line" />
        {h !== null && <line x1={x(h)} x2={x(h)} y1={T} y2={H - B} className="tl__cross" />}
        <circle cx={x(h ?? n - 1)} cy={y((h === null ? last : points[h]!).value)} r={4} className="tl__dot" />
        {h === null && <text x={x(n - 1) + 8} y={y(last.value)} className="tl__end" dominantBaseline="middle">{pct(last.value)}</text>}
      </svg>
      {h !== null && (
        <div className="tip" role="status" style={{ left: Math.min(width - 150, Math.max(0, x(h) - 70)), top: Math.max(0, y(points[h]!.value) - 64) }}>
          <strong>{pct(points[h]!.value)}</strong>
          <span className="caption">Week ending {shortDate(points[h]!.weekEnding)}</span>
        </div>
      )}
    </div>
  );
}

export interface BarRow { key: string; label: string; sub?: string; value: number; display: string; to?: string; tip?: string }

/** Horizontal bars from one baseline, value at the tip, optional reference line; each bar is focusable. */
export function BarList({ rows, max, reference, label }: { rows: BarRow[]; max: number; reference?: { value: number; label: string }; label: string }) {
  const [active, setActive] = useState<string | null>(null);
  if (!rows.length) return <p className="muted small">Nothing to show for this selection.</p>;
  const w = (v: number) => `${max ? Math.max(0, Math.min(100, (v / max) * 100)) : 0}%`;
  return (
    <div className="bars" role="list" aria-label={label}>
      {reference && (
        <div className="bars__refrow" aria-hidden>
          <span />
          <div className="bars__lane bars__lane--ref"><span className="bars__ref caption" style={{ left: w(reference.value) }}>{reference.label}</span></div>
        </div>
      )}
      {rows.map((r) => {
        const body = (
          <>
            <span className="bars__label"><span className="small strong">{r.label}</span>{r.sub && <span className="caption">{r.sub}</span>}</span>
            <span className="bars__lane">
              {reference && <span className="bars__refline" style={{ left: w(reference.value) }} />}
              {r.value > 0 && <span className={`bars__bar${active === r.key ? " bars__bar--on" : ""}`} style={{ width: w(r.value) }} />}
              <span className="bars__val small" style={{ left: r.value > 0 ? `calc(${w(r.value)} + 6px)` : 0 }}>{r.display}</span>
            </span>
            {r.tip && <span className="sr-only">. {r.tip}</span>}
            {active === r.key && r.tip && <span className="tip tip--bar" aria-hidden>{r.tip}</span>}
          </>
        );
        const handlers = { onPointerEnter: () => setActive(r.key), onPointerLeave: () => setActive(null), onFocus: () => setActive(r.key), onBlur: () => setActive(null) };
        return (
          <div key={r.key} role="listitem" className="bars__row">
            {r.to
              ? <Link to={r.to} className="bars__hit" {...handlers}>{body}</Link>
              : <div className="bars__hit" tabIndex={0} {...handlers}>{body}</div>}
          </div>
        );
      })}
    </div>
  );
}
