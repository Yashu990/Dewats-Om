import type { DemoOverdue, DemoSystem } from "../../demo/data";
import { complianceOver, weeklyAverage } from "../../demo/trends";
import { BarList, ChartCard, TrendLine } from "./charts";

/**
 * The three dashboard charts, all for the filtered systems and period:
 * compliance week by week, overdue tasks by escalation day, systems ranked by compliance.
 */

export const GOOD = 0.85;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const pts = (d: number) => { const n = Math.abs(Math.round(d * 100)); return `${n} pt${n === 1 ? "" : "s"}`; };
const TIERS = ["Day 0", "Day 1", "Day 2", "Day 3+"];
const TIER_WHO = ["Operator and supervisor", "Supervisor reminded", "Block / ULB and District", "State"];

export function PerformanceCharts({ systems, overdue, weeks, rangeLabel }: { systems: DemoSystem[]; overdue: DemoOverdue[]; weeks: number; rangeLabel: string }) {
  const active = systems.filter((s) => s.status === "monitoring_active");
  const trend = weeklyAverage(active, weeks);
  const first = trend[0]?.value ?? 0;
  const last = trend.at(-1)?.value ?? 0;
  const ids = new Set(systems.map((s) => s.id));
  const od = overdue.filter((o) => ids.has(o.systemId));
  const tiers = TIERS.map((_, i) => od.filter((o) => Math.min(3, o.ageWorkingDays) === i).length);
  const late = tiers[2]! + tiers[3]!;
  const ranked = active.map((s) => ({ s, c: complianceOver(s, weeks)! })).sort((a, b) => a.c.now - b.c.now);
  const below = ranked.filter((r) => r.c.now < GOOD);
  const trendWord = (d: number) => (Math.round(d * 100) === 0 ? "no change" : `${d > 0 ? "up" : "down"} ${pts(d)}`);

  return (
    <div className="charts">
      <ChartCard title="Task compliance, week by week" sample
        summary={trend.length ? `Average ${pct(last)} in the latest week, ${trendWord(last - first)} since the start of the ${rangeLabel}. ${pct(GOOD)} or more is good.` : "No systems monitoring in this selection."}
        table={{ head: ["Week ending", "Compliance"], rows: trend.map((p) => [p.weekEnding, pct(p.value)]) }}>
        <TrendLine points={trend} reference={{ value: GOOD, label: pct(GOOD) }} label="Average task compliance per week" />
      </ChartCard>

      <ChartCard title="Overdue tasks by escalation day"
        summary={od.length ? `${od.length} task${od.length === 1 ? "" : "s"} overdue now; ${late} reached Day 2 or later, when Block / ULB and District officials are told.` : "Nothing overdue in this selection."}
        table={{ head: ["Escalation day", "Who is told", "Overdue tasks"], rows: TIERS.map((t, i) => [t, TIER_WHO[i]!, tiers[i]!]) }}>
        <BarList label="Overdue tasks by escalation day" max={Math.max(1, ...tiers)}
          rows={TIERS.map((t, i) => ({ key: t, label: t, sub: TIER_WHO[i], value: tiers[i]!, display: String(tiers[i]), to: "/escalations", tip: `${tiers[i]} overdue at ${t}. Open the escalation queue.` }))} />
      </ChartCard>

      <ChartCard title="Systems by compliance, lowest first" sample
        summary={ranked.length ? `${below.length} of ${ranked.length} system${ranked.length === 1 ? "" : "s"} below ${pct(GOOD)} over the ${rangeLabel}${below[0] ? `; lowest is ${below[0].s.siteCode} at ${pct(below[0].c.now)}` : ""}.` : "No systems monitoring in this selection."}
        table={{ head: ["Site", "Name", "Compliance", "Previous period", "Overdue"], rows: ranked.map(({ s, c }) => [s.siteCode, s.name, pct(c.now), c.before === null ? "—" : pct(c.before), s.overdue]) }}>
        <BarList label="Systems by compliance, lowest first" max={1} reference={{ value: GOOD, label: `${pct(GOOD)} good` }}
          rows={ranked.map(({ s, c }) => ({
            key: s.id, label: s.siteCode, sub: s.name, value: c.now, display: pct(c.now), to: `/systems/${s.id}`,
            tip: `${c.before === null ? "No earlier period" : `${trendWord(c.now - c.before)} on the period before`} · ${s.overdue} overdue`,
          }))} />
      </ChartCard>
    </div>
  );
}
