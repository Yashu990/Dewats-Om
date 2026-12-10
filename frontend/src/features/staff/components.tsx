import type { ReactNode } from "react";
import { Link } from "react-router";
import { Badge, Icon, type IconName } from "../../ui";
import { SYSTEMS, type DemoSystem, type Mode } from "../../demo/data";
import "./staff.css";

export const systemById = (id: string) => SYSTEMS.find((s) => s.id === id)!;

export function PageHead({ overline, title, intro, actions }: { overline?: string; title: string; intro?: string; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div className="stack-sm">
        {overline && <span className="overline">{overline}</span>}
        <h1>{title}</h1>
        {intro && <p className="muted">{intro}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}

export function StatTile({ label, value, hint, tone, to, href, icon }: {
  label: string; value: ReactNode; hint?: string; tone?: "error" | "warning" | "success"; to?: string; icon?: IconName;
  /** In-page anchor (e.g. "#problems"); `to` is for other pages. */
  href?: string;
}) {
  const body = (
    <>
      <div className="stat__label">{icon && <Icon name={icon} size={16} />}{label}</div>
      <div className={`stat__value${tone ? ` stat__value--${tone}` : ""}`}>{value}</div>
      {hint && <div className="caption">{hint}</div>}
    </>
  );
  if (href) return <a href={href} className="stat card card--interactive">{body}</a>;
  return to ? <Link to={to} className="stat card card--interactive">{body}</Link> : <div className="stat card">{body}</div>;
}

export function Section({ title, link, children }: { title: string; link?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section__head">
        <h2>{title}</h2>
        {link && <Link to={link.to} className="small">{link.label} →</Link>}
      </div>
      {children}
    </section>
  );
}

/** Operators see the mode as a name only; staff see it as a badge (design doc "Operating modes"). */
export function ModeBadge({ mode }: { mode: Mode }) {
  const tone = mode === "normal" ? "success" : mode === "overloaded" ? "error" : "warning";
  return <Badge tone={tone}>{mode[0]!.toUpperCase() + mode.slice(1)}</Badge>;
}

/** Staleness badge with last sync time (design doc: "shows on every dashboard tier"). */
export function SyncBadge({ at }: { at: string }) {
  const hours = (Date.now() - new Date(at).getTime()) / 3_600_000;
  const text = hours < 1 ? `${Math.max(1, Math.round(hours * 60))} min ago` : hours < 48 ? `${Math.round(hours)} h ago` : `${Math.round(hours / 24)} days ago`;
  const tone = hours > 72 ? "error" : hours > 24 ? "warning" : "neutral";
  return <Badge tone={tone}>Synced {text}</Badge>;
}

export function Compliance({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const color = pct >= 85 ? "var(--color-success)" : pct >= 65 ? "var(--color-warning)" : "var(--color-error)";
  return (
    <div className="compliance">
      <div className="compliance__track"><div className="compliance__fill" style={{ width: `${pct}%`, background: color }} /></div>
      <span className="small">{pct}%</span>
    </div>
  );
}

/** Systems list (design doc "Supervisor dashboard" → Systems list); higher tiers see it filtered to their jurisdiction. */
export function SystemsTable({ systems, showArea, compliance, complianceLabel = "Compliance (30 d)" }: {
  systems: DemoSystem[]; showArea?: boolean;
  /** Compliance for the period the page is filtered to; defaults to the last 30 days. */
  compliance?: (s: DemoSystem) => number | null; complianceLabel?: string;
}) {
  if (!systems.length) return <p className="muted small">No systems match these filters.</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Site</th>
            {showArea && <th>Area</th>}
            <th>Type</th>
            <th className="num">Capacity</th>
            <th>Mode</th>
            <th>Last sync</th>
            <th>{complianceLabel}</th>
            <th className="num">Open problems</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {systems.map((s) => (
            <tr key={s.id} className={s.overdue > 0 ? "row--overdue" : "row--ok"}>
              <td>
                <Link to={`/systems/${s.id}`} className="strong">{s.siteCode}</Link>
                <div className="caption">{s.name}</div>
              </td>
              {showArea && <td className="small">{s.district}<div className="caption">{s.block}</div></td>}
              <td className="small">{s.type === "dewats" ? "DEWATS" : "Greywater"}</td>
              <td className="num small">{s.capacityKld} KLD</td>
              <td><ModeBadge mode={s.mode} /></td>
              <td><SyncBadge at={s.lastSyncAt} /></td>
              <td>{s.status === "monitoring_active" ? <Compliance value={compliance?.(s) ?? s.compliance30d} /> : <span className="caption">Not active yet</span>}</td>
              <td className="num">{s.openProblems || "—"}</td>
              <td>
                {s.status !== "monitoring_active" ? <Badge tone="accent">Walk-through</Badge>
                  : s.overdue > 0 ? <Badge tone="error">{s.overdue} overdue</Badge> : <Badge tone="success">On track</Badge>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const TIER_LABEL = ["Day 0", "Day 1", "Day 2", "Day 3"];

export function TierBadge({ age }: { age: number }) {
  const tier = Math.min(age, 3);
  return <Badge tone={tier >= 2 ? "error" : tier === 1 ? "warning" : "neutral"}>{TIER_LABEL[tier]}</Badge>;
}

export const when = (iso: string) => {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min ago` : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
};
