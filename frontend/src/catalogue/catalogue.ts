import type { FrequencyRule, ModuleType, TaskDefinition } from "@dewats/contracts";
import { MODULE_TYPES, SEED_TASKS } from "@dewats/contracts/seed";

/**
 * The design doc's module taxonomy and seed task catalogue, read from the same source the
 * backend seeds the database from (@dewats/contracts/seed), with plain-language labels.
 */

export const STAGE_LABEL: Record<ModuleType["stage"], string> = {
  conveyance: "Conveyance", preliminary: "Preliminary", primary: "Primary", secondary: "Secondary",
  primary_secondary: "Primary + secondary", tertiary: "Tertiary", collection: "Collection",
  collection_reuse: "Collection / reuse", advanced: "Advanced", disinfection: "Disinfection",
  ancillary: "Ancillary", general: "General",
};

export const MODULE_LIST = MODULE_TYPES;

/** The 33 seed tasks (system tasks the app raises itself are left out). */
export const CATALOGUE_TASKS: TaskDefinition[] = SEED_TASKS.filter((t) => !t.tags.includes("system"));

export const tasksForModule = (code: string) => CATALOGUE_TASKS.filter((t) => t.moduleCodes.includes(code));
export const taskByCode = (code: string) => CATALOGUE_TASKS.find((t) => t.code === code);

const years = (months: number) => (months % 12 === 0 ? `${months / 12} year${months === 12 ? "" : "s"}` : `${months} months`);

export function frequencyLabel(f: FrequencyRule): string {
  switch (f.kind) {
    case "daily": return f.window ? `Daily, ${f.window.start}–${f.window.end}` : "Daily";
    case "weekly": return f.window ? `Weekly, ${f.window.start}–${f.window.end}` : "Weekly";
    case "every_n_days": return `Every ${f.n} days`;
    case "monthly": return "Monthly";
    case "every_n_months": return f.n === 12 ? "Yearly" : f.n % 12 === 0 ? `Every ${years(f.n)}` : `Every ${f.n} months`;
    case "yearly_range": return f.minMonths === f.maxMonths ? `Every ${years(f.maxMonths)}` : `Every ${f.minMonths / 12}–${years(f.maxMonths)}`;
    case "on_condition": return "On condition";
    case "follow_up": return "Follow-up";
    case "after_task": return "After each cleaning task";
  }
}

export const PERFORMER_LABEL: Record<TaskDefinition["performer"], string> = {
  operator: "Operator", supervisor: "Supervisor", service_provider: "Service provider",
};

const PHOTO_LABEL = { single: "Photo", before_after: "Before / after photo", service_report: "Service report photo" } as const;

/** "Reading or check captured" column, built from the task's readings and evidence. */
export function capturedLabel(t: TaskDefinition): string {
  const parts = t.readings.map((r) => {
    if (r.kind === "choice") return `${r.label.en}: ${r.choices?.map((c) => c.label.en).join(" / ")}`;
    if (r.kind === "boolean") return `${r.label.en}: yes / no`;
    if (r.kind === "number") return `${r.label.en}, ${r.unit ?? ""}${r.perChamber ? " per chamber" : ""}`.trim();
    return `${r.label.en}, location`;
  });
  if (t.evidence.photo !== "single") parts.push(PHOTO_LABEL[t.evidence.photo]);
  return parts.length ? parts.join("; ") : "Done";
}

export const photoLabel = (t: TaskDefinition) => PHOTO_LABEL[t.evidence.photo];

export const PPE_LABEL: Record<string, string> = {
  gloves: "Gloves", boots: "Boots", mask: "Mask", apron: "Apron", helmet: "Helmet", gas_detector: "Gas detector",
};

/** Design doc "Core data entities": what the app's own database holds. */
export const DATA_ENTITIES: { name: string; holds: string; links: string }[] = [
  { name: "System (site)", holds: "Site code (unique, never reused), type (DEWATS / greywater), design capacity KLD, path, status, optional geofence, CDD support period", links: "Jurisdiction, modules, users, hand-over record, external references" },
  { name: "Jurisdiction", holds: "State → District → Block / Taluk / ULB → Village / GP / Ward", links: "Location master loaded from the Local Government Directory (LGD)" },
  { name: "Module type", holds: "Code, name, stage, icon, reference guide, reference picture", links: "Task definitions" },
  { name: "Module instance", holds: "Label (e.g. ABR-1), sequence in train, upstream / downstream links, QR placard id, baseline site photo, per-instance parameters", links: "System, module type" },
  { name: "Task definition", holds: "The catalogue entry: what to do, how often, evidence, readings, rules and reference pictures", links: "Module type, media" },
  { name: "Media (reference library)", holds: "Reference pictures and step audio, per module type and per task step, per language", links: "Module type, task definition" },
  { name: "Task occurrence", holds: "Due date and time, window, status, origin (schedule, trigger, emergency, follow-up)", links: "Module instance, task definition" },
  { name: "Completion", holds: "Readings, photos, voice-notes with their transcripts, QR scan (module scanned, scan time), GPS, device time, sync time, operator", links: "Task occurrence" },
  { name: "Hand-over record", holds: "Hand-over date, as-built module list, commissioning certificate, handed over by, received by (GP / ULB), source (entered by hand or imported)", links: "System" },
  { name: "External reference", holds: "Source application, record id in that application", links: "System" },
  { name: "Reading definition", holds: "Name, unit, type, limits, trigger rule", links: "Task definition" },
  { name: "Load log", holds: "Date, recorded inflow, derived operating mode", links: "System" },
  { name: "Alert / escalation event", holds: "Type, tier, recipients, channel, resolution", links: "System, task occurrence" },
  { name: "Performance report", holds: "File, source lab, sample date, period, optional parameters", links: "System" },
  { name: "User / assignment", holds: "Name, phone, role, language, availability, assigned systems", links: "System, jurisdiction" },
  { name: "Audit log", holds: "Immutable record of every state change", links: "All" },
];
