import type { Role } from "@dewats/contracts";
import { Link } from "react-router";
import { Badge, Button, Card, Icon } from "../../ui";
import { JURISDICTION_LABEL, LONG_TASKS, SYSTEMS, TIER_FROM, systemsFor } from "../../demo/data";
import { useDemo } from "../../demo/store";
import { showPhone, usePeople } from "../../demo/people";
import { useSession } from "../auth/session";
import { PageHead, Section, StatTile, SystemsTable, TierBadge, systemById, when } from "./components";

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
        <StatTile icon="dashboard" label="Compliance (30 d)" value={`${Math.round(avg * 100)}%`} hint={`${systems.length} systems`} />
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
        <StatTile icon="plus" label="Awaiting walk-through" value={pending.length} tone={pending.length ? "warning" : undefined} hint="Registered, not active" />
        <StatTile icon="book" label="Catalogue proposals" value={demo.proposals.length} tone={demo.proposals.length ? "warning" : undefined} hint="From CDD Engineer" to="/catalogue" />
        <StatTile icon="users" label="Users" value={people.length} hint={`${noPin.length} without PIN yet`} to="/users" />
        <StatTile icon="shield" label="Support ending ≤ 60 d" value={ending.length} hint={`${pastSupport.length} past support (view-only)`} />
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
            <Link to="/audit" className="card card--interactive"><div className="row"><Icon name="list" /><span><strong>Full audit trail and data export</strong></span></div></Link>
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
  const soon = LONG_TASKS.filter((t) => (new Date(t.due).getTime() - Date.now()) / 86_400_000 <= 30);
  return (
    <div className="stack">
      <PageHead overline="CDD Engineer" title="Plant performance" intro="Technical alerts, upcoming desludging and servicing, per-system parameters and lab reports." />
      <div className="stats">
        <StatTile icon="bell" label="Technical alerts" value={technical.length} tone={technical.length ? "error" : "success"} hint="Sludge, pressure, flow, UV, pumps" to="/alerts" />
        <StatTile icon="wrench" label="Due in 30 days" value={soon.length} tone={soon.length ? "warning" : undefined} hint="Book service providers" to="/maintenance" />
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
            {LONG_TASKS.map((t) => (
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

// ── Block / ULB, District, State: supervisor view filtered to jurisdiction ──
function OfficialDashboard({ role }: { role: Role }) {
  const demo = useDemo();
  const systems = systemsFor(role);
  const ids = new Set(systems.map((s) => s.id));
  const from = TIER_FROM[role] ?? 0;
  const mine = demo.overdue.filter((o) => ids.has(o.systemId) && o.ageWorkingDays >= from);
  const problems = demo.inbox.filter((i) => ids.has(i.systemId) && i.kind === "problem_flag");
  const unresolved = problems.filter((p) => !p.resolved);
  const avg = systems.filter((s) => s.status === "monitoring_active").reduce((n, s, _, a) => n + s.compliance30d / a.length, 0);
  const gaps = systems.filter((s) => !s.lastReportOn || (Date.now() - new Date(s.lastReportOn).getTime()) / 86_400_000 > 180);
  return (
    <div className="stack">
      <PageHead overline={`${ROLE_NAME[role]} · ${JURISDICTION_LABEL[role]}`} title="Are tasks happening?"
        intro={`You receive escalations from working day ${from} (${role === "state_admin" ? "Day 3" : "Day 2"}). ${role === "block_ulb" ? "Monitor systems in your jurisdiction." : "Oversight and overrides for your area."}`} />
      <div className="stats">
        <StatTile icon="modules" label="Systems" value={systems.length} hint={JURISDICTION_LABEL[role]} to="/systems" />
        <StatTile icon="alert" label={`Escalated to you (Day ${from}+)`} value={mine.length} tone={mine.length ? "error" : "success"} to="/escalations" />
        <StatTile icon="dashboard" label="Compliance (30 d)" value={`${Math.round(avg * 100)}%`} tone={avg < 0.7 ? "warning" : "success"} />
        <StatTile icon="flag" label="Problems acted on" value={`${problems.length - unresolved.length} / ${problems.length}`} hint={`${unresolved.length} still open`} />
        <StatTile icon="file" label="Reporting gaps" value={gaps.length} tone={gaps.length ? "warning" : undefined} hint="No lab report in 180 days" to="/reports" />
      </div>
      <Section title={`Escalated to you (working day ${from} and above)`} link={{ to: "/escalations", label: "Queue" }}>
        <OverdueList items={mine} />
      </Section>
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
