import { useSyncExternalStore } from "react";
import { CONFIG_DEFAULTS, ConfigValues, ModuleCode, type ModuleType, type TaskDefinition, type TreatmentStage } from "@dewats/contracts";
import { CATALOGUE_TASKS, MODULE_LIST, STAGE_LABEL } from "../catalogue/catalogue";
import { MODULES, REFERENCE_PICTURES, setPictureUrl, type ReferencePicture } from "../reference/library";
import { SYSTEMS } from "./data";
import { registrationFor, type SystemParams } from "./registry";
import { addAudit } from "./people";

/**
 * Demo store for the CDD Admin's catalogue, settings, parameter and hand-over changes, kept in
 * localStorage (like the people register) so they survive a reload and every screen sees them.
 * On load the changes are applied to the shared lists (tasks, module types, pictures, systems,
 * defaults), the same way the onboarding registry does. With a real backend these are the
 * catalogue, config, systems and hand-over routes, and the audit_log table.
 */

export class AdminError extends Error {}

export interface HandOver {
  date: string;
  handedOverBy: string;
  receivedBy: string;
  certificate: { name: string; dataUrl: string } | null;
  recordedBy: string;
  at: string;
}

export type ParamOverrides = Partial<Omit<SystemParams, "desludgingIntervalMonths">>;
export type CustomPicture = ReferencePicture & { dataUrl: string };

interface State {
  settings: Partial<ConfigValues>;
  params: Record<string, ParamOverrides>;
  handovers: Record<string, HandOver>;
  supportEndsOn: Record<string, string>;
  tasks: TaskDefinition[];
  modules: ModuleType[];
  pictures: CustomPicture[];
  /** Built-in pictures whose image the Admin replaced: key → data URL. */
  replaced: Record<string, string>;
}

const KEY = "dewats.demo.admin";
const EMPTY: State = { settings: {}, params: {}, handovers: {}, supportEndsOn: {}, tasks: [], modules: [], pictures: [], replaced: {} };

/** The shipped defaults, kept to show what a setting was before the Admin changed it. */
export const SHIPPED_DEFAULTS: ConfigValues = structuredClone(CONFIG_DEFAULTS);
const SHIPPED_SUPPORT = new Map(SYSTEMS.map((s) => [s.id, s.supportEndsOn]));

function load(): State {
  try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<State>) }; } catch { return { ...EMPTY }; }
}

let state: State = load();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

function commit(next: State) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); }
  catch { throw new AdminError("The phone's storage is full. Use a smaller file."); }
  state = next;
  apply();
  listeners.forEach((l) => l());
}

/** Push the Admin's changes into the shared lists every screen reads. */
function apply() {
  Object.assign(CONFIG_DEFAULTS, SHIPPED_DEFAULTS, state.settings);
  for (const s of SYSTEMS) s.supportEndsOn = state.supportEndsOn[s.id] ?? SHIPPED_SUPPORT.get(s.id) ?? s.supportEndsOn;
  for (const t of state.tasks) if (!CATALOGUE_TASKS.some((x) => x.code === t.code)) CATALOGUE_TASKS.push(t);
  for (const m of state.modules) {
    if (!MODULE_LIST.some((x) => x.code === m.code)) MODULE_LIST.push(m);
    if (!MODULES.some((x) => x.code === m.code)) MODULES.push({ code: m.code, name: m.name.en, stage: STAGE_LABEL[m.stage], subAssets: m.subAssets.map((a) => a.en) });
  }
  for (const p of state.pictures) {
    if (!REFERENCE_PICTURES.some((x) => x.key === p.key)) REFERENCE_PICTURES.push({ key: p.key, title: p.title, shows: p.shows, kind: p.kind, modules: p.modules, usedIn: p.usedIn });
    setPictureUrl(p.key, p.dataUrl);
  }
  for (const [k, url] of Object.entries(state.replaced)) setPictureUrl(k, url);
}
apply();

/** Re-render when anything here changes. */
export const useAdmin = () => useSyncExternalStore(subscribe, () => state);
export const handoverFor = (systemId: string): HandOver | undefined => state.handovers[systemId];

// ── Settings ─────────────────────────────────────────────────────
/** Settings the Admin can change here; the rest are fixed in v1 or set per system at onboarding. */
export const EDITABLE_SETTINGS: { key: keyof ConfigValues; label: string; unit?: string; kind: "int" | "num" | "time" | "bool" }[] = [
  { key: "taskDueTime", label: "Task due time", kind: "time" },
  { key: "schedulingHorizonDays", label: "Scheduling horizon", unit: "days", kind: "int" },
  { key: "photosPerTask", label: "Photos per task", kind: "int" },
  { key: "photosPerBeforeAfterTask", label: "Photos for before / after tasks", kind: "int" },
  { key: "geofenceEnabled", label: "Geofence on by default", kind: "bool" },
  { key: "geofenceRadiusM", label: "Geofence radius", unit: "m", kind: "num" },
  { key: "voiceTranscriptionEnabled", label: "Voice-note transcription", kind: "bool" },
  { key: "voiceNoteMaxSeconds", label: "Longest voice-note", unit: "seconds", kind: "int" },
  { key: "cddSupportPeriodMonths", label: "CDD support period for new systems", unit: "months", kind: "int" },
  { key: "sludgeTriggerCm", label: "Sludge trigger depth", unit: "cm", kind: "num" },
  { key: "residualSludgeTargetCm", label: "Residual sludge target", unit: "cm", kind: "num" },
  { key: "residualSludgeBandLowCm", label: "Residual sludge band, low", unit: "cm", kind: "num" },
  { key: "residualSludgeBandHighCm", label: "Residual sludge band, high", unit: "cm", kind: "num" },
  { key: "filterPressureDiffLimitKgCm2", label: "Filter pressure limit", unit: "kg/cm²", kind: "num" },
  { key: "unusualFlowFollowUpDays", label: "Unusual-flow follow-up", unit: "days", kind: "int" },
  { key: "underloadedPct", label: "Underloaded below", unit: "% of capacity", kind: "num" },
  { key: "underloadedDays", label: "Underloaded for", unit: "days", kind: "int" },
  { key: "overloadedPct", label: "Overloaded above", unit: "% of capacity", kind: "num" },
  { key: "overloadedDays", label: "Overloaded for", unit: "days", kind: "int" },
  { key: "noSyncAlertDays", label: "No-sync alert after", unit: "days", kind: "int" },
  { key: "longTaskLeadReminderDays", label: "Long-task lead reminder", unit: "days", kind: "int" },
  { key: "reportingGapDays", label: "Lab report gap alert after", unit: "days", kind: "int" },
  { key: "photoMaxKb", label: "Largest task photo", unit: "KB", kind: "int" },
  { key: "referencePictureMaxKb", label: "Largest reference picture", unit: "KB", kind: "int" },
];

export const showSetting = (v: unknown) => (typeof v === "boolean" ? (v ? "On" : "Off") : String(v));

/** Save changed settings (validated against the shared config schema); one audit entry per change. */
export function saveSettings(changes: Partial<ConfigValues>, actor: string, reason: string) {
  const next = { ...CONFIG_DEFAULTS, ...changes };
  const parsed = ConfigValues.safeParse(next);
  if (!parsed.success) throw new AdminError(`Check ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}: the value is not allowed.`);
  if (!(next.residualSludgeBandLowCm <= next.residualSludgeTargetCm && next.residualSludgeTargetCm <= next.residualSludgeBandHighCm))
    throw new AdminError("The residual sludge target must sit inside its band (low ≤ target ≤ high).");
  if (next.residualSludgeTargetCm >= next.sludgeTriggerCm) throw new AdminError("The residual sludge target must be below the sludge trigger depth.");
  const changed = (Object.keys(changes) as (keyof ConfigValues)[]).filter((k) => JSON.stringify(changes[k]) !== JSON.stringify(CONFIG_DEFAULTS[k]));
  if (!changed.length) throw new AdminError("Nothing has changed.");
  const before = { ...CONFIG_DEFAULTS };
  const settings = { ...state.settings };
  for (const k of changed) {
    if (JSON.stringify(changes[k]) === JSON.stringify(SHIPPED_DEFAULTS[k])) delete settings[k];
    else (settings as Record<string, unknown>)[k] = changes[k];
  }
  commit({ ...state, settings });
  for (const k of changed) {
    const label = EDITABLE_SETTINGS.find((e) => e.key === k)?.label ?? k;
    addAudit({ actor, action: "Changed setting", entity: `${label}: ${showSetting(before[k])} → ${showSetting(changes[k])}`, reason });
  }
  return changed.length;
}

// ── Per-system parameters ────────────────────────────────────────
export const PARAM_FIELDS: { key: keyof ParamOverrides; label: string; unit: string; optional?: boolean }[] = [
  { key: "sludgeTriggerCm", label: "Sludge trigger depth", unit: "cm" },
  { key: "residualSludgeTargetCm", label: "Residual sludge target", unit: "cm" },
  { key: "swivelTargetCm", label: "Swivel-pipe target", unit: "cm", optional: true },
  { key: "pgfRefillLevelCm", label: "PGF refill level", unit: "cm", optional: true },
  { key: "filterPressureDiffLimitKgCm2", label: "Filter pressure limit", unit: "kg/cm²" },
  { key: "geofenceRadiusM", label: "Geofence radius", unit: "m" },
];

/** A system's parameters: global defaults, then what onboarding set, then later tuning. */
export function paramsFor(systemId: string): Required<ParamOverrides> {
  const reg = registrationFor(systemId)?.params;
  return {
    sludgeTriggerCm: CONFIG_DEFAULTS.sludgeTriggerCm,
    residualSludgeTargetCm: CONFIG_DEFAULTS.residualSludgeTargetCm,
    swivelTargetCm: CONFIG_DEFAULTS.swivelTargetCm,
    pgfRefillLevelCm: CONFIG_DEFAULTS.pgfRefillLevelCm,
    filterPressureDiffLimitKgCm2: CONFIG_DEFAULTS.filterPressureDiffLimitKgCm2,
    geofenceEnabled: CONFIG_DEFAULTS.geofenceEnabled,
    geofenceRadiusM: CONFIG_DEFAULTS.geofenceRadiusM,
    ...(reg && { ...reg }),
    ...state.params[systemId],
  };
}

export function tuneParams(systemId: string, changes: ParamOverrides, actor: string, reason: string) {
  const s = SYSTEMS.find((x) => x.id === systemId);
  if (!s) throw new AdminError("System not found.");
  if (new Date(s.supportEndsOn) < new Date()) throw new AdminError("CDD support has ended for this system: parameters are view-only.");
  const before = paramsFor(systemId);
  const next = { ...before, ...changes };
  for (const f of PARAM_FIELDS) {
    const v = next[f.key];
    if (v === null && f.optional) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) throw new AdminError(`${f.label} must be a number above 0.`);
  }
  if (next.residualSludgeTargetCm >= next.sludgeTriggerCm) throw new AdminError("The residual sludge target must be below the sludge trigger depth.");
  const changed = (Object.keys(changes) as (keyof ParamOverrides)[]).filter((k) => changes[k] !== before[k]);
  if (!changed.length) throw new AdminError("Nothing has changed.");
  commit({ ...state, params: { ...state.params, [systemId]: { ...state.params[systemId], ...Object.fromEntries(changed.map((k) => [k, changes[k]])) } } });
  const show = (k: keyof ParamOverrides, v: unknown) => (k === "geofenceEnabled" ? (v ? "on" : "off") : v === null ? "not set" : `${v} ${PARAM_FIELDS.find((f) => f.key === k)?.unit ?? ""}`.trim());
  for (const k of changed) {
    const label = k === "geofenceEnabled" ? "Geofence" : PARAM_FIELDS.find((f) => f.key === k)!.label;
    addAudit({ actor, action: "Changed parameter", entity: `${s.siteCode} · ${label}: ${show(k, before[k])} → ${show(k, changes[k])}`, reason });
  }
  return changed.length;
}

// ── Hand-over and support period ─────────────────────────────────
const MAX_CERT_BYTES = 1_000_000;

export function recordHandover(systemId: string, h: Omit<HandOver, "at" | "recordedBy">, actor: string) {
  const s = SYSTEMS.find((x) => x.id === systemId);
  if (!s) throw new AdminError("System not found.");
  if (!h.date || h.date > new Date().toISOString().slice(0, 10)) throw new AdminError("The hand-over date cannot be in the future.");
  if (!h.handedOverBy.trim() || !h.receivedBy.trim()) throw new AdminError("Enter who handed the system over and who received it.");
  if (h.certificate && h.certificate.dataUrl.length * 0.75 > MAX_CERT_BYTES) throw new AdminError("The certificate file is too large: up to 1 MB in this demo.");
  const rec: HandOver = { ...h, handedOverBy: h.handedOverBy.trim(), receivedBy: h.receivedBy.trim(), recordedBy: actor, at: new Date().toISOString() };
  commit({ ...state, handovers: { ...state.handovers, [systemId]: rec } });
  addAudit({ actor, action: "Recorded hand-over", entity: `${s.siteCode} · ${rec.handedOverBy} → ${rec.receivedBy} · ${rec.date}`, reason: rec.certificate ? `Certificate: ${rec.certificate.name}` : "No certificate attached" });
}

export function extendSupport(systemId: string, months: number, actor: string, reason: string) {
  const s = SYSTEMS.find((x) => x.id === systemId);
  if (!s) throw new AdminError("System not found.");
  if (!Number.isInteger(months) || months < 1 || months > 36) throw new AdminError("Extend by 1 to 36 months.");
  if (!reason.trim()) throw new AdminError("Give a reason, e.g. the new agreement.");
  // Extending a support period that already ended runs from today, not from the old end date.
  const from = new Date(Math.max(new Date(s.supportEndsOn).getTime(), Date.now()));
  from.setMonth(from.getMonth() + months);
  const until = from.toISOString().slice(0, 10);
  commit({ ...state, supportEndsOn: { ...state.supportEndsOn, [systemId]: until } });
  addAudit({ actor, action: "Extended support period", entity: `${s.siteCode} · +${months} months · until ${until}`, reason: reason.trim() });
  return until;
}

// ── Catalogue ────────────────────────────────────────────────────
const slug = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 32);

export interface NewTask {
  name: string;
  moduleCodes: string[];
  type: TaskDefinition["type"];
  frequency: TaskDefinition["frequency"];
  performer: TaskDefinition["performer"];
  photo: TaskDefinition["evidence"]["photo"];
  steps: string[];
  reading: { label: string; unit: string; min: number | null; max: number | null } | null;
  raisedEarlyWhen: string;
}

export function addTask(t: NewTask, actor: string): TaskDefinition {
  const name = t.name.trim();
  if (name.length < 4) throw new AdminError("Give the task a name operators will understand.");
  if (!t.moduleCodes.length) throw new AdminError("Choose at least one module type.");
  if (CATALOGUE_TASKS.some((x) => x.name.en.toLowerCase() === name.toLowerCase() && x.moduleCodes.some((c) => t.moduleCodes.includes(c))))
    throw new AdminError("A task with this name already exists for that module.");
  if (t.reading && t.reading.min !== null && t.reading.max !== null && t.reading.min >= t.reading.max) throw new AdminError("The reading's lowest value must be below its highest.");
  const base = `${t.moduleCodes[0]}_${slug(name)}`;
  let code = base; let n = 2;
  while (CATALOGUE_TASKS.some((x) => x.code === code)) code = `${base}_${n++}`;
  const def: TaskDefinition = {
    code, moduleCodes: t.moduleCodes, name: { en: name }, type: t.type, purpose: [], frequency: t.frequency, performer: t.performer,
    steps: t.steps.map((s) => s.trim()).filter(Boolean).map((text, i) => ({ order: i + 1, text: { en: text } })),
    equipment: [], ppe: [], precautions: [], preconditions: [],
    evidence: { qrScan: true, photo: t.photo, voiceNoteAllowed: true },
    readings: t.reading ? [{
      code: slug(t.reading.label).toLowerCase() || "reading", label: { en: t.reading.label.trim() }, kind: "number", unit: t.reading.unit.trim() || undefined,
      min: t.reading.min ?? undefined, max: t.reading.max ?? undefined, perChamber: false,
    }] : [],
    rules: [], raisedEarlyWhen: t.raisedEarlyWhen.trim() ? { en: t.raisedEarlyWhen.trim() } : undefined, tags: ["admin_added"],
  };
  commit({ ...state, tasks: [...state.tasks, def] });
  addAudit({ actor, action: "Added task", entity: `Task: ${name} · ${t.moduleCodes.join(", ")}`, reason: "Scheduled for these module types on every system from tomorrow" });
  return def;
}

export function addModuleType(m: { code: string; name: string; stage: TreatmentStage; subAssets: string[]; anaerobic: boolean }, actor: string): ModuleType {
  const code = m.code.trim().toUpperCase();
  if (!ModuleCode.safeParse(code).success) throw new AdminError("Code: 2 to 8 capital letters or digits, starting with a letter (e.g. MBBR).");
  if (MODULE_LIST.some((x) => x.code === code)) throw new AdminError(`${code} already exists.`);
  if (m.name.trim().length < 3) throw new AdminError("Enter the module type's name.");
  const def: ModuleType = { code, name: { en: m.name.trim() }, stage: m.stage, subAssets: m.subAssets.map((a) => a.trim()).filter(Boolean).map((en) => ({ en })), anaerobic: m.anaerobic };
  commit({ ...state, modules: [...state.modules, def] });
  addAudit({ actor, action: "Added module type", entity: `${code} · ${def.name.en}`, reason: `${STAGE_LABEL[m.stage]} stage` });
  return def;
}

// ── Reference pictures ───────────────────────────────────────────
/** Resize to at most 1280 px and re-encode as JPEG until it is under the configured size. */
export async function shrinkPicture(file: File, maxKb = CONFIG_DEFAULTS.referencePictureMaxKb): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new AdminError("Choose a JPEG, PNG or WebP picture.");
  const bmp = await createImageBitmap(file);
  let edge = 1280;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, edge / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.6]) {
      const url = c.toDataURL("image/jpeg", q);
      if (url.length * 0.75 <= maxKb * 1024) return url;
    }
    edge = Math.round(edge * 0.75);
  }
  throw new AdminError(`Could not make this picture small enough (${maxKb} KB). Try another picture.`);
}

export function addPicture(p: Omit<ReferencePicture, "key" | "usedIn"> & { dataUrl: string }, actor: string) {
  if (p.title.trim().length < 4) throw new AdminError("Give the picture a title.");
  let key = `CUSTOM.${slug(p.title)}`; let n = 2;
  while (REFERENCE_PICTURES.some((x) => x.key === key)) key = `CUSTOM.${slug(p.title)}_${n++}`;
  const pic: CustomPicture = { ...p, title: p.title.trim(), shows: p.shows.trim() || p.title.trim(), key, usedIn: p.modules.length ? p.modules.map((m) => `${m} module page`) : ["Help"] };
  commit({ ...state, pictures: [...state.pictures, pic] });
  addAudit({ actor, action: "Added reference picture", entity: `${pic.title} · ${p.modules.join(", ") || "all modules"}`, reason: null });
  return pic;
}

export function replacePicture(key: string, dataUrl: string, actor: string, reason: string) {
  const p = REFERENCE_PICTURES.find((x) => x.key === key);
  if (!p) throw new AdminError("Picture not found.");
  const custom = state.pictures.some((x) => x.key === key);
  commit(custom
    ? { ...state, pictures: state.pictures.map((x) => (x.key === key ? { ...x, dataUrl } : x)) }
    : { ...state, replaced: { ...state.replaced, [key]: dataUrl } });
  addAudit({ actor, action: "Replaced reference picture", entity: p.title, reason: reason.trim() || null });
}
