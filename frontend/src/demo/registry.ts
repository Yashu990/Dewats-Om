import { signQr } from "@dewats/contracts";
import { SYSTEMS, TRAINS, daysAhead, type DemoModule, type DemoSystem } from "./data";
import { PLACARDS, type Placard } from "../features/placards/placards";

/**
 * Demo registry: systems registered (or finished) in the onboarding wizard, kept in localStorage so
 * they survive a reload. On load they are merged into SYSTEMS, TRAINS and PLACARDS, so every screen
 * (systems list, dashboards, placards, scan check) sees them like the built-in demo systems.
 * With a real backend this is the systemRegister / moduleTrain / placardsPdf routes instead.
 */

export interface TrainItem { label: string; code: string; chambers?: number; subAssets: string[] }

export interface SystemParams {
  sludgeTriggerCm: number;
  residualSludgeTargetCm: number;
  swivelTargetCm: number | null;
  pgfRefillLevelCm: number | null;
  filterPressureDiffLimitKgCm2: number;
  desludgingIntervalMonths: number | null;
  geofenceEnabled: boolean;
  geofenceRadiusM: number;
}

export interface Registration {
  system: DemoSystem;
  path: "new" | "existing" | "commissioned";
  source: string;
  location: { lat: number; lng: number } | null;
  certificate: string | null;
  serviceProvider: string;
  train: TrainItem[];
  params: SystemParams;
  /** "<label>:<taskCode>" switched off at onboarding. */
  tasksOff: string[];
  placards: Placard[];
  /** Placard labels the supervisor has fixed and scanned at the walk-through, with the baseline photo. */
  bound: Record<string, { at: string; photo: string }>;
}

const KEY = "dewats.demo.registrations";
const regs: Record<string, Registration> = load();

function load(): Record<string, Registration> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Registration>; } catch { return {}; }
}
function persist() { localStorage.setItem(KEY, JSON.stringify(regs)); }

function apply(r: Registration) {
  const i = SYSTEMS.findIndex((s) => s.id === r.system.id);
  if (i >= 0) SYSTEMS[i] = r.system; else SYSTEMS.push(r.system);
  TRAINS[r.system.id] = r.train.map((m): DemoModule => ({ label: m.label, code: m.code, nextDue: null, lastReading: null }));
  for (let k = PLACARDS.length - 1; k >= 0; k--) if (PLACARDS[k]!.systemId === r.system.id) PLACARDS.splice(k, 1);
  PLACARDS.push(...r.placards);
}
Object.values(regs).forEach(apply);

export const registrationFor = (systemId: string): Registration | undefined => regs[systemId];

/** Next site code. Codes are never reused (backend: site_code_sequence). */
export function nextSiteCode(): string {
  const max = Math.max(0, ...SYSTEMS.map((s) => Number(s.siteCode.match(/(\d+)$/)?.[1] ?? 0)));
  return `KA-DEMO-${String(max + 1).padStart(4, "0")}`;
}

export const nextSystemId = () => `s${Math.max(0, ...SYSTEMS.map((s) => Number(s.id.slice(1)) || 0)) + 1}`;

/** Label modules inlet → outlet: ABR-1, ABR-2 … in the order they appear. */
export function labelTrain(items: Omit<TrainItem, "label">[]): TrainItem[] {
  const n: Record<string, number> = {};
  return items.map((m) => ({ ...m, label: `${m.code}-${(n[m.code] = (n[m.code] ?? 0) + 1)}` }));
}

let signKey: Promise<CryptoKey> | null = null;
function demoSigningKey() {
  signKey ??= import("./placard-demo-key.json").then(({ default: k }) =>
    crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(k.privateKey), (c) => c.charCodeAt(0)), { name: "Ed25519" }, false, ["sign"]));
  return signKey;
}

/** One signed placard per module plus SITE-1 for the gate (design doc "QR placards and presence"). */
async function makePlacards(system: DemoSystem, train: TrainItem[]): Promise<Placard[]> {
  const key = await demoSigningKey();
  const modules = [...train.map((m) => ({ label: m.label, code: m.code })), { label: "SITE-1", code: "SITE" }];
  return Promise.all(modules.map(async (m) => {
    const moduleInstanceId = crypto.randomUUID();
    return { systemId: system.id, siteCode: system.siteCode, label: m.label, code: m.code, moduleInstanceId, qr: await signQr(key, system.siteCode, moduleInstanceId) };
  }));
}

/** Save a registration. With `withPlacards` (CDD Admin) the placards are made; an engineer's draft has none. */
export async function saveRegistration(r: Omit<Registration, "placards" | "bound">, withPlacards: boolean): Promise<Registration> {
  const placards = withPlacards ? await makePlacards(r.system, r.train) : [];
  const full: Registration = { ...r, placards, bound: {} };
  regs[r.system.id] = full;
  apply(full);
  persist();
  return full;
}

export function bindPlacard(systemId: string, label: string, photo: string) {
  const r = regs[systemId]; if (!r) return;
  r.bound[label] = { at: new Date().toISOString(), photo };
  persist();
}

/** Walk-through done: the system starts monitoring. */
export function activate(systemId: string) {
  const r = regs[systemId]; if (!r) return;
  r.system = { ...r.system, status: "monitoring_active", lastSyncAt: new Date().toISOString() };
  apply(r);
  persist();
}

export const supportEnd = (months: number) => daysAhead(Math.round(months * 30.4));
