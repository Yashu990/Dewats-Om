import type { Role } from "@dewats/contracts";

/**
 * DEMO DATA for the dashboards until the backend lanes (B3–B6) serve real data.
 * Shapes follow the read models in backend/contracts (views.ts); values are invented for the demo.
 * Jurisdictions: Karnataka → District One (Block One, Block Three) and District Two (ULB Two).
 */

const DAY = 86_400_000;
const now = Date.now();
export const daysAgo = (n: number) => new Date(now - n * DAY).toISOString();
export const daysAhead = (n: number) => new Date(now + n * DAY).toISOString().slice(0, 10);
const dateAgo = (n: number) => daysAgo(n).slice(0, 10);

export type Mode = "underloaded" | "normal" | "overloaded";

export interface DemoSystem {
  id: string;
  siteCode: string;
  name: string;
  type: "dewats" | "greywater";
  capacityKld: number;
  mode: Mode;
  lastSyncAt: string;
  compliance30d: number;
  /** The 30 days before that, for the trend on official dashboards. */
  compliancePrev30d?: number;
  openProblems: number;
  overdue: number;
  district: string;
  block: string;
  village: string;
  status: "monitoring_active" | "walkthrough" | "registered";
  supportEndsOn: string;
  supervisor: string;
  operator: string;
  lastReportOn: string | null;
}

export const SYSTEMS: DemoSystem[] = [
  { id: "s1", siteCode: "KA-DEMO-0001", name: "Govt. Hostel DEWATS", type: "dewats", capacityKld: 50, mode: "normal", lastSyncAt: daysAgo(0.02), compliance30d: 0.91, compliancePrev30d: 0.86, openProblems: 1, overdue: 2, district: "District One", block: "Block One", village: "GP One", status: "monitoring_active", supportEndsOn: daysAhead(210), supervisor: "Demo Supervisor", operator: "Demo Operator", lastReportOn: dateAgo(40) },
  { id: "s2", siteCode: "KA-DEMO-0002", name: "Housing Colony Greywater", type: "greywater", capacityKld: 10, mode: "overloaded", lastSyncAt: daysAgo(0.3), compliance30d: 0.74, compliancePrev30d: 0.81, openProblems: 2, overdue: 3, district: "District One", block: "Block One", village: "GP One", status: "monitoring_active", supportEndsOn: daysAhead(90), supervisor: "Demo Supervisor", operator: "Demo Operator", lastReportOn: dateAgo(200) },
  { id: "s3", siteCode: "KA-DEMO-0003", name: "School Greywater", type: "greywater", capacityKld: 6, mode: "underloaded", lastSyncAt: daysAgo(4), compliance30d: 0.58, compliancePrev30d: 0.69, openProblems: 0, overdue: 4, district: "District One", block: "Block One", village: "GP Three", status: "monitoring_active", supportEndsOn: daysAhead(300), supervisor: "Demo Supervisor", operator: "Ravi K.", lastReportOn: null },
  { id: "s4", siteCode: "KA-DEMO-0004", name: "Community Toilet DEWATS", type: "dewats", capacityKld: 25, mode: "normal", lastSyncAt: daysAgo(0.1), compliance30d: 0.96, compliancePrev30d: 0.94, openProblems: 0, overdue: 0, district: "District One", block: "Block Three", village: "GP Four", status: "monitoring_active", supportEndsOn: daysAhead(45), supervisor: "Lakshmi P.", operator: "Manju S.", lastReportOn: dateAgo(20) },
  { id: "s5", siteCode: "KA-DEMO-0005", name: "Ward 12 DEWATS", type: "dewats", capacityKld: 80, mode: "normal", lastSyncAt: daysAgo(0.5), compliance30d: 0.88, compliancePrev30d: 0.9, openProblems: 1, overdue: 1, district: "District Two", block: "ULB Two", village: "Ward 12", status: "monitoring_active", supportEndsOn: dateAgo(30), supervisor: "Anand R.", operator: "Suresh B.", lastReportOn: dateAgo(75) },
  { id: "s6", siteCode: "KA-DEMO-0006", name: "Bus Stand Greywater", type: "greywater", capacityKld: 8, mode: "normal", lastSyncAt: daysAgo(1), compliance30d: 0, openProblems: 0, overdue: 0, district: "District Two", block: "ULB Two", village: "Ward 3", status: "walkthrough", supportEndsOn: daysAhead(365), supervisor: "Anand R.", operator: "—", lastReportOn: null },
];

/** Which systems each demo user can see (design doc "View systems" row). */
export function systemsFor(role: Role): DemoSystem[] {
  switch (role) {
    case "cdd_admin":
    case "cdd_engineer":
    case "state_admin":
      return SYSTEMS;
    case "supervisor":
      return SYSTEMS.filter((s) => s.supervisor === "Demo Supervisor");
    case "block_ulb":
      return SYSTEMS.filter((s) => s.block === "Block One");
    case "district_admin":
      return SYSTEMS.filter((s) => s.district === "District One");
    case "operator":
      return SYSTEMS.filter((s) => s.operator === "Demo Operator");
  }
}

export const JURISDICTION_LABEL: Partial<Record<Role, string>> = {
  supervisor: "Systems you supervise",
  block_ulb: "Block One",
  district_admin: "District One",
  state_admin: "Karnataka",
  cdd_admin: "All systems",
  cdd_engineer: "All systems",
};

// ── Module train (system page) ────────────────────────────────────
export interface DemoModule {
  label: string;
  code: string;
  nextDue: { task: string; due: string; overdue: boolean } | null;
  lastReading: string | null;
}

export const TRAINS: Record<string, DemoModule[]> = {
  s1: [
    { label: "INL-1", code: "INL", nextDue: { task: "Ensure free flow", due: daysAhead(9), overdue: false }, lastReading: "Flow: normal" },
    { label: "REG-1", code: "REG", nextDue: { task: "Ensure free flow", due: daysAhead(9), overdue: false }, lastReading: "Flow: normal" },
    { label: "SCR-1", code: "SCR", nextDue: { task: "Lift screen and remove solids", due: dateAgo(1), overdue: true }, lastReading: "Solids: some" },
    { label: "BT-1", code: "BT", nextDue: { task: "Pump servicing", due: daysAhead(28), overdue: false }, lastReading: null },
    { label: "SET-1", code: "SET", nextDue: { task: "Measure sludge level", due: daysAhead(40), overdue: false }, lastReading: "Sludge 38 / 41 cm" },
    { label: "ABR-1", code: "ABR", nextDue: { task: "Desludge", due: daysAhead(12), overdue: false }, lastReading: "Sludge 52 · 47 · 44 · 40 · 33 · 29 cm" },
    { label: "AF-1", code: "AF", nextDue: { task: "Measure sludge level", due: daysAhead(40), overdue: false }, lastReading: "Sludge 18 / 15 / 12 cm" },
    { label: "PGF-1", code: "PGF", nextDue: { task: "Check swivel-pipe level", due: daysAhead(6), overdue: false }, lastReading: "Swivel 50 cm (target 50)" },
    { label: "CT-1", code: "CT", nextDue: { task: "Check water level", due: daysAhead(0), overdue: false }, lastReading: "Level: normal" },
    { label: "PSF-1", code: "PSF", nextDue: { task: "Backwash and rinse", due: dateAgo(2), overdue: true }, lastReading: "ΔP 0.6 kg/cm²" },
    { label: "ACF-1", code: "ACF", nextDue: { task: "Backwash and rinse", due: daysAhead(5), overdue: false }, lastReading: "ΔP 0.4 kg/cm²" },
    { label: "UV-1", code: "UV", nextDue: { task: "Check UV operation", due: daysAhead(0), overdue: false }, lastReading: "Lamp on, no alarm" },
    { label: "TWS-1", code: "TWS", nextDue: { task: "Check water level", due: daysAhead(0), overdue: false }, lastReading: "Level: high" },
  ],
  s2: [
    { label: "GT-1", code: "GT", nextDue: { task: "Remove grease, scum and solids", due: dateAgo(3), overdue: true }, lastReading: "Scum: excess" },
    { label: "SCR-1", code: "SCR", nextDue: { task: "Lift screen and remove solids", due: dateAgo(1), overdue: true }, lastReading: "Solids: heavy" },
    { label: "ABR-1", code: "ABR", nextDue: { task: "Measure sludge level", due: daysAhead(70), overdue: false }, lastReading: "Sludge 31 · 28 · 22 · 19 cm" },
    { label: "AF-1", code: "AF", nextDue: { task: "Measure sludge level", due: daysAhead(70), overdue: false }, lastReading: "Sludge 12 / 10 cm" },
    { label: "PGF-1", code: "PGF", nextDue: { task: "Remove weeds and litter", due: dateAgo(2), overdue: true }, lastReading: "Swivel 58 cm (target 60)" },
    { label: "CT-1", code: "CT", nextDue: { task: "Check water level", due: daysAhead(0), overdue: false }, lastReading: "Level: high" },
  ],
};

// ── Escalation queue ─────────────────────────────────────────────
export interface DemoOverdue {
  id: string;
  systemId: string;
  module: string;
  task: string;
  dueDate: string;
  /** Working days since the due date: 0 = due today 18:00. Tier reached = min(age, 3). */
  ageWorkingDays: number;
  reason?: string;
  /** Reminders from Block / ULB, District or State officials to the supervisor. */
  reminders?: { by: string; role: string; text: string; at: string }[];
}

export const OVERDUE: DemoOverdue[] = [
  { id: "o1", systemId: "s3", module: "GT-1", task: "Inspect grease / scum layer", dueDate: dateAgo(4), ageWorkingDays: 3 },
  { id: "o2", systemId: "s3", module: "SITE-1", task: "Check manhole covers are intact and closed", dueDate: dateAgo(4), ageWorkingDays: 3 },
  { id: "o3", systemId: "s2", module: "GT-1", task: "Remove grease, scum and solids", dueDate: dateAgo(3), ageWorkingDays: 2 },
  { id: "o4", systemId: "s3", module: "SCR-1", task: "Lift screen and remove solids", dueDate: dateAgo(2), ageWorkingDays: 2 },
  { id: "o5", systemId: "s1", module: "PSF-1", task: "Backwash and rinse sand and carbon filters", dueDate: dateAgo(2), ageWorkingDays: 2 },
  { id: "o6", systemId: "s2", module: "PGF-1", task: "Remove weeds and litter; trim plants", dueDate: dateAgo(2), ageWorkingDays: 1 },
  { id: "o7", systemId: "s3", module: "SCR-1", task: "Clean pipes", dueDate: dateAgo(1), ageWorkingDays: 1 },
  { id: "o8", systemId: "s1", module: "SCR-1", task: "Lift screen and remove solids", dueDate: dateAgo(1), ageWorkingDays: 1 },
  { id: "o9", systemId: "s2", module: "SCR-1", task: "Lift screen and remove solids", dueDate: dateAgo(0), ageWorkingDays: 0 },
  { id: "o10", systemId: "s5", module: "SET-1", task: "Measure sludge level per chamber", dueDate: dateAgo(3), ageWorkingDays: 2 },
];

/** Escalation tier at which each role starts being notified (design doc "Escalation ladder"). */
export const TIER_FROM: Partial<Record<Role, number>> = { supervisor: 0, block_ulb: 2, district_admin: 2, state_admin: 3 };

// ── Alerts ───────────────────────────────────────────────────────
export type AlertKind =
  | "sludge" | "pressure" | "unusual_flow" | "uv" | "pump" | "problem" | "overloaded" | "unavailable"
  | "not_synced" | "placard_override" | "geofence" | "sync_conflict" | "reporting_gap";

export interface DemoAlert {
  id: string;
  systemId: string;
  kind: AlertKind;
  technical: boolean;
  title: string;
  detail: string;
  at: string;
  resolved: boolean;
  /** For placard overrides: the module the operator could not scan. */
  placardLabel?: string;
}

export const ALERTS: DemoAlert[] = [
  { id: "a1", systemId: "s1", kind: "sludge", technical: true, title: "Sludge above 50 cm — ABR-1", detail: "Chamber 1 at 52 cm. Desludging task raised, due in 14 days.", at: daysAgo(1), resolved: false },
  { id: "a2", systemId: "s2", kind: "unusual_flow", technical: true, title: "Unusual flow for 3 days — REG-1", detail: "Flow read 'dirty' on 3 follow-up checks.", at: daysAgo(0.4), resolved: false },
  { id: "a3", systemId: "s5", kind: "pump", technical: true, title: "Standby pump not running — CT-1", detail: "Weekly pump test: standby not OK. Service provider informed.", at: daysAgo(2), resolved: false },
  { id: "a4", systemId: "s1", kind: "pressure", technical: true, title: "Filter pressure difference 1.1 kg/cm² — PSF-1", detail: "Backwash task raised for today.", at: daysAgo(6), resolved: true },
  { id: "a5", systemId: "s2", kind: "overloaded", technical: false, title: "Overloaded for 3 days", detail: "Inflow above design capacity. Bring forward screen, grease-trap and sludge checks.", at: daysAgo(0.8), resolved: false },
  { id: "a6", systemId: "s3", kind: "not_synced", technical: false, title: "Device not synced for 4 days", detail: "Operator Ravi K.'s phone last synced 4 days ago.", at: daysAgo(1), resolved: false },
  { id: "a7", systemId: "s2", kind: "placard_override", technical: false, title: "Placard override requested — SCR-1", detail: "Operator could not scan: placard damaged. Photo attached.", at: daysAgo(0.2), resolved: false },
  { id: "a8", systemId: "s1", kind: "unavailable", technical: false, title: "Operator not available today", detail: "Reason: family function. Escalation clock keeps running.", at: daysAgo(0.1), resolved: false },
  { id: "a9", systemId: "s2", kind: "reporting_gap", technical: false, title: "No lab report for 200 days", detail: "Reporting gap: no performance report since " + dateAgo(200) + ".", at: daysAgo(20), resolved: false },
];

// ── Inbox: voice-notes and problem flags ─────────────────────────
export interface DemoInboxItem {
  id: string;
  systemId: string;
  kind: "voice_note" | "problem_flag";
  module: string;
  operator: string;
  at: string;
  symptom?: string;
  transcript: {
    status: "done" | "pending"; original?: string; english?: string; lowConfidence?: boolean;
    /** Supervisor's correction, kept beside the original (never replaces it). */
    corrected?: { text: string; by: string; at: string };
  };
  /** Recorded in this session (operator demo flow); older demo items have no audio. */
  audioUrl?: string;
  photoUrl?: string;
  seconds?: number;
  noVoice?: boolean;
  /** Tasks the problem flag added to the operator's day. */
  raised?: string[];
  task?: string;
  replies: { by: string; text: string; at: string }[];
  resolved: boolean;
}

export const INBOX: DemoInboxItem[] = [
  {
    id: "i1", systemId: "s2", kind: "problem_flag", module: "GT-1", operator: "Demo Operator", at: daysAgo(0.15), symptom: "Overflow from a module",
    transcript: { status: "done", original: "ಗ್ರೀಸ್ ಟ್ರ್ಯಾಪ್ ಉಕ್ಕಿ ಹರಿಯುತ್ತಿದೆ, ಮುಚ್ಚಳದ ಸುತ್ತ ನೀರು ನಿಂತಿದೆ.", english: "The grease trap is overflowing, water is standing around the cover." },
    replies: [], resolved: false,
  },
  {
    id: "i2", systemId: "s1", kind: "voice_note", module: "PSF-1", operator: "Demo Operator", at: daysAgo(0.6),
    transcript: { status: "done", original: "Multiport valve handle is loose, need a spare part.", english: "Multiport valve handle is loose, need a spare part." },
    replies: [{ by: "Demo Supervisor", text: "Noted. Service provider will bring it on Friday.", at: daysAgo(0.5) }], resolved: false,
  },
  {
    id: "i3", systemId: "s3", kind: "voice_note", module: "SCR-1", operator: "Ravi K.", at: daysAgo(4),
    transcript: { status: "pending" }, replies: [], resolved: false,
  },
  {
    id: "i4", systemId: "s2", kind: "problem_flag", module: "SITE-1", operator: "Demo Operator", at: daysAgo(3), symptom: "Bad odour",
    transcript: { status: "done", original: "ವಾಸನೆ ಜಾಸ್ತಿ ಇದೆ", english: "There is a strong smell", lowConfidence: true },
    replies: [{ by: "Demo Supervisor", text: "Vent pipes checked, one was blocked. Cleared.", at: daysAgo(2) }], resolved: true,
  },
];

// ── Review queue ────────────────────────────────────────────────
export interface DemoReview {
  id: string;
  systemId: string;
  module: string;
  moduleCode: string;
  task: string;
  referenceKey: string;
  operator: string;
  completedAt: string;
  readings: string[];
  photos: ("single" | "before" | "after")[];
  /** Real photos taken in this session (operator demo flow); otherwise placeholders are shown. */
  photoUrls?: string[];
  voiceNote?: { url: string; seconds: number; transcript: string | null };
  flags: { outsideGeofence?: boolean; timeSkew?: boolean; placardOverride?: boolean; mediaPending?: boolean };
}

export const REVIEW: DemoReview[] = [
  { id: "r1", systemId: "s1", module: "SET-1", moduleCode: "SET", task: "Measure sludge level per chamber", referenceKey: "SLUDGE.STICK", operator: "Demo Operator", completedAt: daysAgo(0.3), readings: ["Chamber 1: 38 cm", "Chamber 2: 41 cm"], photos: ["single"], flags: {} },
  { id: "r2", systemId: "s2", module: "GT-1", moduleCode: "GT", task: "Remove grease, scum and solids", referenceKey: "GT.CLEANING", operator: "Demo Operator", completedAt: daysAgo(1.2), readings: [], photos: ["before", "after"], flags: { placardOverride: true } },
  { id: "r3", systemId: "s1", module: "PGF-1", moduleCode: "PGF", task: "Check swivel-pipe level", referenceKey: "PGF.SWIVEL", operator: "Demo Operator", completedAt: daysAgo(2.1), readings: ["Swivel top: 50 cm (target 50)"], photos: ["single"], flags: { timeSkew: true } },
  { id: "r4", systemId: "s3", module: "SCR-1", moduleCode: "SCR", task: "Lift screen and remove solids", referenceKey: "SCR.RAKE", operator: "Ravi K.", completedAt: daysAgo(4.2), readings: ["Solids removed: heavy"], photos: ["single"], flags: { mediaPending: true } },
];

// ── Lab reports ─────────────────────────────────────────────────
/** Parameters a lab report may carry (design doc: optional parameter values). Shown as entered, never scored. */
export const REPORT_PARAMS = [
  { key: "ph", label: "pH", unit: "" },
  { key: "bod", label: "BOD", unit: "mg/L" },
  { key: "cod", label: "COD", unit: "mg/L" },
  { key: "tss", label: "TSS", unit: "mg/L" },
] as const;
export type ReportParam = (typeof REPORT_PARAMS)[number]["key"];
/** Sampling points offered at upload (design doc: raw inlet, PGF outlet, and after sand, carbon and UV where present). */
export const SAMPLING_POINTS = ["Raw inlet", "PGF outlet", "After sand", "After carbon", "After UV"] as const;

export interface LabReport {
  id: string; systemId: string; lab: string; sampleDate: string; period: string; points: string[]; uploadedBy: string;
  uploadedAt?: string;
  /** Values per sampling point, as typed from the report. */
  values?: Record<string, Partial<Record<ReportParam, string>>>;
  /** The uploaded PDF or photo. Demo seed reports have none. */
  file?: { url: string; name: string; type: string };
  demo?: boolean;
}

export const REPORTS: LabReport[] = [
  { id: "lr1", systemId: "s1", lab: "State Pollution Control Board lab", sampleDate: dateAgo(40), period: "Jul–Sep", points: ["Raw inlet", "PGF outlet", "After UV"], uploadedBy: "Demo Supervisor", demo: true,
    values: { "Raw inlet": { ph: "7.4", bod: "210", cod: "420", tss: "180" }, "PGF outlet": { ph: "7.2", bod: "28", cod: "85", tss: "24" }, "After UV": { ph: "7.2", bod: "26", cod: "80", tss: "20" } } },
  { id: "lr2", systemId: "s4", lab: "District water testing lab", sampleDate: dateAgo(20), period: "Q3", points: ["Raw inlet", "PGF outlet"], uploadedBy: "Lakshmi P.", demo: true,
    values: { "Raw inlet": { ph: "7.1", bod: "180", cod: "360" }, "PGF outlet": { ph: "7.0", bod: "32", cod: "96" } } },
  { id: "lr3", systemId: "s5", lab: "NABL-accredited private lab", sampleDate: dateAgo(75), period: "Jun–Aug", points: ["Raw inlet", "After sand", "After carbon", "After UV"], uploadedBy: "Anand R.", demo: true },
];

// ── Long-interval maintenance (Engineer planning; 30-day lead reminder) ─
export interface LongTask {
  id: string; systemId: string; module: string; task: string; due: string; raisedBy: string; vendorBooked: boolean;
  vendor?: { name: string; date: string; phone?: string; by: string };
  done?: { at: string; by: string; note: string };
}

export const LONG_TASKS: LongTask[] = [
  { id: "lt1", systemId: "s1", module: "ABR-1", task: "Desludge (service provider)", due: daysAhead(12), raisedBy: "Sludge 52 cm > 50 cm", vendorBooked: false },
  { id: "lt2", systemId: "s4", module: "BT-1", task: "Pump servicing (service provider)", due: daysAhead(24), raisedBy: "Yearly", vendorBooked: true, vendor: { name: "Sri Pumps & Services", date: daysAhead(22), by: "Demo CDD Engineer" } },
  { id: "lt3", systemId: "s5", module: "PSF-1", task: "Replace filter media (service provider)", due: daysAhead(29), raisedBy: "Yearly", vendorBooked: false },
  { id: "lt4", systemId: "s1", module: "AF-1", task: "Clean filter media", due: daysAhead(140), raisedBy: "Every 5 years", vendorBooked: false },
];

// ── Admin ────────────────────────────────────────────────────────
export const USERS: { name: string; phone: string; role: Role; area: string; systems: string; whatsapp: boolean; active: boolean; pinSet: boolean }[] = [
  { name: "Demo CDD Admin", phone: "+91 90000 00001", role: "cdd_admin", area: "Karnataka", systems: "All", whatsapp: true, active: true, pinSet: true },
  { name: "Demo CDD Engineer", phone: "+91 90000 00002", role: "cdd_engineer", area: "Karnataka", systems: "All", whatsapp: true, active: true, pinSet: true },
  { name: "Demo Operator", phone: "+91 90000 00003", role: "operator", area: "GP One", systems: "KA-DEMO-0001, 0002", whatsapp: true, active: true, pinSet: true },
  { name: "Ravi K.", phone: "+91 90000 00013", role: "operator", area: "GP Three", systems: "KA-DEMO-0003", whatsapp: false, active: true, pinSet: false },
  { name: "Demo Supervisor", phone: "+91 90000 00004", role: "supervisor", area: "Block One", systems: "KA-DEMO-0001 – 0003", whatsapp: true, active: true, pinSet: true },
  { name: "Lakshmi P.", phone: "+91 90000 00014", role: "supervisor", area: "Block Three", systems: "KA-DEMO-0004", whatsapp: true, active: true, pinSet: true },
  { name: "Demo Block Official", phone: "+91 90000 00005", role: "block_ulb", area: "Block One", systems: "Jurisdiction", whatsapp: true, active: true, pinSet: true },
  { name: "Demo District Admin", phone: "+91 90000 00006", role: "district_admin", area: "District One", systems: "Jurisdiction", whatsapp: true, active: true, pinSet: true },
  { name: "Demo State Admin", phone: "+91 90000 00007", role: "state_admin", area: "Karnataka", systems: "Jurisdiction", whatsapp: false, active: true, pinSet: true },
];

export const PROPOSALS = [
  { id: "p1", task: "Check swivel-pipe level", change: "Frequency: every 30 days → every 14 days during monsoon", by: "Demo CDD Engineer", at: daysAgo(2) },
  { id: "p2", task: "Inspect grease / scum layer", change: "Add reading: 'Grease carry-over seen: yes / no'", by: "Demo CDD Engineer", at: daysAgo(6) },
];

export const AUDIT = [
  { at: daysAgo(0.05), actor: "Demo Supervisor", action: "Returned task", entity: "KA-DEMO-0002 · GT-1 · Remove grease", reason: "Before photo missing" },
  { at: daysAgo(0.2), actor: "Demo Operator", action: "Completed task", entity: "KA-DEMO-0001 · SET-1 · Measure sludge", reason: null },
  { at: daysAgo(0.7), actor: "System", action: "Escalation Day 3", entity: "KA-DEMO-0003 · GT-1 · Inspect grease", reason: null },
  { at: daysAgo(1), actor: "Demo CDD Engineer", action: "Changed parameter", entity: "KA-DEMO-0001 · PGF-1 · swivel target 50 cm", reason: "As per drawings" },
  { at: daysAgo(1.5), actor: "Demo Supervisor", action: "Approved placard override", entity: "KA-DEMO-0002 · AF-1 · rest of today", reason: "Placard faded; module photo checked" },
  { at: daysAgo(2), actor: "Demo District Admin", action: "Rescheduled task", entity: "KA-DEMO-0003 · SET-1 · Measure sludge level per chamber", reason: "Desludging vendor booked for next week" },
  { at: daysAgo(4), actor: "Demo Supervisor", action: "Closed task with reason", entity: "KA-DEMO-0001 · UV-1 · Check UV operation", reason: "UV bypassed during power cut" },
  { at: daysAgo(3), actor: "Demo CDD Admin", action: "Extended support period", entity: "KA-DEMO-0004 · +6 months", reason: "New agreement with GP" },
  { at: daysAgo(5), actor: "Demo CDD Admin", action: "Approved catalogue change", entity: "Task: Clean quartz sleeve", reason: null },
];

export const WHATSAPP_TEMPLATES = [
  { purpose: "escalation.day0", language: "en", name: "om_task_overdue_v1", active: true },
  { purpose: "escalation.day0", language: "kn", name: "om_task_overdue_kn_v1", active: true },
  { purpose: "escalation.day2", language: "en", name: "om_escalation_official_v1", active: true },
  { purpose: "alert.reading_threshold", language: "en", name: "om_reading_alert_v1", active: true },
  { purpose: "alert.problem_flagged", language: "en", name: "om_problem_flag_v1", active: false },
];
