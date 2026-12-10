import { CONFIG_DEFAULTS, grantFor, type Capability, type Role } from "@dewats/contracts";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Badge, Banner, Button, Card, Chip, EmptyState, Icon } from "../../ui";
import {
  JURISDICTION_LABEL, REPORT_PARAMS, SAMPLING_POINTS, SYSTEMS, TIER_FROM, TRAINS, systemsFor,
  type DemoSystem, type LabReport, type ReportParam,
} from "../../demo/data";
import { useDemo } from "../../demo/store";
import { PeopleError, ROLE_LABEL, addPerson, resetPin, setAccess, showPhone, useAudit, usePeople, type Person } from "../../demo/people";
import { CATALOGUE_TASKS } from "../../catalogue/catalogue";
import { ModuleTaxonomy, TaskTable } from "../catalogue/components";
import { MODULES, REFERENCE_PICTURES, referenceUrl } from "../../reference/library";
import { useSession } from "../auth/session";
import { AddModuleTypeForm, AddTaskForm, HandoverCard, ParamsCard, ProposeChangeForm, downloadCsv } from "./admin";
import { useAdmin } from "../../demo/admin";
import { AreaSelect, FilterBar, Search, Select, areaMatch, useClearParams, useParam } from "./filters";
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

/** Reschedule override: a new date (today to 60 days ahead) and a reason. */
function RescheduleAction({ onSubmit }: { onSubmit: (date: string, reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const max = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  if (!open) return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Reschedule</Button>;
  return (
    <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (date && reason.trim()) onSubmit(date, reason.trim()); }}>
      <input className="input" type="date" min={today} max={max} value={date} onChange={(e) => setDate(e.target.value)} aria-label="New due date" required />
      <input className="input" placeholder="Reason, e.g. vendor booked" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason for rescheduling" required />
      <Button size="sm" variant="primary" disabled={!date || !reason.trim()}>Reschedule</Button>
      <Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}

// ── Systems ──────────────────────────────────────────────────────
const STATUS_LABEL = { active: "Monitoring", walkthrough: "Awaiting walk-through", ended: "CDD support ended", overdue: "Has overdue tasks" } as const;
const statusMatch = (s: DemoSystem, st: string) =>
  !st || (st === "active" ? s.status === "monitoring_active" : st === "walkthrough" ? s.status !== "monitoring_active"
    : st === "ended" ? new Date(s.supportEndsOn) < new Date() : st === "overdue" ? s.overdue > 0 : true);

export function SystemsPage() {
  const role = useRole();
  const scope = systemsFor(role);
  const [q, setQ] = useParam("q");
  const [area, setArea] = useParam("area");
  const [type, setType] = useParam("type");
  const [status, setStatus] = useParam("status");
  const clear = useClearParams(["q", "area", "type", "status"]);
  const needle = q.trim().toLowerCase();
  const systems = scope.filter((s) => areaMatch(s, area) && (!type || s.type === type) && statusMatch(s, status)
    && (!needle || [s.siteCode, s.name, s.village, s.block, s.district, s.operator, s.supervisor].some((x) => x.toLowerCase().includes(needle))));
  return (
    <div className="stack">
      <PageHead overline={JURISDICTION_LABEL[role]} title="Systems" intro="Site code, type, capacity, operating mode, last sync, 30-day task compliance and open problems." />
      <FilterBar count={`${systems.length} of ${scope.length} systems`} canClear={!!(q || area || type || status)} onClear={clear}>
        <Search label="Search" placeholder="Site code, name, village or person" value={q} onChange={setQ} />
        <AreaSelect systems={scope} value={area} onChange={setArea} />
        <Select label="Type" value={type} onChange={setType}><option value="">All types</option><option value="dewats">DEWATS</option><option value="greywater">Greywater</option></Select>
        <Select label="Status" value={status} onChange={setStatus}>
          <option value="">Any status</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </FilterBar>
      <SystemsTable systems={systems} showArea={role !== "supervisor" && role !== "block_ulb"} />
    </div>
  );
}

export function SystemDetailPage() {
  const { id = "" } = useParams();
  const role = useRole();
  const can = useCan();
  const demo = useDemo();
  const [msg, setMsg] = useState("");
  const { user } = useSession();
  useAdmin();
  const s = SYSTEMS.find((x) => x.id === id && systemsFor(role).includes(x));
  if (!s) return <EmptyState icon="modules" title="System not found or not in your area" />;
  const train = TRAINS[s.id];
  const pastSupport = new Date(s.supportEndsOn) < new Date();
  const isCdd = role === "cdd_admin" || role === "cdd_engineer";
  const reports = demo.reports.filter((r) => r.systemId === s.id);
  const advisories = demo.advisories.filter((a) => a.systemId === s.id);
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
      {msg && <div className="banner banner--ok" role="status">{msg}</div>}
      <div className="cols">
        <Section title="Parameters">
          <ParamsCard system={s} canTune={can("system.params", s.id)} pastSupport={pastSupport} onMsg={setMsg} />
          {!can("system.params", s.id) && isCdd && <InlineAction label="Add advisory comment" placeholder="Advice for the GP / ULB supervisor" onSubmit={(t) => demo.addAdvisory(s.id, t, user!.name)} />}
        </Section>
        <Section title="Hand-over and CDD support">
          <HandoverCard system={s} canRecord={can("handover.record", s.id)} onMsg={setMsg} />
        </Section>
        {advisories.length > 0 && (
          <Section title="CDD advice">
            <div className="list">{advisories.map((a, n) => (
              <Card key={n}><div className="stack-sm"><span>{a.text}</span><span className="caption">{a.by} · {when(a.at)}</span></div></Card>
            ))}</div>
          </Section>
        )}
        <Section title="People">
          <Card>
            <dl className="kv">
              <dt>Operator</dt><dd>{s.operator}</dd>
              <dt>Supervisor</dt><dd>{s.supervisor}</dd>
              <dt>Lab reports</dt><dd>{reports.length ? <Link to="/reports">{reports.length} · last sampled {reports.map((r) => r.sampleDate).sort().at(-1)}</Link> : "None yet"}</dd>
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
  const { user } = useSession();
  const role = useRole();
  const can = useCan();
  const demo = useDemo();
  const ids = new Set(systemsFor(role).map((s) => s.id));
  const from = TIER_FROM[role] ?? 0;
  const items = demo.overdue.filter((o) => ids.has(o.systemId) && o.ageWorkingDays >= from).sort((a, b) => b.ageWorkingDays - a.ageWorkingDays);
  // Officials are told from Day 2 so they can push for action: they remind or call; the supervisor closes the task.
  const official = role === "block_ulb" || role === "district_admin" || role === "state_admin";
  const people = usePeople();
  const phoneOf = (name: string) => people.find((p) => p.name === name && p.active)?.phone;
  return (
    <div className="stack">
      <PageHead overline={JURISDICTION_LABEL[role]} title="Escalation queue"
        intro={`Overdue tasks by age. Day 0 at 18:00 on the due date → Day 1 supervisor reminder → Day 2 Block / ULB and District → Day 3 State. Sundays are skipped.${from ? ` You see tasks from Day ${from}.` : ""}${role === "block_ulb" ? " Remind or call the supervisor; the supervisor closes or reassigns the task, and District can reschedule it." : ""}`} />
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
                  <span className="caption"><Link to={`/systems/${s.id}`}>{s.siteCode}</Link> · {o.module} · due {o.dueDate} · operator {s.operator} · supervisor {s.supervisor}</span>
                  {o.reminders?.map((r, n) => <span key={n} className="small reminder"><strong>{r.by}</strong> ({r.role}) reminded the supervisor · {when(r.at)}: {r.text}</span>)}
                </div>
                <div className="item__actions">
                  {can("tasks.review", s.id) && <>
                    <InlineAction label="Close with reason" placeholder="e.g. module bypassed" onSubmit={(r) => demo.closeOverdue(o.id, r, user!.name)} />
                    <InlineAction label="Reassign" placeholder="Operator name" onSubmit={(r) => demo.reassignOverdue(o.id, r, user!.name)} />
                  </>}
                  {can("overrides", s.id) && <RescheduleAction onSubmit={(d, r) => demo.rescheduleOverdue(o.id, d, r, user!.name)} />}
                  {official && <>
                    <InlineAction label="Remind supervisor" placeholder="e.g. Please get this done by tomorrow" onSubmit={(t) => demo.remindSupervisor(o.id, t, user!.name, ROLE_LABEL[role])} />
                    {phoneOf(s.supervisor) && <a className="btn btn--ghost btn--sm" href={`tel:${phoneOf(s.supervisor)}`}>Call supervisor<span className="sr-only"> {s.supervisor}</span></a>}
                  </>}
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
                : <span className="caption">Sample item: no recording on this device.</span>}
              <div className="transcript">
                {i.transcript.status === "pending" ? <span className="small muted">Transcript pending: it is made automatically once the voice-note reaches the server.</span> : <>
                  {i.transcript.lowConfidence && !i.transcript.corrected && <Badge tone="warning">Check the audio</Badge>}
                  {i.transcript.corrected ? <>
                    <span>{i.transcript.corrected.text}</span>
                    <span className="caption">Corrected by {i.transcript.corrected.by} · {when(i.transcript.corrected.at)} · original: “{i.transcript.original}”</span>
                  </> : <span>{i.transcript.original}</span>}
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
                  {i.transcript.status === "done" && i.transcript.original && <InlineAction label="Correct transcript" placeholder="What the operator actually said" onSubmit={(t) => demo.correctTranscript(i.id, t, user!.name)} />}
                  <Button size="sm" variant="secondary" icon="check" onClick={() => demo.resolveInbox(i.id, user!.name)}>Mark resolved</Button>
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
  const { user } = useSession();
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
                <Button size="sm" icon="check" onClick={() => demo.decideReview(r.id, "accept", undefined, user!.name)}>Accept</Button>
                <InlineAction label="Return" placeholder="What should the operator redo?" onSubmit={(c) => demo.decideReview(r.id, "return", c, user!.name)} />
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
  const { user } = useSession();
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
                {a.kind === "placard_override" && can("overrides", a.systemId) ? <Button size="sm" onClick={() => demo.resolveAlert(a.id, "Operator could not scan; module photo checked", user!.name)}>Approve override</Button>
                  : can("alerts.resolve_technical", a.systemId) ? <InlineAction label="Resolve" placeholder="What was done?" onSubmit={(t) => demo.resolveAlert(a.id, t, user!.name)} />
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
  const demo = useDemo();
  const { user } = useSession();
  const can = useCan();
  const [booking, setBooking] = useState<string | null>(null);
  const [v, setV] = useState({ name: "", date: "", phone: "" });
  const today = new Date().toISOString().slice(0, 10);
  const open = demo.longTasks.filter((t) => !t.done);
  const done = demo.longTasks.filter((t) => t.done);
  return (
    <div className="stack">
      <PageHead title="Maintenance planning" intro="Desludging, media cleaning, pump servicing and filter media. A 30-day lead reminder goes to the supervisor so a vendor can be booked. Record the booking here, then record when the work is done." />
      <div className="list">
        {open.length === 0 && <EmptyState icon="check" title="Nothing planned" />}
        {open.map((t) => {
          const s = systemById(t.systemId);
          const days = Math.round((new Date(t.due).getTime() - Date.now()) / 86_400_000);
          const editable = can("system.params", t.systemId);
          return (
            <Card key={t.id} selected={!t.vendorBooked && days <= 30}>
              <div className="stack-sm">
                <div className="item">
                  <div className="item__main">
                    <strong>{t.task}</strong>
                    <span className="caption"><Link to={`/systems/${s.id}`}>{s.siteCode}</Link> · {t.module} · due {t.due} ({days} days) · raised by: {t.raisedBy}</span>
                    {t.vendor && <span className="small">Booked: {t.vendor.name}{t.vendor.phone ? ` (${t.vendor.phone})` : ""} on {t.vendor.date} · by {t.vendor.by}</span>}
                  </div>
                  {t.vendorBooked ? <Badge tone="success">Vendor booked</Badge> : <Badge tone={days <= 30 ? "warning" : "neutral"}>To book</Badge>}
                </div>
                {!editable ? <span className="caption">View only: CDD support has ended for this system.</span>
                  : booking === t.id ? (
                  <form className="inline-form" onSubmit={(e) => { e.preventDefault(); demo.bookVendor(t.id, { name: v.name.trim(), date: v.date, phone: v.phone.trim() || undefined }, user!.name); setBooking(null); }}>
                    <input className="input" placeholder="Service provider" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Service provider" required autoFocus />
                    <input className="input" type="date" min={today} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} aria-label="Visit date" required />
                    <input className="input" inputMode="tel" placeholder="Phone (optional)" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} aria-label="Service provider phone" />
                    <Button size="sm" disabled={!v.name.trim() || !v.date}>Save booking</Button>
                    <Button size="sm" variant="ghost" type="button" onClick={() => setBooking(null)}>Cancel</Button>
                  </form>
                ) : (
                  <div className="item__actions">
                    <Button size="sm" variant="secondary" onClick={() => { setBooking(t.id); setV({ name: t.vendor?.name ?? "", date: t.vendor?.date ?? "", phone: t.vendor?.phone ?? "" }); }}>{t.vendorBooked ? "Change booking" : "Book vendor"}</Button>
                    {t.vendorBooked && <InlineAction label="Mark done" placeholder="What was done, e.g. 3 m³ sludge removed" onSubmit={(n) => demo.completeLongTask(t.id, n, user!.name)} />}
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {done.length > 0 && (
        <Section title="Done">
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Site</th><th>Module</th><th>Task</th><th>Done</th><th>By</th><th>Note</th></tr></thead>
            <tbody>{done.map((t) => (
              <tr key={t.id}><td className="strong">{systemById(t.systemId).siteCode}</td><td>{t.module}</td><td>{t.task}</td><td className="small">{when(t.done!.at)}</td><td className="small">{t.done!.by}</td><td className="small">{t.done!.note}</td></tr>
            ))}</tbody>
          </table></div>
        </Section>
      )}
      <Toast />
    </div>
  );
}

// ── Catalogue (Admin edits and approves; Engineer proposes) ──────
export function CataloguePage() {
  const role = useRole();
  const demo = useDemo();
  const admin = role === "cdd_admin";
  const { user } = useSession();
  useAdmin();
  const [form, setForm] = useState<"task" | "module" | "propose" | null>(null);
  const [msg, setMsg] = useState("");
  const done = (m: string) => { setForm(null); setMsg(m); };
  return (
    <div className="stack">
      <PageHead title="Task catalogue" intro={admin ? "Module types, task definitions and reference pictures. Approve or reject the Engineer's proposals." : "Propose changes to tasks, frequencies and readings. The CDD Admin approves them."}
        actions={!form && (admin ? <>
          <Button icon="plus" onClick={() => { setForm("task"); setMsg(""); }}>Add task</Button>
          <Button variant="secondary" icon="plus" onClick={() => { setForm("module"); setMsg(""); }}>Add module type</Button>
          <Link to="/help/pictures" className="btn btn--ghost btn--md"><Icon name="picture" />Reference pictures</Link>
        </> : <Button icon="plus" onClick={() => { setForm("propose"); setMsg(""); }}>Propose a change</Button>)} />
      {form === "task" && <AddTaskForm onDone={done} />}
      {form === "module" && <AddModuleTypeForm onDone={done} />}
      {form === "propose" && <ProposeChangeForm onDone={() => done("Sent to the CDD Admin. You will see it in the audit trail when it is decided.")} />}
      {msg && <div className="banner banner--ok" role="status">{msg}</div>}
      {admin && (
        <Section title="Proposals waiting">
          <div className="list">
            {demo.proposals.length === 0 && <p className="muted small">Nothing to approve.</p>}
            {demo.proposals.map((p) => (
              <Card key={p.id}><div className="item">
                <div className="item__main"><strong>{p.task}</strong><span className="small">{p.change}</span><span className="caption">{p.by} · {when(p.at)}</span></div>
                <div className="item__actions"><Button size="sm" onClick={() => demo.decideProposal(p.id, true, user!.name)}>Approve</Button><Button size="sm" variant="secondary" onClick={() => demo.decideProposal(p.id, false, user!.name)}>Reject</Button></div>
              </div></Card>
            ))}
          </div>
        </Section>
      )}
      <Section title={`Tasks (${CATALOGUE_TASKS.length})`}>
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
const ROLES_ORDER: Role[] = ["operator", "supervisor", "cdd_engineer", "cdd_admin", "block_ulb", "district_admin", "state_admin"];

function AddUserForm({ onDone }: { onDone: (msg: string) => void }) {
  const { user } = useSession();
  const [f, setF] = useState({ name: "", phone: "", role: "operator" as Role, area: "", systems: [] as string[], whatsapp: true });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const perSystem = f.role === "operator" || f.role === "supervisor";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const systems = perSystem ? SYSTEMS.filter((x) => f.systems.includes(x.id)).map((x) => x.siteCode).join(", ")
        : f.role === "cdd_admin" || f.role === "cdd_engineer" ? "All" : "Jurisdiction";
      const p = addPerson({ name: f.name.trim(), phone: f.phone, role: f.role, area: f.area.trim(), systems, whatsapp: f.whatsapp }, user!.name);
      onDone(`${p.name} added. They sign in with ${showPhone(p.phone)} and an SMS code, then set a PIN.`);
    } catch (err) { setError(err instanceof PeopleError ? err.message : String(err)); }
  };
  const ready = f.name.trim() && f.phone.trim() && f.area.trim() && (!perSystem || f.systems.length > 0);
  return (
    <Card>
      <form className="uform" onSubmit={submit} aria-labelledby="adduser-h">
        <h2 id="adduser-h" className="uform__title">Add a user</h2>
        <label className="field"><span className="field__label">Full name</span>
          <input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} autoFocus required /></label>
        <label className="field"><span className="field__label">Mobile number</span>
          <input className="input" inputMode="tel" placeholder="10-digit number" value={f.phone} onChange={(e) => { set("phone", e.target.value); setError(null); }} required />
          <span className="field__hint">They sign in with this number and a one-time SMS code.</span></label>
        <label className="field"><span className="field__label">Role</span>
          <select className="input" value={f.role} onChange={(e) => set("role", e.target.value as Role)}>
            {ROLES_ORDER.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select></label>
        <label className="field"><span className="field__label">Area</span>
          <input className="input" placeholder={f.role === "district_admin" ? "District" : f.role === "state_admin" ? "State" : "Gram Panchayat, block or ULB"} value={f.area} onChange={(e) => set("area", e.target.value)} required /></label>
        {perSystem && (
          <fieldset className="field uform__wide">
            <legend className="field__label">Systems</legend>
            <div className="row wrap">
              {SYSTEMS.map((x) => (
                <label key={x.id} className="check"><input type="checkbox" checked={f.systems.includes(x.id)}
                  onChange={(e) => set("systems", e.target.checked ? [...f.systems, x.id] : f.systems.filter((y) => y !== x.id))} />{x.siteCode}</label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="check uform__wide"><input type="checkbox" checked={f.whatsapp} onChange={(e) => set("whatsapp", e.target.checked)} />
          The person agrees to receive alerts on WhatsApp (without consent: in-app notifications only)</label>
        {error && <p className="field__error uform__wide" role="alert">{error}</p>}
        <div className="row uform__wide">
          <Button type="submit" disabled={!ready}>Add user</Button>
          <Button type="button" variant="ghost" onClick={() => onDone("")}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

/** Row actions; the outcome is announced in the page banner (the row may move to the other list). */
function UserActions({ p, self, onDone }: { p: Person; self: boolean; onDone: (msg: string) => void }) {
  const { user } = useSession();
  const [mode, setMode] = useState<"idle" | "reset" | "remove">("idle");
  const [reason, setReason] = useState("");
  const finish = (msg: string) => { setMode("idle"); setReason(""); onDone(msg); };
  if (self) return <span className="caption">You</span>;
  if (mode === "reset") return (
    <div className="uact">
      <span className="small">Reset {p.name}&apos;s PIN? They verify by SMS code and set a new one.</span>
      <div className="row">
        <Button size="sm" onClick={() => { resetPin(p.id, user!.name); finish(`${p.name}'s PIN was reset. They verify by SMS code and set a new PIN at next sign-in.`); }}>Reset PIN</Button>
        <Button size="sm" variant="ghost" onClick={() => setMode("idle")}>Cancel</Button>
      </div>
    </div>
  );
  if (mode === "remove") return (
    <form className="uact" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) { setAccess(p.id, false, user!.name, reason.trim()); finish(`${p.name}'s access was removed. They can no longer sign in, and any open session ends.`); } }}>
      <input className="input" placeholder="Reason, e.g. left the post" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus aria-label={`Reason for removing ${p.name}'s access`} />
      <div className="row">
        <Button size="sm" variant="destructive" disabled={!reason.trim()}>Remove access</Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setMode("idle")}>Cancel</Button>
      </div>
    </form>
  );
  return p.active ? (
    <div className="row">
      <Button size="sm" variant="ghost" onClick={() => setMode("reset")}>Reset PIN</Button>
      <Button size="sm" variant="ghost" onClick={() => setMode("remove")}>Remove access</Button>
    </div>
  ) : (
    <Button size="sm" variant="ghost" onClick={() => { setAccess(p.id, true, user!.name, null); finish(`${p.name}'s access was restored. They sign in again with an SMS code.`); }}>Restore access</Button>
  );
}

export function UsersPage() {
  const people = usePeople();
  const { user } = useSession();
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState<"active" | "removed">("active");
  const rows = people.filter((p) => p.active === (show === "active"));
  const removed = people.filter((p) => !p.active).length;
  return (
    <div className="stack">
      <PageHead title="Users" intro="Create users and assign role, area and systems. Reset PINs and remove access. WhatsApp consent is recorded when a person is added. Every change is written to the audit trail."
        actions={!adding && <Button icon="plus" onClick={() => { setAdding(true); setMsg(""); }}>Add user</Button>} />
      {adding && <AddUserForm onDone={(m) => { setAdding(false); setMsg(m); }} />}
      {msg && <div className="banner banner--ok" role="status">{msg}</div>}
      <div className="row">
        <Chip active={show === "active"} onClick={() => setShow("active")}>Active ({people.length - removed})</Chip>
        <Chip active={show === "removed"} onClick={() => setShow("removed")}>Access removed ({removed})</Chip>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Area</th><th>Systems</th><th>WhatsApp</th><th>PIN</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id}>
              <td className="strong">{p.name}</td><td className="small">{showPhone(p.phone)}</td><td className="small">{ROLE_LABEL[p.role]}</td>
              <td className="small">{p.area}</td><td className="small">{p.systems}</td>
              <td>{p.whatsapp ? <Badge tone="success">Consent</Badge> : <Badge>In-app only</Badge>}</td>
              <td>{!p.active ? <Badge tone="error">No access</Badge> : p.pinSet ? <Badge tone="success">Set</Badge> : <Badge tone="warning">Not set</Badge>}</td>
              <td><UserActions p={p} self={p.phone === user!.phone} onDone={setMsg} /></td>
            </tr>
          ))}</tbody>
        </table>
        {rows.length === 0 && <p className="muted small" style={{ padding: "var(--space-4)" }}>Nobody here.</p>}
      </div>
    </div>
  );
}

// ── Lab reports (supervisor and above) ───────────────────────────
const MAX_REPORT_MB = 15;

function UploadReportForm({ systems, onDone }: { systems: DemoSystem[]; onDone: (r: LabReport | null) => void }) {
  const demo = useDemo();
  const { user } = useSession();
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ systemId: systems[0]?.id ?? "", lab: "", sampleDate: "", period: "", points: [] as string[] });
  const [file, setFile] = useState<File | null>(null);
  const [values, setValues] = useState<Record<string, Partial<Record<ReportParam, string>>>>({});
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const pickFile = (x: File | null) => {
    setError(null);
    if (x && !(x.type === "application/pdf" || x.type.startsWith("image/"))) { setError("Choose a PDF or a photo of the report."); return; }
    if (x && x.size > MAX_REPORT_MB * 1024 * 1024) { setError(`The file is larger than ${MAX_REPORT_MB} MB.`); return; }
    setFile(x);
  };
  const ready = f.systemId && f.lab.trim() && f.sampleDate && f.sampleDate <= today && f.period.trim() && f.points.length > 0 && file;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || !file) return;
    const kept = Object.fromEntries(f.points.map((pt) => [pt, Object.fromEntries(Object.entries(values[pt] ?? {}).filter(([, v]) => v?.trim()))]).filter(([, v]) => Object.keys(v as object).length));
    const r = demo.uploadReport({ systemId: f.systemId, lab: f.lab.trim(), sampleDate: f.sampleDate, period: f.period.trim(), points: f.points,
      uploadedBy: user!.name, values: Object.keys(kept).length ? kept : undefined, file: { url: URL.createObjectURL(file), name: file.name, type: file.type } });
    onDone(r);
  };
  return (
    <Card>
      <form className="uform" onSubmit={submit} aria-labelledby="upload-h">
        <h2 id="upload-h" className="uform__title">Upload a lab report</h2>
        <label className="field"><span className="field__label">System</span>
          <select className="input" value={f.systemId} onChange={(e) => set("systemId", e.target.value)}>
            {systems.map((x) => <option key={x.id} value={x.id}>{x.siteCode} · {x.name}</option>)}
          </select></label>
        <label className="field"><span className="field__label">Lab</span>
          <input className="input" placeholder="Name of the testing lab" value={f.lab} onChange={(e) => set("lab", e.target.value)} required /></label>
        <label className="field"><span className="field__label">Sample date</span>
          <input className="input" type="date" max={today} value={f.sampleDate} onChange={(e) => set("sampleDate", e.target.value)} required /></label>
        <label className="field"><span className="field__label">Period covered</span>
          <input className="input" placeholder="e.g. Oct–Dec or Q3" value={f.period} onChange={(e) => set("period", e.target.value)} required /></label>
        <fieldset className="field uform__wide">
          <legend className="field__label">Sampling points in this report</legend>
          <div className="row wrap">
            {SAMPLING_POINTS.map((pt) => (
              <label key={pt} className="check"><input type="checkbox" checked={f.points.includes(pt)}
                onChange={(e) => set("points", e.target.checked ? SAMPLING_POINTS.filter((x) => x === pt || f.points.includes(x)) : f.points.filter((x) => x !== pt))} />{pt}</label>
            ))}
          </div>
          <span className="field__hint">After sand, carbon and UV only where the system has them.</span>
        </fieldset>
        <label className="field uform__wide"><span className="field__label">Report file (PDF or photo)</span>
          <input className="input" type="file" accept="application/pdf,image/*" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} required />
          <span className="field__hint">Up to {MAX_REPORT_MB} MB.</span></label>
        {f.points.length > 0 && (
          <fieldset className="field uform__wide">
            <legend className="field__label">Values from the report (optional)</legend>
            <span className="field__hint">Typed as printed on the report. The app does not judge them.</span>
            <div className="table-wrap">
              <table className="table rvals">
                <thead><tr><th>Sampling point</th>{REPORT_PARAMS.map((pp) => <th key={pp.key}>{pp.label}{pp.unit && <span className="caption"> ({pp.unit})</span>}</th>)}</tr></thead>
                <tbody>{f.points.map((pt) => (
                  <tr key={pt}><th scope="row" className="small">{pt}</th>
                    {REPORT_PARAMS.map((pp) => (
                      <td key={pp.key}><input className="input input--sm" inputMode="decimal" aria-label={`${pp.label} at ${pt}`} value={values[pt]?.[pp.key] ?? ""}
                        onChange={(e) => setValues((v) => ({ ...v, [pt]: { ...v[pt], [pp.key]: e.target.value } }))} /></td>
                    ))}</tr>
                ))}</tbody>
              </table>
            </div>
          </fieldset>
        )}
        {error && <p className="field__error uform__wide" role="alert">{error}</p>}
        <div className="row uform__wide">
          <Button type="submit" disabled={!ready}>Upload report</Button>
          <Button type="button" variant="ghost" onClick={() => onDone(null)}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

export function ReportsPage() {
  const role = useRole();
  const can = useCan();
  const demo = useDemo();
  const navigate = useNavigate();
  const [uploading, setUploading] = useState(false);
  const systems = systemsFor(role);
  const ids = new Set(systems.map((s) => s.id));
  const [site, setSite] = useParam("site");
  const reports = demo.reports.filter((r) => ids.has(r.systemId));
  const shown = reports.filter((r) => !site || r.systemId === site);
  const latest = (sid: string) => reports.filter((r) => r.systemId === sid).map((r) => r.sampleDate).sort().at(-1) ?? null;
  const gaps = systems.filter((s) => { const d = latest(s.id); return !d || (Date.now() - new Date(d).getTime()) / 86_400_000 > CONFIG_DEFAULTS.reportingGapDays; });
  return (
    <div className="stack">
      <PageHead title="Lab reports" intro="Store and display only: the app never scores, passes or fails a report, and never links one to an operator's task."
        actions={can("reports.upload") && !uploading ? <Button icon="plus" onClick={() => setUploading(true)}>Upload report</Button> : undefined} />
      {uploading && <UploadReportForm systems={systems} onDone={(r) => { setUploading(false); if (r) navigate(`/reports/${r.id}`); }} />}
      {gaps.length > 0 && <Banner>Reporting gap: no report in {CONFIG_DEFAULTS.reportingGapDays} days for {gaps.map((g) => g.siteCode).join(", ")}.</Banner>}
      <FilterBar count={`${shown.length} of ${reports.length} reports`} canClear={!!site} onClear={() => setSite("")}>
        <Select label="System" value={site} onChange={setSite}>
          <option value="">All systems</option>
          {systems.map((s) => <option key={s.id} value={s.id}>{s.siteCode} · {s.name}</option>)}
        </Select>
      </FilterBar>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Site</th><th>Lab</th><th>Sample date</th><th>Period</th><th>Sampling points</th><th>Uploaded by</th><th><span className="sr-only">Open</span></th></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id}><td className="strong">{systemById(r.systemId).siteCode}</td><td className="small">{r.lab}</td><td className="small">{r.sampleDate}</td><td className="small">{r.period}</td>
              <td className="small">{r.points.join(", ")}</td><td className="small">{r.uploadedBy}</td>
              <td><Link to={`/reports/${r.id}`} className="btn btn--secondary btn--sm">Read report<span className="sr-only">: {systemById(r.systemId).siteCode}, sampled {r.sampleDate}</span></Link></td></tr>
          ))}</tbody>
        </table>
        {shown.length === 0 && <p className="muted small" style={{ padding: "var(--space-4)" }}>{reports.length ? "No reports for this system." : "No reports yet."}</p>}
      </div>
    </div>
  );
}

export function ReportDetailPage() {
  const { id = "" } = useParams();
  const role = useRole();
  const demo = useDemo();
  const r = demo.reports.find((x) => x.id === id && systemsFor(role).some((s) => s.id === x.systemId));
  if (!r) return <EmptyState icon="file" title="Report not found or not in your area" />;
  const s = systemById(r.systemId);
  const hasValues = r.values && Object.keys(r.values).length > 0;
  return (
    <div className="stack">
      <nav className="caption" aria-label="Breadcrumb"><Link to="/reports">Lab reports</Link> › {s.siteCode}</nav>
      <PageHead overline={`${s.siteCode} · ${s.name}`} title={`Lab report · ${r.period}`}
        actions={r.file ? <a href={r.file.url} download={r.file.name} className="btn btn--secondary btn--md"><Icon name="file" />Download</a> : undefined} />
      <Banner>Shown as received. The app does not score, pass or fail lab reports, and does not link them to an operator's tasks.</Banner>
      <div className="cols">
        <Section title="Details">
          <Card>
            <dl className="kv">
              <dt>System</dt><dd><Link to={`/systems/${s.id}`}>{s.siteCode}</Link> · {s.name}</dd>
              <dt>Lab</dt><dd>{r.lab}</dd>
              <dt>Sample date</dt><dd>{r.sampleDate}</dd>
              <dt>Period</dt><dd>{r.period}</dd>
              <dt>Sampling points</dt><dd>{r.points.join(", ")}</dd>
              <dt>Uploaded by</dt><dd>{r.uploadedBy}{r.uploadedAt ? ` · ${when(r.uploadedAt)}` : ""}</dd>
            </dl>
          </Card>
        </Section>
        <Section title="Values from the report">
          {hasValues ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Sampling point</th>{REPORT_PARAMS.map((pp) => <th key={pp.key}>{pp.label}{pp.unit && <span className="caption"> ({pp.unit})</span>}</th>)}</tr></thead>
                <tbody>{r.points.map((pt) => (
                  <tr key={pt}><th scope="row" className="small">{pt}</th>{REPORT_PARAMS.map((pp) => <td key={pp.key} className="small">{r.values?.[pt]?.[pp.key] ?? "—"}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="muted small">No values were typed in at upload. See the report file.</p>}
        </Section>
      </div>
      <Section title="Report file">
        {r.file ? (r.file.type === "application/pdf"
          ? <object className="report-file" data={r.file.url} type="application/pdf" aria-label={`Lab report PDF: ${r.file.name}`}>
              <p className="small">This browser cannot show the PDF here. <a href={r.file.url} download={r.file.name}>Download {r.file.name}</a>.</p>
            </object>
          : <img className="report-file report-file--img" src={r.file.url} alt={`Lab report photo: ${r.file.name}`} />)
          : <Card><p className="small muted">{r.demo ? "Demo record: the original report file is not part of the demo data. Uploaded reports show their PDF or photo here." : "No file attached."}</p></Card>}
      </Section>
    </div>
  );
}

// ── Audit trail ──────────────────────────────────────────────────
export function AuditPage() {
  const role = useRole();
  const own = role === "supervisor";
  const all = useAudit();
  const visible = own ? all.filter((a) => /KA-DEMO-000[123]/.test(a.entity)) : all;
  const [q, setQ] = useParam("q");
  const [action, setAction] = useParam("action");
  const [who, setWho] = useParam("who");
  const [from, setFrom] = useParam("from");
  const [to, setTo] = useParam("to");
  const clear = useClearParams(["q", "action", "who", "from", "to"]);
  const needle = q.trim().toLowerCase();
  const rows = visible.filter((a) => (!action || a.action === action) && (!who || a.actor === who)
    && (!from || a.at.slice(0, 10) >= from) && (!to || a.at.slice(0, 10) <= to)
    && (!needle || `${a.entity} ${a.reason ?? ""} ${a.action} ${a.actor}`.toLowerCase().includes(needle)));
  const exportCsv = () => downloadCsv(`dewats-audit-${new Date().toISOString().slice(0, 10)}.csv`,
    [["When", "Who", "Action", "Record", "Reason"], ...rows.map((a) => [a.at, a.actor, a.action, a.entity, a.reason])]);
  return (
    <div className="stack">
      <PageHead title={own ? "Audit trail · your systems" : "Audit trail"} intro="Immutable record of every completion, override, escalation, hand-over, user and catalogue change."
        actions={role === "cdd_admin" ? <Button variant="secondary" icon="file" onClick={exportCsv} disabled={!rows.length}>{rows.length === visible.length ? "Export CSV" : `Export ${rows.length} shown`}</Button> : undefined} />
      <FilterBar count={`${rows.length} of ${visible.length} entries`} canClear={!!(q || action || who || from || to)} onClear={clear}>
        <Search label="Search" placeholder="Site code, task, person or reason" value={q} onChange={setQ} />
        <Select label="Action" value={action} onChange={setAction}>
          <option value="">All actions</option>
          {[...new Set(visible.map((a) => a.action))].sort().map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
        <Select label="Who" value={who} onChange={setWho}>
          <option value="">Anyone</option>
          {[...new Set(visible.map((a) => a.actor))].sort().map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
        <label className="filters__item"><span className="filters__label">From</span><input className="input input--sm" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="filters__item"><span className="filters__label">To</span><input className="input input--sm" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
      </FilterBar>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Reason</th></tr></thead>
          <tbody>{rows.map((a, n) => (
            <tr key={`${a.at}-${n}`}><td className="small">{when(a.at)}</td><td className="small">{a.actor}</td><td className="strong small">{a.action}</td><td className="small">{a.entity}</td><td className="small muted">{a.reason ?? "—"}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

// ── Onboarding (Admin registers; Engineer drafts) ────────────────
