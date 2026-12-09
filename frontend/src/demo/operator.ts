import type { TaskDefinition } from "@dewats/contracts";
import { taskByCode } from "../catalogue/catalogue";
import { SEED_TASKS } from "@dewats/contracts/seed";

/**
 * Demo operator data: the Demo Operator looks after KA-DEMO-0001 (system s1).
 * Later these occurrences come from sync (lane F2): the next 14 days for the operator's sites.
 */
export const OPERATOR_SYSTEM_ID = "s1";

/** Chambers measured per module (set at onboarding, "number of chambers to measure"). */
export const CHAMBERS: Record<string, number> = { "SET-1": 2, "ABR-1": 6, "AF-1": 3 };

export interface Occurrence {
  id: string;
  taskCode: string;
  label: string; // module instance, e.g. SET-1
  dueDate: string; // yyyy-mm-dd
  /** Raised by a problem flag (emergency bundle) rather than the schedule. */
  origin?: "schedule" | "emergency";
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

export const OPERATOR_TASKS: Occurrence[] = [
  { id: "o1", taskCode: "SCR_REMOVE_SOLIDS", label: "SCR-1", dueDate: day(-1) },
  { id: "o2", taskCode: "FILTER_BACKWASH", label: "PSF-1", dueDate: day(-2) },
  { id: "o3", taskCode: "SLUDGE_MEASURE", label: "SET-1", dueDate: day(0) },
  { id: "o4", taskCode: "TANK_LEVEL", label: "CT-1", dueDate: day(0) },
  { id: "o5", taskCode: "UV_CHECK", label: "UV-1", dueDate: day(0) },
  { id: "o6", taskCode: "TANK_LEVEL", label: "TWS-1", dueDate: day(0) },
  { id: "o7", taskCode: "SITE_COVERS", label: "SITE-1", dueDate: day(0) },
  { id: "o8", taskCode: "UV_CLEAN_SLEEVE", label: "UV-1", dueDate: day(0) }, // before-and-after photos
];

/** Includes the system tasks (e.g. "Replace QR placard"), which are raised by the app, never scheduled. */
export const anyTask = (code: string): TaskDefinition | undefined => taskByCode(code) ?? SEED_TASKS.find((t) => t.code === code);

export type Urgency = "overdue" | "now" | "later";

/** Design doc "Open app": overdue, then due now in its window, then due later. */
export function urgency(o: Occurrence, now = new Date()): Urgency {
  const today = now.toISOString().slice(0, 10);
  if (o.dueDate < today) return "overdue";
  const f = anyTask(o.taskCode)?.frequency;
  const window = f && "window" in f ? f.window : undefined;
  const hhmm = now.toTimeString().slice(0, 5);
  return window && hhmm < window.start ? "later" : "now";
}

const RANK: Record<Urgency, number> = { overdue: 0, now: 1, later: 2 };
/** Emergency tasks (from a problem flag) come right after overdue ones. */
const rank = (o: Occurrence) => (o.origin === "emergency" && urgency(o) !== "overdue" ? 0.5 : RANK[urgency(o)]);
export const byPriority = (a: Occurrence, b: Occurrence) => rank(a) - rank(b) || a.dueDate.localeCompare(b.dueDate);

// ── My work (history) ───────────────────────────────────────────
/** One task the operator did (or missed), as the operator sees it in "My work". */
export interface WorkEntry {
  id: string;
  taskCode: string;
  label: string;
  dueDate: string; // yyyy-mm-dd
  doneAt: string | null; // null = not done
  readings: string[];
  /** The operator's own photo (today's demo tasks); older demo entries have none stored. */
  photoUrl?: string;
  voice?: { url: string; seconds: number; transcript?: string };
  status: "saved" | "sent" | "approved" | "returned" | "missed";
  comment?: string;
  late?: boolean;
  override?: boolean;
}

/** Booleans where "yes" is the healthy answer; for the rest "no" is healthy (no damage, no alarm...). */
const YES_IS_GOOD = new Set(["lamp_on", "duty_ok", "standby_ok", "done", "produced", "pump_running", "inflow_stopped", "refilled_to_level"]);
const RETURN_COMMENTS = [
  "Photo is blurred. Take it again closer to the screen.",
  "Reading looks wrong. Measure again and send.",
  "Photo does not show the module. Stand back and show the whole tank.",
];

/** Small seeded random so the demo history is the same on every load. */
function seeded(seed: number) {
  let s = seed >>> 0; // mulberry32
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readingFor(code: string, r: () => number): string[] {
  const t = anyTask(code);
  if (!t) return [];
  return t.readings.map((d) => {
    if (d.kind === "number") {
      const v = code === "FILTER_BACKWASH" ? (d.code === "inlet_pressure" ? 1.2 + r() * 0.6 : 0.8 + r() * 0.4).toFixed(1)
        : code === "PGF_SWIVEL" ? String(48 + Math.round(r() * 4)) : String(20 + Math.round(r() * 20));
      return `${d.label.en}: ${v} ${d.unit ?? ""}`.trim();
    }
    if (d.kind === "boolean") {
      const good = YES_IS_GOOD.has(d.code);
      const yes = r() < 0.06 ? !good : good;
      return `${d.label.en}: ${yes ? "Yes" : "No"}`;
    }
    if (d.kind === "text_location") return `${d.label.en}: —`;
    const choices = d.choices ?? [];
    const pick = r() < 0.85 ? choices[0] : choices[1 + Math.floor(r() * Math.max(1, choices.length - 1))] ?? choices[0];
    return `${d.label.en}: ${pick?.label.en ?? "—"}`;
  });
}

/** The demo operator's last 30 days at KA-DEMO-0001, following the catalogue's frequencies. */
function buildHistory(): WorkEntry[] {
  const r = seeded(7);
  const out: WorkEntry[] = [];
  const open = new Set(OPERATOR_TASKS.map((o) => `${o.taskCode}|${o.label}|${o.dueDate}`));
  for (let back = 1; back <= 30; back++) {
    const date = new Date(Date.now() - back * 86_400_000);
    const iso = date.toISOString().slice(0, 10);
    const due: [string, string][] = [["SCR_REMOVE_SOLIDS", "SCR-1"], ["TANK_LEVEL", "CT-1"], ["TANK_LEVEL", "TWS-1"], ["UV_CHECK", "UV-1"], ["SITE_COVERS", "SITE-1"]];
    if (date.getDay() === 1) due.push(["FILTER_BACKWASH", "PSF-1"], ["FILTER_BACKWASH", "ACF-1"], ["PUMP_DUTY_STANDBY", "CT-1"], ["SCR_CLEAN_PIPES", "SCR-1"]);
    if (date.getDate() === 25) due.push(["FREE_FLOW_INL_REG", "INL-1"], ["FREE_FLOW_INL_REG", "REG-1"], ["SITE_PIPES", "SITE-1"], ["PGF_WEEDS", "PGF-1"]);
    if (back === 12) due.push(["PGF_SWIVEL", "PGF-1"]);
    for (const [taskCode, label] of due) {
      if (open.has(`${taskCode}|${label}|${iso}`)) continue; // still open on Today
      const id = `h-${iso}-${taskCode}-${label}`;
      if (r() < 0.04) { out.push({ id, taskCode, label, dueDate: iso, doneAt: null, readings: [], status: "missed" }); continue; }
      const late = r() < 0.05;
      const window = (() => { const f = anyTask(taskCode)?.frequency; return f && "window" in f ? f.window : undefined; })();
      const startH = window ? Number(window.start.slice(0, 2)) : 9;
      const done = new Date(`${iso}T00:00:00`);
      done.setHours(startH + Math.floor(r() * 2), Math.floor(r() * 60));
      if (late) done.setDate(done.getDate() + 1);
      const roll = r();
      const status: WorkEntry["status"] = back <= 2 && roll < 0.5 ? "sent" : roll < 0.04 ? "returned" : "approved";
      out.push({
        id, taskCode, label, dueDate: iso, doneAt: done.toISOString(), readings: readingFor(taskCode, r), status,
        comment: status === "returned" ? RETURN_COMMENTS[Math.floor(r() * RETURN_COMMENTS.length)] : undefined,
        late, override: r() < 0.02,
      });
    }
  }
  return out;
}

export const OPERATOR_HISTORY: WorkEntry[] = buildHistory();
