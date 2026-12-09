import { CONFIG_DEFAULTS, grantFor, type Capability, type Role } from "@dewats/contracts";
import { Fragment, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { Badge, Banner, Button, Card, Chip, EmptyState, Icon } from "../../ui";
import {
  AUDIT, JURISDICTION_LABEL, LONG_TASKS, REPORTS, SYSTEMS, TIER_FROM, TRAINS, USERS, WHATSAPP_TEMPLATES, systemsFor,
} from "../../demo/data";
import { useDemo } from "../../demo/store";
import { registrationFor } from "../../demo/registry";
import { CATALOGUE_TASKS } from "../../catalogue/catalogue";
import { ModuleTaxonomy, TaskTable } from "../catalogue/components";
import { MODULES, REFERENCE_PICTURES, referenceUrl } from "../../reference/library";
import { useSession } from "../auth/session";
import { ModeBadge, PageHead, Section, SyncBadge, SystemsTable, TierBadge, systemById, when } from "./components";

export function useRole(): Role {
  return useSession().user!.role;
}

/** Capability check including the CDD view-only rule after a system's support period. */
function useCan() {
  const role = useRole();
  return (c: Capability, systemId?: string) => {
    const s = systemId ? systemById(systemId) : undefined;
    return grantFor(c, { role, systemPastSupport: s ? new Date(s.supportEndsOn) < new Date() : false }) !== null;
  };
}

function Toast() {
  const { log } = useDemo();
  return log[0] ? <div className="toast" role="status">{log[0]}</div> : null;
}

function InlineAction({ label, placeholder, onSubmit, variant = "secondary" }: { label: string; placeholder: string; onSubmit: (v: string) => void; variant?: "primary" | "secondary" }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState("");
  if (!open) return <Button size="sm" variant={variant} onClick={() => setOpen(true)}>{label}</Button>;
  return (
    <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v.trim()); }}>
      <input className="input" placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      <Button size="sm" variant="primary" disabled={!v.trim()}>{label}</Button>
      <Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}

// ── Systems ──────────────────────────────────────────────────────
export function SystemsPage() {
  const role = useRole();
  const systems = systemsFor(role);
  return (
    <div className="stack">
      <PageHead overline={JURISDICTION_LABEL[role]} title="Systems" intro="Site code, type, capacity, operating mode, last sync, 30-day task compliance and open problems." />
      <SystemsTable systems={systems} showArea={role !== "supervisor" && role !== "block_ulb"} />
    </div>
  );
}

export function SystemDetailPage() {
  const { id = "" } = useParams();
  const role = useRole();
  const can = useCan();
  const s = SYSTEMS.find((x) => x.id === id && systemsFor(role).includes(x));
  if (!s) return <EmptyState icon="modules" title="System not found or not in your area" />;
  const train = TRAINS[s.id];
  const pastSupport = new Date(s.supportEndsOn) < new Date();
  const isCdd = role === "cdd_admin" || role === "cdd_engineer";
  const reports = REPORTS.filter((r) => r.systemId === s.id);
  const params = registrationFor(s.id)?.params;
  return (
    <div className="stack">
      <PageHead overline={`${s.district} · ${s.block} · ${s.village}`} title={`${s.siteCode} · ${s.name}`}
        actions={<>
          {can("placards.print", s.id) && <Link to={`/systems/${s.id}/placards`} className="btn btn--secondary btn--md"><Icon name="file" />Print QR placards</Link>}
          {s.status === "registered" && can("system.register", s.id) && role === "cdd_admin" && <Link to={`/onboarding?system=${s.id}`} className="btn btn--primary btn--md"><Icon name="check" />Finish registration</Link>}
          {can("system.walkthrough", s.id) && s.status === "walkthrough" && <Link to={`/systems/${s.id}/walkthrough`} className="btn btn--primary btn--md"><Icon name="check" />Walk-through and activate</Link>}
        </>} />
      {isCdd && pastSupport && <Banner>CDD support period ended on {s.supportEndsOn}. You can view and add advisory comments, but cannot change parameters, close tasks or override.</Banner>}
      <div className="row wrap">
        <Badge>{s.type === "dewats" ? "DEWATS" : "Greywater"}</Badge>
        <Badge>{s.capacityKld} KLD</Badge>
        <ModeBadge mode={s.mode} />
        <SyncBadge at={s.lastSyncAt} />
        <Badge tone={s.overdue ? "error" : "success"}>{s.overdue ? `${s.overdue} overdue` : "On track"}</Badge>
      </div>
      <Section title="Module train · inlet → outlet">
        {train ? (
          <div className="train">
            {train.map((m, i) => {
              const pic = REFERENCE_PICTURES.find((p) => p.modules.includes(m.code) && (p.kind === "guide" || p.kind === "healthy")) ?? REFERENCE_PICTURES.find((p) => p.modules.includes(m.code));
              return (
                <div key={m.label} className="row" style={{ alignItems: "stretch" }}>
                  {i > 0 && <span className="train__arrow"><Icon name="back" size={16} /></span>}
                  <Card className="train__module" stripe={m.nextDue?.overdue ? "var(--color-error)" : "var(--color-success)"}>
                    <div className="card__media">{pic ? <img src={referenceUrl(pic.key)} alt="" loading="lazy" /> : <Icon name="modules" />}</div>
                    <strong>{m.label}</strong>
                    <span className="caption">{MODULES.find((x) => x.code === m.code)?.name}</span>
                    {m.nextDue && <span className="small" style={{ color: m.nextDue.overdue ? "var(--color-error)" : undefined }}>{m.nextDue.overdue ? "Overdue: " : "Next: "}{m.nextDue.task} · {m.nextDue.due}</span>}
                    {m.lastReading && <span className="small muted">Last: {m.lastReading}</span>}
                  </Card>
                </div>
              );
            })}
          </div>
        ) : <p className="muted small">No module train yet. {role === "cdd_admin" || role === "cdd_engineer" ? <Link to={`/onboarding?system=${s.id}`}>Build it in onboarding</Link> : "CDD builds it in onboarding."}</p>}
        <p className="caption">Picture shown: reference picture until the walk-through site photo is taken.</p>
      </Section>
      <div className="cols">
        <Section title="Parameters">
          <Card>
            <dl className="kv">
              <dt>Sludge trigger depth</dt><dd>{params?.sludgeTriggerCm ?? CONFIG_DEFAULTS.sludgeTriggerCm} cm</dd>
              {params?.swivelTargetCm != null && <><dt>Swivel-pipe target</dt><dd>{params.swivelTargetCm} cm</dd></>}
              <dt>Residual sludge band</dt><dd>{CONFIG_DEFAULTS.residualSludgeBandLowCm}–{CONFIG_DEFAULTS.residualSludgeBandHighCm} cm</dd>
              <dt>Filter pressure limit</dt><dd>{params?.filterPressureDiffLimitKgCm2 ?? CONFIG_DEFAULTS.filterPressureDiffLimitKgCm2} kg/cm²</dd>
              <dt>Under / overloaded</dt><dd>&lt; {CONFIG_DEFAULTS.underloadedPct}% {CONFIG_DEFAULTS.underloadedDays} d / &gt; {CONFIG_DEFAULTS.overloadedPct}% {CONFIG_DEFAULTS.overloadedDays} d</dd>
              <dt>Geofence</dt><dd>{(params?.geofenceEnabled ?? CONFIG_DEFAULTS.geofenceEnabled) ? `On · ${params?.geofenceRadiusM ?? CONFIG_DEFAULTS.geofenceRadiusM} m` : "Off"}</dd>
              <dt>CDD support ends</dt><dd>{s.supportEndsOn}</dd>
            </dl>
            <div style={{ marginTop: "var(--space-3)" }}>
              {can("system.params", s.id) ? <Button size="sm" variant="secondary" icon="settings">Tune parameters</Button>
                : isCdd ? <InlineAction label="Add advisory comment" placeholder="Advice for the GP / ULB supervisor" onSubmit={() => undefined} /> : null}
            </div>
          </Card>
        </Section>
        <Section title="People">
          <Card>
            <dl className="kv">
              <dt>Operator</dt><dd>{s.operator}</dd>
              <dt>Supervisor</dt><dd>{s.supervisor}</dd>
              <dt>Lab reports</dt><dd>{reports.length ? `${reports.length} · last ${s.lastReportOn}` : "None yet"}</dd>
            </dl>
          </Card>
        </Section>
      </div>
      <Toast />
    </div>
  );
}

// ── Escalations ──────────────────────────────────────────────────
export function EscalationsPage() {
  const role = useRole();
  const can = useCan();
  const demo = useDemo();
  const ids = new Set(systemsFor(role).map((s) => s.id));
  const from = TIER_FROM[role] ?? 0;
  const items = demo.overdue.filter((o) => ids.has(o.systemId) && o.ageWorkingDays >= from).sort((a, b) => b.ageWorkingDays - a.ageWorkingDays);
  return (
    <div className="stack">
      <PageHead overline={JURISDICTION_LABEL[role]} title="Escalation queue"
        intro={`Overdue tasks by age. Day 0 at 18:00 on the due date → Day 1 supervisor reminder → Day 2 Block / ULB and District → Day 3 State. Sundays are skipped.${from ? ` You see tasks from Day ${from}.` : ""}`} />
      {items.length === 0 && <EmptyState icon="check" title="Nothing overdue" />}
      <div className="list">
        {items.map((o) => {
          const s = systemById(o.systemId);
          return (
            <Card key={o.id} selected={o.ageWorkingDays >= 2}>
              <div className="item">
                <div className="item__main">
                  <div className="row wrap"><TierBadge age={o.ageWorkingDays} /><span className="caption">{o.ageWorkingDays} working day{o.ageWorkingDays === 1 ? "" : "s"} late</span></div>
                  <strong>{o.task}</strong>
                  <span className="caption"><Link to={`/systems/${s.id}`}>{s.siteCode}</Link> · {o.module} · due {o.dueDate} · operator {s.operator}</span>
                </div>
                <div className="item__actions">
                  {can("tasks.review", s.id) && <>
                    <InlineAction label="Close with reason" placeholder="e.g. module bypassed" onSubmit={(r) => demo.closeOverdue(o.id, r)} />
                    <InlineAction label="Reassign" placeholder="Operator name" onSubmit={(r) => demo.reassignOverdue(o.id, r)} />
                  </>}
                  {can("overrides", s.id) && role !== "supervisor" && <InlineAction label="Override: reschedule" placeholder="Reason and new date" onSubmit={(r) => demo.closeOverdue(o.id, `rescheduled — ${r}`)} />}
                  {!can("tasks.review", s.id) && !can("overrides", s.id) && <Badge>View only</Badge>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      <Toast />
    </div>
  );
}

// ── Inbox (supervisor) ───────────────────────────────────────────
export function InboxPage() {
  const demo = useDemo();
  const { user } = useSession();
  const [showResolved, setShowResolved] = useState(false);
  const ids = new Set(systemsFor("supervisor").map((s) => s.id));
  const items = demo.inbox.filter((i) => ids.has(i.systemId) && i.resolved === showResolved);
  return (
    <div className="stack">
      <PageHead title="Inbox" intro="Voice-notes and problem flags from operators, with the transcript and its English translation." />
      <div className="row"><Chip active={!showResolved} onClick={() => setShowResolved(false)}>Open</Chip><Chip active={showResolved} onClick={() => setShowResolved(true)}>Resolved</Chip></div>
      {items.length === 0 && <EmptyState icon="inbox" title="Nothing here" />}
      <div className="list">
        {items.map((i) => (
          <Card key={i.id} selected={i.kind === "problem_flag" && !i.resolved}>
            <div className="stack-sm">
              <div className="row wrap">
                <Badge tone={i.kind === "problem_flag" ? "error" : "accent"}>{i.kind === "problem_flag" ? `Problem: ${i.symptom}` : "Voice-note"}</Badge>
                <span className="caption">{systemById(i.systemId).siteCode} · {i.module} · {i.operator} · {when(i.at)}</span>
              </div>
              {i.task && <span className="small">Task: {i.task}{i.seconds ? ` · voice-note ${Math.floor(i.seconds / 60)}:${String(i.seconds % 60).padStart(2, "0")}` : ""}</span>}
              {i.photoUrl && <img className="inbox__photo" src={i.photoUrl} alt={`Operator photo of ${i.module}`} />}
              {i.raised && <p className="small">{i.raised.length ? <>Emergency tasks added for today: {i.raised.join("; ")}.</> : "No emergency tasks for this symptom."}</p>}
              {!i.noVoice && <>
              {i.audioUrl
                ? <audio controls src={i.audioUrl} className="voice__player" />
                : <div className="audio"><Button size="sm" variant="secondary" icon="play">Play</Button><div className="audio__bar" /><span className="caption">0:{i.id === "i2" ? "48" : "22"}</span></div>}
              <div className="transcript">
                {i.transcript.status === "pending" ? <span className="small muted">Transcript pending: it is made automatically once the voice-note reaches the server.</span> : <>
                  {i.transcript.lowConfidence && <Badge tone="warning">Check the audio</Badge>}
                  <span>{i.transcript.original}</span>
                  {i.transcript.english
                    ? i.transcript.original !== i.transcript.english && <span className="small muted">English: {i.transcript.english}</span>
                    : <span className="small muted">English translation: made on the server.</span>}
                </>}
              </div>
              </>}
              {i.replies.map((r, n) => <div key={n} className="reply small"><strong>{r.by}</strong> · {when(r.at)}<br />{r.text}</div>)}
              {!i.resolved && (
                <div className="item__actions">
                  <InlineAction label="Reply" placeholder="Message to the operator" variant="primary" onSubmit={(t) => demo.replyInbox(i.id, t, user!.name)} />
                  <Button size="sm" variant="secondary" icon="check" onClick={() => demo.resolveInbox(i.id)}>Mark resolved</Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
      <Toast />
    </div>
  );
}

// ── Review (supervisor) ──────────────────────────────────────────
export function ReviewPage() {
  const demo = useDemo();
  return (
    <div className="stack">
      <PageHead title="Review" intro="Completed tasks with the operator's photo beside the reference picture. Accept, or return with a comment (the task reopens as due)." />
      {demo.review.length === 0 && <EmptyState icon="check" title="All reviewed" />}
      <div className="list">
        {demo.review.map((r) => (
          <Card key={r.id}>
            <div className="stack-sm">
              <div className="row wrap">
                <strong>{r.task}</strong>
                <span className="caption">{systemById(r.systemId).siteCode} · {r.module} · {r.operator} · {when(r.completedAt)}</span>
                {r.flags.placardOverride && <Badge tone="warning">Placard override</Badge>}
                {r.flags.timeSkew && <Badge tone="warning">Phone clock differs</Badge>}
                {r.flags.outsideGeofence && <Badge tone="warning">Outside geofence</Badge>}
                {r.flags.mediaPending && <Badge>Photo still uploading</Badge>}
              </div>
              <div className="compare">
                {r.photos.map((p, i) => r.photoUrls?.[i]
                  ? <figure key={p + i}><img src={r.photoUrls[i]} alt={`Operator photo${p !== "single" ? ` (${p})` : ""}`} /><figcaption className="caption">Operator photo{p !== "single" ? ` (${p})` : ""}</figcaption></figure>
                  : <div key={p + i} className="photo-placeholder"><Icon name="picture" size={28} />Operator photo{p !== "single" ? ` (${p})` : ""}<span className="caption">time + GPS stamped</span></div>)}
                <figure><img src={referenceUrl(r.referenceKey)} alt="Reference picture" /><figcaption className="caption">Reference picture</figcaption></figure>
              </div>
              {r.readings.length > 0 && <p className="small">{r.readings.join(" · ")}</p>}
              {r.voiceNote && (
                <div className="stack-sm">
                  <span className="caption">Voice-note · {r.voiceNote.seconds} s</span>
                  <audio controls src={r.voiceNote.url} className="voice__player" />
                  <div className="transcript">{r.voiceNote.transcript ?? <span className="small muted">Transcript pending.</span>}</div>
                </div>
              )}
              <div className="item__actions">
                <Button size="sm" icon="check" onClick={() => demo.decideReview(r.id, "accept")}>Accept</Button>
                <InlineAction label="Return" placeholder="What should the operator redo?" onSubmit={(c) => demo.decideReview(r.id, "return", c)} />
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Toast />
    </div>
  );
}

// ── Alerts (supervisor: all on supervised systems; engineer: technical) ─
export function AlertsPage() {
  const role = useRole();
  const can = useCan();
  const demo = useDemo();
  const ids = new Set(systemsFor(role).map((s) => s.id));
  const list = demo.alerts.filter((a) => ids.has(a.systemId) && (role !== "cdd_engineer" || a.technical));
  const open = list.filter((a) => !a.resolved);
  return (
    <div className="stack">
      <PageHead title={role === "cdd_engineer" ? "Technical alerts" : "Alerts"}
        intro={role === "cdd_engineer" ? "Sludge above limit, filter pressure, unusual flow, UV and pump faults. Advise the supervisor and plan the fix." : "Reading alerts, overrides, availability, sync and reporting gaps on your systems."} />
      {open.length === 0 && <EmptyState icon="check" title="No open alerts" />}
      <div className="list">
        {open.map((a) => (
          <Card key={a.id} selected={a.technical}>
            <div className="item">
              <div className="item__main">
                <div className="row wrap">{a.technical && <Badge tone="error">Technical</Badge>}<span className="caption">{systemById(a.systemId).siteCode} · {when(a.at)}</span></div>
                <strong>{a.title}</strong>
                <span className="small muted">{a.detail}</span>
              </div>
              <div className="item__actions">
                {a.kind === "placard_override" && can("overrides", a.systemId) ? <Button size="sm" onClick={() => demo.resolveAlert(a.id, "override approved for today")}>Approve override</Button>
                  : can("alerts.resolve_technical", a.systemId) ? <InlineAction label="Resolve" placeholder="What was done?" onSubmit={(t) => demo.resolveAlert(a.id, t)} />
                  : <Badge>Information only (support ended)</Badge>}
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Toast />
    </div>
  );
}

// ── Engineer: maintenance planning ───────────────────────────────
export function MaintenancePage() {
  return (
    <div className="stack">
      <PageHead title="Maintenance planning" intro="Desludging, media cleaning, pump servicing and filter media. A 30-day lead reminder goes to the supervisor so a vendor can be booked." />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Site</th><th>Module</th><th>Task</th><th>Due</th><th>Raised by</th><th>Vendor</th></tr></thead>
          <tbody>
            {LONG_TASKS.map((t) => (
              <tr key={t.id}>
                <td><Link to={`/systems/${t.systemId}`} className="strong">{systemById(t.systemId).siteCode}</Link></td>
                <td>{t.module}</td><td>{t.task}</td><td className="small">{t.due}</td><td className="small">{t.raisedBy}</td>
                <td>{t.vendorBooked ? <Badge tone="success">Booked</Badge> : <Badge tone="warning">To book</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Catalogue (Admin edits and approves; Engineer proposes) ──────
export function CataloguePage() {
  const role = useRole();
  const demo = useDemo();
  const admin = role === "cdd_admin";
  return (
    <div className="stack">
      <PageHead title="Task catalogue" intro={admin ? "Module types, task definitions and reference pictures. Approve or reject the Engineer's proposals." : "Propose changes to tasks, frequencies and readings. The CDD Admin approves them."}
        actions={<Button icon="plus">{admin ? "Add task" : "Propose a change"}</Button>} />
      {admin && (
        <Section title="Proposals waiting">
          <div className="list">
            {demo.proposals.length === 0 && <p className="muted small">Nothing to approve.</p>}
            {demo.proposals.map((p) => (
              <Card key={p.id}><div className="item">
                <div className="item__main"><strong>{p.task}</strong><span className="small">{p.change}</span><span className="caption">{p.by} · {when(p.at)}</span></div>
                <div className="item__actions"><Button size="sm" onClick={() => demo.decideProposal(p.id, true)}>Approve</Button><Button size="sm" variant="secondary" onClick={() => demo.decideProposal(p.id, false)}>Reject</Button></div>
              </div></Card>
            ))}
          </div>
        </Section>
      )}
      <Section title={`Seed tasks (${CATALOGUE_TASKS.length})`}>
        <TaskTable linkTo={(c) => `/tasks/${c}`} />
      </Section>
      <Section title={`Module taxonomy (${MODULES.length})`}>
        <ModuleTaxonomy linkTo={(c) => `/modules/${c}`} />
      </Section>
      <Toast />
    </div>
  );
}

// ── Users (Admin) ────────────────────────────────────────────────
export function UsersPage() {
  return (
    <div className="stack">
      <PageHead title="Users" intro="Create users and assign role, area and systems. Reset PINs and remove access. WhatsApp consent is recorded when a person is added." actions={<Button icon="plus">Add user</Button>} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Area</th><th>Systems</th><th>WhatsApp</th><th>PIN</th><th /></tr></thead>
          <tbody>{USERS.map((u) => (
            <tr key={u.phone}>
              <td className="strong">{u.name}</td><td className="small">{u.phone}</td><td className="small">{u.role.replace("_", " ")}</td>
              <td className="small">{u.area}</td><td className="small">{u.systems}</td>
              <td>{u.whatsapp ? <Badge tone="success">Consent</Badge> : <Badge>In-app only</Badge>}</td>
              <td>{u.pinSet ? <Badge tone="success">Set</Badge> : <Badge tone="warning">Not set</Badge>}</td>
              <td><div className="row"><Button size="sm" variant="ghost">Reset PIN</Button><Button size="sm" variant="ghost">Remove access</Button></div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

// ── Lab reports (supervisor and above) ───────────────────────────
export function ReportsPage() {
  const role = useRole();
  const systems = systemsFor(role);
  const ids = new Set(systems.map((s) => s.id));
  const gaps = systems.filter((s) => !s.lastReportOn || (Date.now() - new Date(s.lastReportOn).getTime()) / 86_400_000 > CONFIG_DEFAULTS.reportingGapDays);
  return (
    <div className="stack">
      <PageHead title="Lab reports" intro="Store and display only: the app never scores, passes or fails a report, and never links one to an operator's task." actions={<Button icon="plus">Upload report</Button>} />
      {gaps.length > 0 && <Banner>Reporting gap: no report in {CONFIG_DEFAULTS.reportingGapDays} days for {gaps.map((g) => g.siteCode).join(", ")}.</Banner>}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Site</th><th>Lab</th><th>Sample date</th><th>Period</th><th>Sampling points</th><th>Uploaded by</th></tr></thead>
          <tbody>{REPORTS.filter((r) => ids.has(r.systemId)).map((r) => (
            <tr key={r.id}><td className="strong">{systemById(r.systemId).siteCode}</td><td className="small">{r.lab}</td><td className="small">{r.sampleDate}</td><td className="small">{r.period}</td><td className="small">{r.points.join(", ")}</td><td className="small">{r.uploadedBy}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

// ── Audit trail ──────────────────────────────────────────────────
export function AuditPage() {
  const role = useRole();
  const own = role === "supervisor";
  const rows = own ? AUDIT.filter((a) => /KA-DEMO-000[123]/.test(a.entity)) : AUDIT;
  return (
    <div className="stack">
      <PageHead title={own ? "Audit trail · your systems" : "Audit trail"} intro="Immutable record of every completion, override, escalation, hand-over and catalogue change."
        actions={role === "cdd_admin" ? <Button variant="secondary" icon="file">Export CSV</Button> : undefined} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Reason</th></tr></thead>
          <tbody>{rows.map((a, n) => (
            <tr key={n}><td className="small">{when(a.at)}</td><td className="small">{a.actor}</td><td className="strong small">{a.action}</td><td className="small">{a.entity}</td><td className="small muted">{a.reason ?? "—"}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

// ── Settings (Admin) ─────────────────────────────────────────────
export function SettingsPage() {
  const rows: [string, ReactNode][] = [
    ["Task due time", CONFIG_DEFAULTS.taskDueTime], ["Scheduling horizon", `${CONFIG_DEFAULTS.schedulingHorizonDays} days`],
    ["Photos per task", `${CONFIG_DEFAULTS.photosPerTask} (${CONFIG_DEFAULTS.photosPerBeforeAfterTask} for before / after)`],
    ["Geofence", `Off (${CONFIG_DEFAULTS.geofenceRadiusM} m when on; flags, never blocks)`], ["Placard override", "Rest of the day"],
    ["Voice-note transcription", "On · Kannada and English, with English translation"], ["CDD support period", `${CONFIG_DEFAULTS.cddSupportPeriodMonths} months`],
    ["Sludge trigger depth", `${CONFIG_DEFAULTS.sludgeTriggerCm} cm`], ["Residual sludge", `${CONFIG_DEFAULTS.residualSludgeTargetCm} cm (band ${CONFIG_DEFAULTS.residualSludgeBandLowCm}–${CONFIG_DEFAULTS.residualSludgeBandHighCm} cm)`],
    ["Filter pressure limit", `${CONFIG_DEFAULTS.filterPressureDiffLimitKgCm2} kg/cm²`], ["Unusual-flow follow-up", `${CONFIG_DEFAULTS.unusualFlowFollowUpDays} days`],
    ["Under / overloaded", `< ${CONFIG_DEFAULTS.underloadedPct}% for ${CONFIG_DEFAULTS.underloadedDays} d / > ${CONFIG_DEFAULTS.overloadedPct}% for ${CONFIG_DEFAULTS.overloadedDays} d`],
    ["No-sync alert", `${CONFIG_DEFAULTS.noSyncAlertDays} days`], ["Long-task lead reminder", `${CONFIG_DEFAULTS.longTaskLeadReminderDays} days`], ["Escalation working days", "Sundays excluded"],
  ];
  return (
    <div className="stack">
      <PageHead title="Settings" intro="Global defaults (editable per system), WhatsApp templates and languages. Every change is written to the audit log." />
      <div className="cols">
        <Section title="Global defaults">
          <Card><dl className="kv">{rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl></Card>
        </Section>
        <div className="stack">
          <Section title="WhatsApp templates">
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Purpose</th><th>Lang</th><th>Meta template</th><th /></tr></thead>
              <tbody>{WHATSAPP_TEMPLATES.map((t) => (
                <tr key={t.purpose + t.language}><td className="small">{t.purpose}</td><td className="small">{t.language}</td><td className="small"><code>{t.name}</code></td>
                  <td>{t.active ? <Button size="sm" variant="ghost">Send test</Button> : <Badge tone="warning">Awaiting approval</Badge>}</td></tr>
              ))}</tbody>
            </table></div>
          </Section>
          <Section title="Languages">
            <Card><div className="row wrap"><Badge tone="success">English</Badge><Badge tone="warning">ಕನ್ನಡ · strings pending</Badge><Button size="sm" variant="ghost" icon="plus">Add language</Button></div></Card>
          </Section>
        </div>
      </div>
    </div>
  );
}

// ── Onboarding (Admin registers; Engineer drafts) ────────────────
