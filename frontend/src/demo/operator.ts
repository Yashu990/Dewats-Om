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
export const byPriority = (a: Occurrence, b: Occurrence) => RANK[urgency(a)] - RANK[urgency(b)] || a.dueDate.localeCompare(b.dueDate);
