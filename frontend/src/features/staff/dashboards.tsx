import type { Role } from "@dewats/contracts";
import { Link } from "react-router";
import { Badge, Button, Card, Icon } from "../../ui";
import { JURISDICTION_LABEL, SYSTEMS, TIER_FROM, systemsFor, type DemoSystem } from "../../demo/data";
import { useDemo } from "../../demo/store";
import { showPhone, usePeople } from "../../demo/people";
import { useSession } from "../auth/session";
import { Compliance, PageHead, Section, StatTile, SystemsTable, TierBadge, systemById, when } from "./components";

const ROLE_NAME: Record<Role, string> = {
  cdd_admin: "CDD Admin", cdd_engineer: "CDD Engineer", operator: "Operator", supervisor: "Supervisor",
  block_ulb: "Block / ULB contact", district_admin: "District administrator", state_admin: "State administrator",
};

export function DashboardPage() {
  const { user } = useSession();
  if (!user) return null;
  switch (user.role) {
    case "supervisor": return <SupervisorDashboard />;
    case "cdd_admin": return <AdminDashboard />;
    case "cdd_engineer": return <EngineerDashboard />;
    default: return <OfficialDashboard role={user.role} />;
  }
}

// ── Supervisor: Day 0–1 escalations, review, inbox, alerts for supervised systems ──
function SupervisorDashboard() {
  const demo = useDemo();
  const systems = systemsFor("supervisor");
  const ids = new Set(systems.map((s) => s.id));
  const overdue = demo.overdue.filter((o) => ids.has(o.systemId));
  const inbox = demo.inbox.filter((i) => ids.has(i.systemId) && !i.resolved);
  const review = demo.review.filter((r) => ids.has(r.systemId));
  const alerts = demo.alerts.filter((a) => ids.has(a.systemId) && !a.resolved);
  const avg = systems.reduce((n, s) => n + s.compliance30d, 0) / systems.length;
  return (
    <div className="stack">
      <PageHead overline="Supervisor" title="Are tasks happening?" intro="Your systems, today. Handle Day 0–1 escalations, review completed work and act on flagged problems." />
      <div className="stats">
        <StatTile icon="alert" label="Overdue tasks" value={overdue.length} tone={overdue.length ? "error" : "success"} hint="Escalation queue" to="/escalations" />
        <StatTile icon="check" label="Waiting for review" value={review.length} tone={review.length ? "warning" : undefined} hint="Accept or return" to="/review" />
        <StatTile icon="inbox" label="Inbox" value={inbox.length} tone={inbox.length ? "warning" : undefined} hint="Voice-notes and problem flags" to="/inbox" />
        <StatTile icon="bell" label="Open alerts" value={alerts.length} hint="Readings, overrides, sync" to="/alerts" />
        <StatTile icon="dashboard" label="Compliance (30 d)" value={`${Math.round(avg * 100)}%`} hint={`${systems.length} systems`} to="/systems" />
      </div>
      <Section title="Systems you supervise" link={{ to: "/systems", label: "All systems" }}>
        <SystemsTable systems={systems} />
      </Section>
      <div className="cols">
        <Section title="Escalation queue" link={{ to: "/escalations", label: "Open queue" }}>
          <OverdueList items={overdue.slice(0, 5)} />
        </Section>
        <Section title="Flagged problems" link={{ to: "/inbox", label: "Inbox" }}>
          <div className="list">
            {inbox.slice(0, 4).map((i) => (
              <Card key={i.id}>
                <div className="item">
                  <div className="item__main">
                    <div className="row wrap">
                      <Badge tone={i.kind === "problem_flag" ? "error" : "accent"}>{i.kind === "problem_flag" ? i.symptom : "Voice-note"}</Badge>
                      <span className="caption">{systemById(i.systemId).siteCode} · {i.module} · {when(i.at)}</span>
                    </div>
                    <p className="small">{i.transcript.status === "done" ? i.transcript.english : "Transcript pending"}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}

// ── CDD Admin: set-up, people, catalogue, audit ──
function AdminDashboard() {
  const demo = useDemo();
  const { user } = useSession();
  const active = SYSTEMS.filter((s) => s.status === "monitoring_active").length;
  const pending = SYSTEMS.filter((s) => s.status !== "monitoring_active");
  const pastSupport = SYSTEMS.filter((s) => new Date(s.supportEndsOn) < new Date());
  const ending = SYSTEMS.filter((s) => { const d = (new Date(s.supportEndsOn).getTime() - Date.now()) / 86_400_000; return d >= 0 && d <= 60; });
  const people = usePeople().filter((u) => u.active);
  const noPin = people.filter((u) => !u.pinSet);
  const noWa = people.filter((u) => !u.whatsapp);
  return (
    <div className="stack">
      <PageHead overline="CDD Admin" title="Programme set-up" intro="Systems, people, the task catalogue and reference pictures, templates and defaults."
        actions={<><Link to="/onboarding" className="btn btn--primary btn--md"><Icon name="plus" />Register system</Link><Link to="/users" className="btn btn--secondary btn--md"><Icon name="users" />Add user</Link></>} />
      <div className="stats">
        <StatTile icon="modules" label="Systems" value={SYSTEMS.length} hint={`${active} monitoring active`} to="/systems" />
        <StatTile icon="plus" label="Awaiting walk-through" value={pending.length} tone={pending.length ? "warning" : undefined} hint="Registered, not active" to="/systems" />
        <StatTile icon="book" label="Catalogue proposals" value={demo.proposals.length} tone={demo.proposals.length ? "warning" : undefined} hint="From CDD Engineer" to="/catalogue" />
        <StatTile icon="users" label="Users" value={people.length} hint={`${noPin.length} without PIN yet`} to="/users" />
        <StatTile icon="shield" label="Support ending ≤ 60 d" value={ending.length} hint={`${pastSupport.length} past support (view-only)`} to="/systems" />
      </div>
      <div className="cols">
        <Section title="Catalogue changes to approve" link={{ to: "/catalogue", label: "Catalogue" }}>
          <div className="list">
            {demo.proposals.length === 0 && <p className="muted small">Nothing to approve.</p>}
            {demo.proposals.map((p) => (
              <Card key={p.id}>
                <div className="item">
                  <div className="item__main">
                    <strong>{p.task}</strong>
                    <span className="small">{p.change}</span>
                    <span className="caption">{p.by} · {when(p.at)}</span>
                  </div>
                  <div className="item__actions">
                    <Button size="sm" onClick={() => demo.decideProposal(p.id, true, user!.name)}>Approve</Button>
                    <Button size="sm" variant="secondary" onClick={() => demo.decideProposal(p.id, false, user!.name)}>Reject</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Section>
        <Section title="Hand-over and CDD support period">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Site</th><th>Support ends</th><th>CDD access</th></tr></thead>
              <tbody>
                {SYSTEMS.map((s) => {
                  const past = new Date(s.supportEndsOn) < new Date();
                  return (
                    <tr key={s.id}>
                      <td><Link to={`/systems/${s.id}`} className="strong">{s.siteCode}</Link></td>
                      <td className="small">{s.supportEndsOn}</td>
                      <td>{past ? <Badge tone="warning">View-only</Badge> : <Badge tone="success">Full</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      </div>
      <div className="cols">
        <Section title="People to follow up">
          <div className="list">
            {noPin.map((u) => <Card key={u.phone}><span className="small"><strong>{u.name}</strong> has not set a PIN yet ({showPhone(u.phone)})</span></Card>)}
            {noWa.map((u) => <Card key={u.phone + "wa"}><span className="small"><strong>{u.name}</strong> has no WhatsApp consent: in-app notifications only</span></Card>)}
          </div>
        </Section>
        <Section title="Shortcuts">
          <div className="list">
            <Link to="/settings" className="card card--interactive"><div className="row"><Icon name="settings" /><span><strong>Global defaults, WhatsApp templates, languages</strong></span></div></Link>
            <Link to="/help/pictures" className="card card--interactive"><div className="row"><Icon name="picture" /><span><strong>Reference picture library</strong></span></div></Link>
            <Link to="/audit" className="card card--interactive"><div className="row"><Icon name="list" /><span><strong>Full audit trail</strong></span></div></Link>
            <Link to="/export" className="card card--interactive"><div className="row"><Icon name="file" /><span><strong>Data export</strong></span></div></Link>
            <Link to="/overrides" className="card card--interactive"><div className="row"><Icon name="shield" /><span><strong>Overrides</strong></span></div></Link>
          </div>
        </Section>
      </div>
    </div>
  );
}

// ── CDD Engineer: technical performance ──
function EngineerDashboard() {
  const demo = useDemo();
  const technical = demo.alerts.filter((a) => a.technical && !a.resolved);
  const planned = demo.longTasks.filter((t) => !t.done);
  const soon = planned.filter((t) => !t.vendorBooked && (new Date(t.due).getTime() - Date.now()) / 86_400_000 <= 30);
  return (
    <div className="stack">
      <PageHead overline="CDD Engineer" title="Plant performance" intro="Technical alerts, upcoming desludging and servicing, per-system parameters and lab reports." />
      <div className="stats">
        <StatTile icon="bell" label="Technical alerts" value={technical.length} tone={technical.length ? "error" : "success"} hint="Sludge, pressure, flow, UV, pumps" to="/alerts" />
        <StatTile icon="wrench" label="To book, due ≤ 30 d" value={soon.length} tone={soon.length ? "warning" : undefined} hint="Vendor not booked yet" to="/maintenance" />
        <StatTile icon="modules" label="Overloaded systems" value={SYSTEMS.filter((s) => s.mode === "overloaded").length} hint="Load above design flow" to="/systems" />
        <StatTile icon="file" label="Lab reports" value={demo.reports.length} hint={`${SYSTEMS.filter((s) => !s.lastReportOn).length} systems never reported`} to="/reports" />
      </div>
      <div className="cols">
        <Section title="Technical alerts to act on" link={{ to: "/alerts", label: "All alerts" }}>
          <div className="list">
            {technical.map((a) => (
              <Card key={a.id} selected>
                <div className="item__main">
                  <strong>{a.title}</strong>
                  <span className="small muted">{a.detail}</span>
                  <span className="caption">{systemById(a.systemId).siteCode} · {when(a.at)}</span>
                </div>
              </Card>
            ))}
          </div>
        </Section>
        <Section title="Desludging, media cleaning, servicing" link={{ to: "/maintenance", label: "Planning" }}>
          <div className="list">
            {planned.map((t) => (
              <Card key={t.id}>
                <div className="item">
                  <div className="item__main">
                    <strong>{t.task}</strong>
                    <span className="caption">{systemById(t.systemId).siteCode} · {t.module} · due {t.due} · {t.raisedBy}</span>
                  </div>
                  {t.vendorBooked ? <Badge tone="success">Vendor booked</Badge> : <Badge tone="warning">Book vendor</Badge>}
                </div>
              </Card>
            ))}
          </div>
        </Section>
      </div>
      <Section title="All systems" link={{ to: "/systems", label: "Tune parameters" }}>
        <SystemsTable systems={SYSTEMS} showArea />
      </Section>
    </div>
  );
}

// ── Block / ULB, District, State: roll-ups for their jurisdiction ──
/** Roll-up level: a Block official compares GPs / wards, a District admin blocks, the State districts. */
const ROLLUP: Partial<Record<Role, { key: keyof DemoSystem; label: string }>> = {
  block_ulb: { key: "village", label: "GP / ward" },
  district_admin: { key: "block", label: "Block / ULB" },
  state_admin: { key: "district", label: "District" },
};
const pct = (n: number) => `${Math.round(n * 100)}%`;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function Trend({ now, before }: { now: number; before: number | null }) {
  if (before === null) return <span className="caption">—</span>;
  const d = Math.round((now - before) * 100);
  if (d === 0) return <span className="small">No change</span>;
  return <span className={`small trend trend--${d > 0 ? "up" : "down"}`}>{d > 0 ? "▲ up" : "▼ down"} {Math.abs(d)} pts</span>;
}

function OfficialDashboard({ role }: { role: Role }) {
  const demo = useDemo();
  const systems = systemsFor(role);
  const ids = new Set(systems.map((s) => s.id));
  const from = TIER_FROM[role] ?? 0;
  const mine = demo.overdue.filter((o) => ids.has(o.systemId) && o.ageWorkingDays >= from);
  const problems = demo.inbox.filter((i) => ids.has(i.systemId) && i.kind === "problem_flag").sort((a, b) => b.at.localeCompare(a.at));
  const unresolved = problems.filter((p) => !p.resolved);
  const active = systems.filter((s) => s.status === "monitoring_active");
  const avg = mean(active.map((s) => s.compliance30d));
  const withPrev = active.filter((s) => s.compliancePrev30d != null);
  const avgPrev = withPrev.length ? mean(withPrev.map((s) => s.compliancePrev30d!)) : null;
  const gapDays = 180;
  const isGap = (s: DemoSystem) => !s.lastReportOn || (Date.now() - new Date(s.lastReportOn).getTime()) / 86_400_000 > gapDays;
  const gaps = systems.filter(isGap);
  const level = ROLLUP[role]!;
  const areas = [...new Set(systems.map((s) => String(s[level.key])))].map((area) => {
    const ss = systems.filter((s) => String(s[level.key]) === area);
    const act = ss.filter((s) => s.status === "monitoring_active");
    const prev = act.filter((s) => s.compliancePrev30d != null);
    const sIds = new Set(ss.map((s) => s.id));
    const od = demo.overdue.filter((o) => sIds.has(o.systemId));
    return {
      area, total: ss.length, active: act.length, compliance: mean(act.map((s) => s.compliance30d)),
      prev: prev.length ? mean(prev.map((s) => s.compliancePrev30d!)) : null,
      overdue: od.length, escalated: od.filter((o) => o.ageWorkingDays >= 2).length,
      problems: demo.inbox.filter((i) => sIds.has(i.systemId) && i.kind === "problem_flag" && !i.resolved).length,
      gaps: ss.filter(isGap).length,
    };
  }).sort((a, b) => a.compliance - b.compliance);
  return (
    <div className="stack">
      <PageHead overline={`${ROLE_NAME[role]} · ${JURISDICTION_LABEL[role]}`} title="Are tasks happening?"
        intro={`You receive escalations from working day ${from} (${role === "state_admin" ? "Day 3" : "Day 2"}). ${role === "block_ulb" ? "Monitor systems in your jurisdiction." : "Oversight and overrides for your area."}`} />
      <div className="stats">
        <StatTile icon="modules" label="Systems" value={systems.length} hint={`${active.length} monitoring active`} to="/systems" />
        <StatTile icon="alert" label={`Escalated to you (Day ${from}+)`} value={mine.length} tone={mine.length ? "error" : "success"} to="/escalations" />
        <StatTile icon="dashboard" label="Compliance (30 d)" value={pct(avg)} tone={avg < 0.7 ? "warning" : "success"}
          hint={avgPrev === null ? undefined : `${avg >= avgPrev ? "Up" : "Down"} ${Math.abs(Math.round((avg - avgPrev) * 100))} pts on the 30 days before`} href="#rollup" />
        <StatTile icon="flag" label="Problems acted on" value={`${problems.length - unresolved.length} / ${problems.length}`} hint={`${unresolved.length} still open`} href="#problems" />
        <StatTile icon="file" label="Reporting gaps" value={gaps.length} tone={gaps.length ? "warning" : undefined} hint={`No lab report in ${gapDays} days`} to="/reports" />
      </div>
      <section id="rollup" className="stack-sm">
        <Section title={`By ${level.label}`}>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Compliance and open work by {level.label}, lowest compliance first</caption>
              <thead><tr><th>{level.label}</th><th>Systems</th><th>Compliance (30 d)</th><th>Trend</th><th>Overdue</th><th>Day 2+</th><th>Open problems</th><th>Report gaps</th></tr></thead>
              <tbody>{areas.map((a) => (
                <tr key={a.area}>
                  <td className="strong">{a.area}</td>
                  <td className="small">{a.active} of {a.total} active</td>
                  <td>{a.active ? <Compliance value={a.compliance} /> : <span className="caption">Not active yet</span>}</td>
                  <td>{a.active ? <Trend now={a.compliance} before={a.prev} /> : null}</td>
                  <td>{a.overdue ? <Badge tone="warning">{a.overdue}</Badge> : "0"}</td>
                  <td>{a.escalated ? <Badge tone="error">{a.escalated}</Badge> : "0"}</td>
                  <td>{a.problems ? <Badge tone="error">{a.problems}</Badge> : "0"}</td>
                  <td>{a.gaps ? <Badge tone="warning">{a.gaps}</Badge> : "0"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="caption">Trend compares the last 30 days with the 30 days before. Lowest compliance first.</p>
        </Section>
      </section>
      <div className="cols">
        <Section title={`Escalated to you (working day ${from} and above)`} link={{ to: "/escalations", label: "Queue" }}>
          <OverdueList items={mine} />
        </Section>
        <section id="problems">
          <Section title="Problems flagged by operators">
            <div className="list">
              {problems.length === 0 && <p className="muted small">No problems flagged.</p>}
              {problems.map((p) => {
                const last = p.replies.at(-1);
                return (
                  <Card key={p.id} selected={!p.resolved}>
                    <div className="stack-sm">
                      <div className="row wrap">
                        <Badge tone={p.resolved ? "success" : "error"}>{p.resolved ? "Acted on" : "Open"}</Badge>
                        <strong>{p.symptom}</strong>
                      </div>
                      <span className="caption">{systemById(p.systemId).siteCode} · {p.module} · {p.operator} · {when(p.at)}</span>
                      {p.transcript.english && <span className="small">{p.transcript.corrected?.text ?? p.transcript.english}</span>}
                      <span className="small muted">{last ? `Supervisor: ${last.text}` : "No response from the supervisor yet."}</span>
                    </div>
                  </Card>
                );
              })}
            </div>
          </Section>
        </section>
      </div>
      <Section title={`Systems in ${JURISDICTION_LABEL[role]}`} link={{ to: "/systems", label: "All" }}>
        <SystemsTable systems={systems} showArea={role !== "block_ulb"} />
      </Section>
    </div>
  );
}

export function OverdueList({ items }: { items: ReturnType<typeof useDemo>["overdue"] }) {
  if (!items.length) return <p className="muted small">No overdue tasks.</p>;
  return (
    <div className="list">
      {items.map((o) => {
        const s = systemById(o.systemId);
        return (
          <Card key={o.id} selected={o.ageWorkingDays >= 2}>
            <div className="item">
              <div className="item__main">
                <strong>{o.task}</strong>
                <span className="caption">{s.siteCode} · {o.module} · due {o.dueDate} · operator {s.operator}</span>
              </div>
              <TierBadge age={o.ageWorkingDays} />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
