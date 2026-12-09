import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { ALERTS, INBOX, OVERDUE, PROPOSALS, REVIEW, SYSTEMS, daysAgo, type DemoReview } from "./data";
import { OPERATOR_HISTORY, OPERATOR_SYSTEM_ID, OPERATOR_TASKS, anyTask, type Occurrence, type WorkEntry } from "./operator";

/** What the operator captured for one task (design doc "Completion"). */
export interface Completion {
  at: string; // device time of completion
  readings: string[];
  photos: { label: string; dataUrl: string }[];
  scan: { label: string; at: string } | { override: true };
  sent: boolean; // false = "saved on phone", sent when the network returns
}

/** A placard override for a module, valid for the rest of the day once approved. */
export interface Override { status: "pending" | "approved"; alertId: string; day: string }

const today = () => new Date().toISOString().slice(0, 10);

/** In-memory demo state so dashboard actions visibly work. Replaced by API calls (TanStack Query) later. */
function useDemoState() {
  const [review, setReview] = useState(REVIEW);
  const [inbox, setInbox] = useState(INBOX);
  const [alerts, setAlerts] = useState(ALERTS);
  const [overdue, setOverdue] = useState(OVERDUE);
  const [proposals, setProposals] = useState(PROPOSALS);
  const [log, setLog] = useState<string[]>([]);
  // Operator side (demo operator, KA-DEMO-0001)
  const [tasks, setTasks] = useState<Occurrence[]>(OPERATOR_TASKS);
  const [completions, setCompletions] = useState<Record<string, Completion>>({});
  const [lastScan, setLastScan] = useState<{ label: string; at: string } | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  /** Supervisor's decision on an operator completion (by occurrence id), shown in the operator's "My work". */
  const [decisions, setDecisions] = useState<Record<string, { status: "approved" | "returned"; comment?: string }>>({});
  const note = (s: string) => setLog((l) => [s, ...l].slice(0, 5));

  return useMemo(() => ({
    review, inbox, alerts, overdue, proposals, log,
    tasks, completions, lastScan, overrides,
    /** Everything the operator did or missed: today's completions first, then the last 30 days. */
    workLog(): WorkEntry[] {
      const todays = tasks.filter((o) => completions[o.id]).map((o): WorkEntry => {
        const c = completions[o.id]!;
        const d = decisions[o.id];
        return {
          id: o.id, taskCode: o.taskCode, label: o.label, dueDate: o.dueDate, doneAt: c.at, readings: c.readings,
          photoUrl: c.photos.at(-1)?.dataUrl, status: d?.status ?? (c.sent ? "sent" : "saved"), comment: d?.comment,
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
    completeTask(occ: Occurrence, c: Completion) {
      setCompletions((m) => ({ ...m, [occ.id]: c }));
      const t = anyTask(occ.taskCode);
      const item: DemoReview = {
        id: `r-${occ.id}`, systemId: OPERATOR_SYSTEM_ID, module: occ.label, moduleCode: occ.label.split("-")[0]!,
        task: t?.name.en ?? occ.taskCode, referenceKey: t?.steps.find((x) => x.mediaKey)?.mediaKey ?? "SAFETY",
        operator: "Demo Operator", completedAt: c.at, readings: c.readings,
        photos: c.photos.map((p) => (p.label === "before" ? "before" : p.label === "after" ? "after" : "single")),
        photoUrls: c.photos.map((p) => p.dataUrl),
        flags: { placardOverride: "override" in c.scan, mediaPending: !c.sent },
      };
      setReview((r) => [item, ...r]);
    },
    /** Operator could not scan: ask the supervisor for a one-day override; a "replace placard" task is raised. */
    requestOverride(label: string) {
      const id = `a-ovr-${label}-${Date.now()}`;
      const site = SYSTEMS.find((x) => x.id === OPERATOR_SYSTEM_ID)!.siteCode;
      setAlerts((a) => [{ id, systemId: OPERATOR_SYSTEM_ID, kind: "placard_override", technical: false, placardLabel: label,
        title: `Placard override requested — ${label}`, detail: `Demo Operator could not scan the placard at ${site}. Photo of the module attached.`, at: new Date().toISOString(), resolved: false }, ...a]);
      setOverrides((o) => ({ ...o, [label]: { status: "pending", alertId: id, day: today() } }));
      setTasks((t) => (t.some((x) => x.taskCode === "SYS_REPLACE_PLACARD" && x.label === "SITE-1" && x.id.endsWith(label)) ? t
        : [...t, { id: `o-placard-${label}`, taskCode: "SYS_REPLACE_PLACARD", label: "SITE-1", dueDate: today() }]));
    },
    decideReview(id: string, decision: "accept" | "return", comment?: string) {
      setReview((r) => r.filter((x) => x.id !== id));
      if (id.startsWith("r-")) setDecisions((d) => ({ ...d, [id.slice(2)]: { status: decision === "accept" ? "approved" : "returned", comment } }));
      note(decision === "accept" ? "Task accepted" : `Task returned to operator: ${comment}`);
    },
    replyInbox(id: string, text: string, by: string) {
      setInbox((i) => i.map((x) => (x.id === id ? { ...x, replies: [...x.replies, { by, text, at: daysAgo(0) }] } : x)));
      note("Reply sent to operator");
    },
    resolveInbox(id: string) {
      setInbox((i) => i.map((x) => (x.id === id ? { ...x, resolved: true } : x)));
      note("Marked resolved");
    },
    resolveAlert(id: string, how: string) {
      const al = alerts.find((x) => x.id === id);
      if (al?.kind === "placard_override" && al.placardLabel) {
        const label = al.placardLabel;
        setOverrides((o) => ({ ...o, [label]: { status: "approved", alertId: id, day: today() } }));
      }
      setAlerts((a) => a.map((x) => (x.id === id ? { ...x, resolved: true } : x)));
      note(`Alert resolved: ${how}`);
    },
    closeOverdue(id: string, reason: string) {
      setOverdue((o) => o.filter((x) => x.id !== id));
      note(`Task closed with reason: ${reason}`);
    },
    reassignOverdue(id: string, to: string) {
      setOverdue((o) => o.filter((x) => x.id !== id));
      note(`Task reassigned to ${to}`);
    },
    decideProposal(id: string, approve: boolean) {
      setProposals((p) => p.filter((x) => x.id !== id));
      note(approve ? "Catalogue change approved" : "Catalogue change rejected");
    },
  }), [review, inbox, alerts, overdue, proposals, log, tasks, completions, lastScan, overrides, decisions]);
}

type DemoApi = ReturnType<typeof useDemoState>;
const Ctx = createContext<DemoApi | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useDemoState()}>{children}</Ctx.Provider>;
}

export function useDemo() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDemo outside DemoProvider");
  return v;
}
