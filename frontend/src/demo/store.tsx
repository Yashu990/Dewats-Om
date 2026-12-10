import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { expandPlaybook, SYMPTOM_LABEL, type Symptom } from "@dewats/contracts";
import { MODULE_TYPES, PLAYBOOKS, SEED_TASKS } from "@dewats/contracts/seed";
import { ALERTS, INBOX, LONG_TASKS, OVERDUE, PROPOSALS, REPORTS, REVIEW, SYSTEMS, TRAINS, daysAgo, type DemoAlert, type DemoInboxItem, type DemoReview, type LabReport, type LongTask } from "./data";
import type { VoiceNote } from "../features/operator/VoiceNote";
import { addAudit } from "./people";
import { OPERATOR_HISTORY, OPERATOR_SYSTEM_ID, OPERATOR_TASKS, anyTask, type Occurrence, type WorkEntry } from "./operator";
import { askToKeepStorage, idbGet, idbSet } from "../offline/idb";
import { enqueue, loadOutbox, outboxItems, setTransport, startSync, useOutbox, type OutboxItem } from "../offline/outbox";

/** What the operator captured for one task (design doc "Completion"). */
export interface Completion {
  at: string; // device time of completion
  readings: string[];
  photos: { label: string; dataUrl: string }[];
  scan: { label: string; at: string } | { override: true };
  /** false = saved on the phone, waiting in the outbox; true = the server has it. */
  sent: boolean;
  voiceNote?: VoiceNote;
}
export type NewCompletion = Omit<Completion, "sent">;

/** A placard override for a module, valid for the rest of the day once approved. */
export interface Override { status: "pending" | "approved"; alertId: string; day: string }

const today = () => new Date().toISOString().slice(0, 10);
const siteOf = (systemId: string) => SYSTEMS.find((x) => x.id === systemId)?.siteCode ?? systemId;
const OPERATOR = "Demo Operator";

/** Audit actions that count as overrides (design doc: placard, alert dismissal, reschedule, close, reassign; each with a reason). */
export const OVERRIDE_ACTION = {
  placard: "Approved placard override", alert: "Dismissed alert", close: "Closed task with reason",
  reschedule: "Rescheduled task", reassign: "Reassigned task",
} as const;

// ── What travels in the outbox (phone → server) ──────────────────
interface CompletionMsg { occ: Occurrence; completion: NewCompletion }
interface FlagMsg { stamp: number; at: string; label: string; symptom: Symptom; photoUrl: string; voice: VoiceNote | null; added: Occurrence[] }
interface OverrideMsg { alertId: string; label: string; at: string }

/** The operator's own day, kept on the phone so closing the app loses nothing. */
const PHONE_KEY = "phone";
interface PhoneState {
  day: string;
  done: Record<string, { c: NewCompletion; outboxId: string }>;
  extraTasks: Occurrence[];
  lastScan: { label: string; at: string } | null;
  overrides: Record<string, Override>;
}
const upsert = <T extends { id: string }>(list: T[], item: T) => [item, ...list.filter((x) => x.id !== item.id)];
const transcriptOf = (v: VoiceNote): DemoInboxItem["transcript"] => (v.transcript.status === "done"
  ? { status: "done", original: v.transcript.text, english: v.transcript.language === "en" ? v.transcript.text : undefined }
  : { status: "pending" });
/** Demo stand-in for the network round trip. */
const NETWORK_MS = 300;

/** In-memory demo state so dashboard actions visibly work. Replaced by API calls (TanStack Query) later. */
function useDemoState() {
  const [review, setReview] = useState(REVIEW);
  const [inbox, setInbox] = useState(INBOX);
  const [alerts, setAlerts] = useState(ALERTS);
  const [overdue, setOverdue] = useState(OVERDUE);
  const [proposals, setProposals] = useState(PROPOSALS);
  const [reports, setReports] = useState<LabReport[]>(REPORTS);
  const [longTasks, setLongTasks] = useState<LongTask[]>(LONG_TASKS);
  /** CDD advice on systems past their support period (view-only for CDD, so advice is all they can give). */
  const [advisories, setAdvisories] = useState<{ systemId: string; by: string; text: string; at: string }[]>([]);
  const [log, setLog] = useState<string[]>([]);
  // Operator side (demo operator, KA-DEMO-0001): kept on the phone (IndexedDB)
  const [ready, setReady] = useState(false);
  const [tasks, setTasks] = useState<Occurrence[]>(OPERATOR_TASKS);
  const [done, setDone] = useState<PhoneState["done"]>({});
  const [lastScan, setLastScan] = useState<{ label: string; at: string } | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  /** Supervisor's decision on an operator completion (by occurrence id), shown in the operator's "My work". */
  const [decisions, setDecisions] = useState<Record<string, { status: "approved" | "returned"; comment?: string }>>({});
  const note = (s: string) => setLog((l) => [s, ...l].slice(0, 5));
  const outbox = useOutbox();

  // Demo server: what the supervisor side receives once an outbox item is sent. Repeats are ignored (same ids).
  const receive = (item: OutboxItem) => {
    if (item.kind === "completion") {
      const { occ, completion: c } = item.payload as CompletionMsg;
      const t = anyTask(occ.taskCode);
      setReview((r) => upsert<DemoReview>(r, {
        id: `r-${occ.id}`, systemId: OPERATOR_SYSTEM_ID, module: occ.label, moduleCode: occ.label.split("-")[0]!,
        task: t?.name.en ?? occ.taskCode, referenceKey: t?.steps.find((x) => x.mediaKey)?.mediaKey ?? "SAFETY",
        operator: OPERATOR, completedAt: c.at, readings: c.readings,
        photos: c.photos.map((p) => (p.label === "before" ? "before" : p.label === "after" ? "after" : "single")),
        photoUrls: c.photos.map((p) => p.dataUrl),
        voiceNote: c.voiceNote ? { url: c.voiceNote.dataUrl, seconds: c.voiceNote.seconds, transcript: c.voiceNote.transcript.text ?? null } : undefined,
        flags: { placardOverride: "override" in c.scan, mediaPending: false },
      }));
      // A voice-note also goes to the supervisor's inbox (design doc "Inbox": voice-notes and problem flags).
      const v = c.voiceNote;
      if (v) {
        setInbox((i) => upsert<DemoInboxItem>(i, {
          id: `i-${occ.id}`, systemId: OPERATOR_SYSTEM_ID, kind: "voice_note", module: occ.label, operator: OPERATOR, at: c.at,
          task: t?.name.en, audioUrl: v.dataUrl, seconds: v.seconds, transcript: transcriptOf(v), replies: [], resolved: false,
        }));
      }
    } else if (item.kind === "flag") {
      const f = item.payload as FlagMsg;
      const site = siteOf(OPERATOR_SYSTEM_ID);
      const symptom = SYMPTOM_LABEL[f.symptom];
      setAlerts((a) => upsert<DemoAlert>(a, { id: `a-flag-${f.stamp}`, systemId: OPERATOR_SYSTEM_ID, kind: "problem", technical: false,
        title: `Problem flagged — ${symptom} at ${f.label}`,
        detail: `${OPERATOR} flagged "${symptom}" at ${site} ${f.label}. ${f.added.length ? `${f.added.length} emergency tasks added for today.` : "No tasks added; see the photo and voice-note in the inbox."}`,
        at: f.at, resolved: false }));
      setInbox((i) => upsert<DemoInboxItem>(i, {
        id: `i-flag-${f.stamp}`, systemId: OPERATOR_SYSTEM_ID, kind: "problem_flag", module: f.label, operator: OPERATOR, at: f.at,
        symptom, photoUrl: f.photoUrl, audioUrl: f.voice?.dataUrl, seconds: f.voice?.seconds,
        raised: f.added.map((b) => `${anyTask(b.taskCode)?.name.en ?? b.taskCode} · ${b.label}`),
        noVoice: !f.voice, transcript: f.voice ? transcriptOf(f.voice) : { status: "done" }, replies: [], resolved: false,
      }));
    } else {
      const o = item.payload as OverrideMsg;
      setAlerts((a) => upsert<DemoAlert>(a, { id: o.alertId, systemId: OPERATOR_SYSTEM_ID, kind: "placard_override", technical: false, placardLabel: o.label,
        title: `Placard override requested — ${o.label}`, detail: `${OPERATOR} could not scan the placard at ${siteOf(OPERATOR_SYSTEM_ID)}. Photo of the module attached.`, at: o.at, resolved: false }));
    }
  };

  // Open: read the phone's saved day and outbox, then start sending.
  useEffect(() => {
    let live = true;
    void (async () => {
      await loadOutbox();
      const phone = await idbGet<PhoneState>(PHONE_KEY).catch(() => undefined);
      if (!live) return;
      const day = today();
      const saved = phone?.day === day ? phone : undefined;
      // The outbox is the record of what was done: rebuild today's work from it too, in case the app closed mid-save.
      const items = outboxItems().filter((i) => i.at.slice(0, 10) === day);
      const fromOutbox: PhoneState["done"] = {};
      for (const i of items) if (i.kind === "completion") { const m = i.payload as CompletionMsg; fromOutbox[m.occ.id] = { c: m.completion, outboxId: i.id }; }
      const flagged = items.flatMap((i) => (i.kind === "flag" ? (i.payload as FlagMsg).added : []));
      const extra = [...(saved?.extraTasks ?? []), ...flagged.filter((o) => !saved?.extraTasks.some((x) => x.id === o.id))];
      setDone({ ...fromOutbox, ...saved?.done });
      setTasks([...OPERATOR_TASKS, ...extra]);
      if (saved) { setLastScan(saved.lastScan); setOverrides(saved.overrides); }
      for (const i of outboxItems()) if (i.sentAt) receive(i); // the demo server forgets on reload; the real one does not
      setTransport(async (item) => {
        if (!navigator.onLine) throw new Error("offline");
        await new Promise((r) => setTimeout(r, NETWORK_MS));
        if (!navigator.onLine) throw new Error("offline");
        receive(item);
      });
      setReady(true);
      askToKeepStorage();
      startSync();
    })();
    return () => { live = false; };
  }, []); // once: receive only uses state setters

  // Keep the operator's day on the phone.
  useEffect(() => {
    if (!ready) return;
    const state: PhoneState = { day: today(), done, extraTasks: tasks.filter((t) => !OPERATOR_TASKS.some((o) => o.id === t.id)), lastScan, overrides };
    void idbSet(PHONE_KEY, state).catch(() => undefined);
  }, [ready, done, tasks, lastScan, overrides]);

  const completions = useMemo(() => {
    const sent = new Set(outbox.items.filter((i) => i.sentAt).map((i) => i.id));
    return Object.fromEntries(Object.entries(done).map(([id, d]) => [id, { ...d.c, sent: sent.has(d.outboxId) }])) as Record<string, Completion>;
  }, [done, outbox.items]);

  return useMemo(() => ({
    ready, review, inbox, alerts, overdue, proposals, log, reports, longTasks, advisories,
    tasks, completions, lastScan, overrides,
    /** Everything the operator did or missed: today's completions first, then the last 30 days. */
    workLog(): WorkEntry[] {
      const todays = tasks.filter((o) => completions[o.id]).map((o): WorkEntry => {
        const c = completions[o.id]!;
        const d = decisions[o.id];
        return {
          id: o.id, taskCode: o.taskCode, label: o.label, dueDate: o.dueDate, doneAt: c.at, readings: c.readings,
          photoUrl: c.photos.at(-1)?.dataUrl, voice: c.voiceNote ? { url: c.voiceNote.dataUrl, seconds: c.voiceNote.seconds, transcript: c.voiceNote.transcript.text } : undefined, status: d?.status ?? (c.sent ? "sent" : "saved"), comment: d?.comment,
          late: c.at.slice(0, 10) > o.dueDate, override: "override" in c.scan,
        };
      });
      return [...todays.sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? "")), ...OPERATOR_HISTORY];
    },
    /** A valid scan of a module's placard (checked offline against the signed code). */
    recordScan(label: string) { setLastScan({ label, at: new Date().toISOString() }); },
    /** True if the operator may submit tasks on this module now: scanned it, or an approved override today. */
    atModule(label: string) {
      const o = overrides[label];
      return lastScan?.label === label || (o?.status === "approved" && o.day === today());
    },
    /** Saves the completion on the phone (resolves once saved); it is sent when there is a network. */
    completeTask(occ: Occurrence, c: NewCompletion): Promise<void> {
      const outboxId = `c-${occ.id}-${c.at}`;
      setDone((m) => ({ ...m, [occ.id]: { c, outboxId } }));
      return enqueue<CompletionMsg>("completion", outboxId, { occ, completion: c });
    },
    /** Operator could not scan: ask the supervisor for a one-day override; a "replace placard" task is raised. */
    requestOverride(label: string): Promise<void> {
      const at = new Date().toISOString();
      const alertId = `a-ovr-${label}-${Date.now()}`;
      setOverrides((o) => ({ ...o, [label]: { status: "pending", alertId, day: today() } }));
      setTasks((t) => (t.some((x) => x.id === `o-placard-${label}`) ? t
        : [...t, { id: `o-placard-${label}`, taskCode: "SYS_REPLACE_PLACARD", label: "SITE-1", dueDate: today() }]));
      return enqueue<OverrideMsg>("override", alertId, { alertId, label, at });
    },
    /**
     * Flag a problem (design doc "Flag a problem"): the emergency bundle is added to today's tasks on the phone
     * straight away (no network needed); the supervisor's alert and inbox item go through the outbox.
     */
    flagProblem(f: { label: string; symptom: Symptom; photoUrl: string; voice: VoiceNote | null }): { added: { taskCode: string; label: string }[]; alreadyOpen: number; outboxId: string; saved: Promise<void> } {
      const playbook = PLAYBOOKS.find((p) => p.symptom === f.symptom)!;
      const train = (TRAINS[OPERATOR_SYSTEM_ID] ?? []).map((m) => ({ label: m.label, code: m.code }));
      const bundle = expandPlaybook({ playbook, train, flaggedLabel: f.label, tasks: SEED_TASKS, moduleTypes: MODULE_TYPES });
      const open = new Set(tasks.filter((o) => !completions[o.id] && o.dueDate <= today()).map((o) => `${o.taskCode}|${o.label}`));
      const added = bundle.filter((b) => !open.has(`${b.taskCode}|${b.label}`));
      const stamp = Date.now();
      const occs = added.map((b, n): Occurrence => ({ id: `e${stamp}-${n}`, taskCode: b.taskCode, label: b.label, dueDate: today(), origin: "emergency" }));
      setTasks((t) => [...t, ...occs]);
      const outboxId = `f-${stamp}`;
      const saved = enqueue<FlagMsg>("flag", outboxId, { stamp, at: new Date().toISOString(), label: f.label, symptom: f.symptom, photoUrl: f.photoUrl, voice: f.voice, added: occs });
      return { added, alreadyOpen: bundle.length - added.length, outboxId, saved };
    },
    decideReview(id: string, decision: "accept" | "return", comment: string | undefined, by: string) {
      const it = review.find((x) => x.id === id);
      setReview((r) => r.filter((x) => x.id !== id));
      if (it) addAudit({ actor: by, action: decision === "accept" ? "Accepted task" : "Returned task", entity: `${siteOf(it.systemId)} · ${it.module} · ${it.task}`, reason: comment ?? null });
      if (id.startsWith("r-")) setDecisions((d) => ({ ...d, [id.slice(2)]: { status: decision === "accept" ? "approved" : "returned", comment } }));
      note(decision === "accept" ? "Task accepted" : `Task returned to operator: ${comment}`);
    },
    replyInbox(id: string, text: string, by: string) {
      const it = inbox.find((x) => x.id === id);
      setInbox((i) => i.map((x) => (x.id === id ? { ...x, replies: [...x.replies, { by, text, at: daysAgo(0) }] } : x)));
      if (it) addAudit({ actor: by, action: "Replied to operator", entity: `${siteOf(it.systemId)} · ${it.module} · ${it.operator}`, reason: text });
      note("Reply sent to operator");
    },
    resolveInbox(id: string, by: string) {
      const it = inbox.find((x) => x.id === id);
      setInbox((i) => i.map((x) => (x.id === id ? { ...x, resolved: true } : x)));
      if (it) addAudit({ actor: by, action: it.kind === "problem_flag" ? "Resolved problem flag" : "Resolved voice-note", entity: `${siteOf(it.systemId)} · ${it.module}${it.symptom ? ` · ${it.symptom}` : ""}`, reason: null });
      note("Marked resolved");
    },
    /** Supervisor's correction of a transcript: kept beside the original and written to the audit trail. */
    correctTranscript(id: string, text: string, by: string) {
      const it = inbox.find((x) => x.id === id);
      if (!it) return;
      setInbox((i) => i.map((x) => (x.id === id ? { ...x, transcript: { ...x.transcript, corrected: { text, by, at: new Date().toISOString() } } } : x)));
      addAudit({ actor: by, action: "Corrected transcript", entity: `${siteOf(it.systemId)} · ${it.module} · ${it.operator}`, reason: `“${it.transcript.corrected?.text ?? it.transcript.original ?? ""}” → “${text}”` });
      note("Transcript corrected");
    },
    /** Move an overdue task to a new date (an override with a reason): it leaves the escalation queue. */
    rescheduleOverdue(id: string, newDate: string, reason: string, by: string) {
      const o = overdue.find((x) => x.id === id);
      setOverdue((list) => list.filter((x) => x.id !== id));
      if (o) addAudit({ actor: by, action: OVERRIDE_ACTION.reschedule, entity: `${siteOf(o.systemId)} · ${o.module} · ${o.task}`, reason: `To ${newDate}: ${reason}` });
      note(`Task rescheduled to ${newDate}`);
    },
    /** An official nudges the supervisor about an escalated task: shown on the task, logged. */
    remindSupervisor(id: string, text: string, by: string, role: string) {
      const o = overdue.find((x) => x.id === id);
      setOverdue((list) => list.map((x) => (x.id === id ? { ...x, reminders: [...(x.reminders ?? []), { by, role, text, at: new Date().toISOString() }] } : x)));
      if (o) addAudit({ actor: by, action: "Reminded supervisor", entity: `${siteOf(o.systemId)} · ${o.module} · ${o.task}`, reason: text });
      note("Reminder sent to the supervisor");
    },
    bookVendor(id: string, v: { name: string; date: string; phone?: string }, by: string) {
      const t = longTasks.find((x) => x.id === id);
      setLongTasks((l) => l.map((x) => (x.id === id ? { ...x, vendorBooked: true, vendor: { ...v, by } } : x)));
      if (t) addAudit({ actor: by, action: "Booked service provider", entity: `${siteOf(t.systemId)} · ${t.module} · ${t.task}`, reason: `${v.name} on ${v.date}` });
      note(`Vendor booked: ${v.name}`);
    },
    completeLongTask(id: string, noteText: string, by: string) {
      const t = longTasks.find((x) => x.id === id);
      setLongTasks((l) => l.map((x) => (x.id === id ? { ...x, done: { at: new Date().toISOString(), by, note: noteText } } : x)));
      if (t) addAudit({ actor: by, action: "Recorded maintenance done", entity: `${siteOf(t.systemId)} · ${t.module} · ${t.task}`, reason: noteText });
      note("Maintenance recorded as done");
    },
    addAdvisory(systemId: string, text: string, by: string) {
      setAdvisories((a) => [{ systemId, by, text, at: new Date().toISOString() }, ...a]);
      addAudit({ actor: by, action: "Added advisory comment", entity: siteOf(systemId), reason: text });
      note("Advice saved and shown to the supervisor on the system page");
    },
    resolveAlert(id: string, how: string, by: string) {
      const al = alerts.find((x) => x.id === id);
      if (al?.kind === "placard_override" && al.placardLabel) {
        const label = al.placardLabel;
        setOverrides((o) => ({ ...o, [label]: { status: "approved", alertId: id, day: today() } }));
        addAudit({ actor: by, action: OVERRIDE_ACTION.placard, entity: `${siteOf(al.systemId)} · ${label} · rest of today`, reason: how });
      } else if (al) {
        addAudit({ actor: by, action: OVERRIDE_ACTION.alert, entity: `${siteOf(al.systemId)} · ${al.title}`, reason: how });
      }
      setAlerts((a) => a.map((x) => (x.id === id ? { ...x, resolved: true } : x)));
      note(`Alert resolved: ${how}`);
    },
    /** Close an overdue task with a reason (an override, written to the audit trail). */
    closeOverdue(id: string, reason: string, by: string) {
      const o = overdue.find((x) => x.id === id);
      setOverdue((list) => list.filter((x) => x.id !== id));
      if (o) addAudit({ actor: by, action: OVERRIDE_ACTION.close, entity: `${siteOf(o.systemId)} · ${o.module} · ${o.task}`, reason });
      note(`Task closed with reason: ${reason}`);
    },
    reassignOverdue(id: string, to: string, by: string) {
      const o = overdue.find((x) => x.id === id);
      setOverdue((list) => list.filter((x) => x.id !== id));
      if (o) addAudit({ actor: by, action: OVERRIDE_ACTION.reassign, entity: `${siteOf(o.systemId)} · ${o.module} · ${o.task}`, reason: `To ${to}` });
      note(`Task reassigned to ${to}`);
    },
    /** Store and display only: a report is never scored and never linked to an operator's task. */
    uploadReport(r: Omit<LabReport, "id" | "uploadedAt">): LabReport {
      const report: LabReport = { ...r, id: `lr${Date.now()}`, uploadedAt: new Date().toISOString() };
      setReports((rs) => [report, ...rs]);
      const site = SYSTEMS.find((x) => x.id === r.systemId)?.siteCode ?? r.systemId;
      addAudit({ actor: r.uploadedBy, action: "Uploaded lab report", entity: `${site} · ${r.lab} · sampled ${r.sampleDate}`, reason: r.points.join(", ") });
      note("Lab report uploaded");
      return report;
    },
    /** CDD Engineer proposes a catalogue change; the CDD Admin approves or rejects it. */
    proposeChange(task: string, change: string, by: string) {
      setProposals((ps) => [{ id: `p${Date.now()}`, task, change, by, at: new Date().toISOString() }, ...ps]);
      addAudit({ actor: by, action: "Proposed catalogue change", entity: `Task: ${task}`, reason: change });
      note("Change sent to the CDD Admin for approval");
    },
    decideProposal(id: string, approve: boolean, by = "CDD Admin") {
      const p = proposals.find((x) => x.id === id);
      setProposals((ps) => ps.filter((x) => x.id !== id));
      if (p) addAudit({ actor: by, action: approve ? "Approved catalogue change" : "Rejected catalogue change", entity: `Task: ${p.task}`, reason: p.change });
      note(approve ? "Catalogue change approved" : "Catalogue change rejected");
    },
  }), [ready, review, inbox, alerts, overdue, proposals, log, reports, longTasks, advisories, tasks, completions, lastScan, overrides, decisions]);
}

type DemoApi = ReturnType<typeof useDemoState>;
const Ctx = createContext<DemoApi | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const api = useDemoState();
  // Wait for the phone's saved work (a few milliseconds) so no screen shows a done task as still to do.
  return api.ready ? <Ctx.Provider value={api}>{children}</Ctx.Provider> : null;
}

export function useDemo() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDemo outside DemoProvider");
  return v;
}
