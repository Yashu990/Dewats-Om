import { useSyncExternalStore } from "react";
import type { Role } from "@dewats/contracts";
import { AUDIT, USERS } from "./data";

/**
 * Demo people register and audit log, kept in localStorage so the Admin's changes survive a reload and
 * reach the sign-in screen: Add user, Reset PIN (bumps pinVersion, so the person verifies by SMS code
 * and sets a new PIN) and Remove access (sign-in refused, any saved session ends).
 * With a real backend these are the users / auth routes and the audit_log table.
 */

export interface Person {
  id: string;
  name: string;
  /** E.164, e.g. +919000000003 */
  phone: string;
  role: Role;
  area: string;
  systems: string;
  whatsapp: boolean;
  active: boolean;
  /** A PIN set for a lower version no longer opens the app. */
  pinVersion: number;
  pinSet: boolean;
}

export interface AuditEntry { at: string; actor: string; action: string; entity: string; reason: string | null }

export const ROLE_LABEL: Record<Role, string> = {
  cdd_admin: "CDD Admin", cdd_engineer: "CDD Engineer", operator: "Operator", supervisor: "Supervisor",
  block_ulb: "Block / ULB official", district_admin: "District administrator", state_admin: "State administrator",
};

const PEOPLE_KEY = "dewats.demo.people";
const AUDIT_KEY = "dewats.demo.audit";

export const e164 = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `+91${d}` : `+${d}`;
};
export const showPhone = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");

const SEED: Person[] = USERS.map((u, n) => ({
  id: `u${n + 1}`, name: u.name, phone: e164(u.phone), role: u.role, area: u.area, systems: u.systems,
  whatsapp: u.whatsapp, active: u.active, pinVersion: 1, pinSet: u.pinSet,
}));

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}

let people: Person[] = read(PEOPLE_KEY, SEED);
let audit: AuditEntry[] = read<AuditEntry[]>(AUDIT_KEY, []);
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

function setPeople(next: Person[]) { people = next; localStorage.setItem(PEOPLE_KEY, JSON.stringify(next)); emit(); }

/** Every Admin action is written here (immutable in the real system). */
export function addAudit(e: Omit<AuditEntry, "at">) {
  audit = [{ ...e, at: new Date().toISOString() }, ...audit];
  localStorage.setItem(AUDIT_KEY, JSON.stringify(audit));
  emit();
}

export const usePeople = () => useSyncExternalStore(subscribe, () => people);
/** Live entries first, then the seeded history. */
export const useAudit = (): AuditEntry[] => {
  const live = useSyncExternalStore(subscribe, () => audit);
  return [...live, ...AUDIT];
};

export const personByPhone = (phone: string) => people.find((p) => p.phone === phone);

export class PeopleError extends Error {}

export function addPerson(p: Omit<Person, "id" | "active" | "pinVersion" | "pinSet">, actor: string): Person {
  const phone = e164(p.phone);
  if (!/^\+91[6-9]\d{9}$/.test(phone)) throw new PeopleError("Enter a 10-digit Indian mobile number.");
  if (people.some((x) => x.phone === phone)) throw new PeopleError("Someone with this phone number is already registered.");
  const person: Person = { ...p, phone, id: `u${Date.now()}`, active: true, pinVersion: 1, pinSet: false };
  setPeople([...people, person]);
  addAudit({ actor, action: "Added user", entity: `${person.name} · ${ROLE_LABEL[person.role]} · ${showPhone(phone)}`, reason: person.whatsapp ? "WhatsApp consent recorded" : "No WhatsApp consent: in-app only" });
  return person;
}

export function resetPin(id: string, actor: string) {
  const p = people.find((x) => x.id === id);
  if (!p) return;
  setPeople(people.map((x) => (x.id === id ? { ...x, pinVersion: x.pinVersion + 1, pinSet: false } : x)));
  addAudit({ actor, action: "Reset PIN", entity: `${p.name} · ${showPhone(p.phone)}`, reason: "Verifies by SMS code and sets a new PIN" });
}

export function setAccess(id: string, active: boolean, actor: string, reason: string | null) {
  const p = people.find((x) => x.id === id);
  if (!p) return;
  setPeople(people.map((x) => (x.id === id ? { ...x, active } : x)));
  addAudit({ actor, action: active ? "Restored access" : "Removed access", entity: `${p.name} · ${showPhone(p.phone)}`, reason });
}

/** Called after the person sets a PIN, so the Admin sees "Set". */
export function markPinSet(phone: string) {
  if (people.some((x) => x.phone === phone && !x.pinSet)) setPeople(people.map((x) => (x.phone === phone ? { ...x, pinSet: true } : x)));
}
