import type { Role } from "./enums.js";

/**
 * Capability matrix from the design doc ("Permissions"). B1's access middleware enforces it;
 * the frontend reads it only to hide controls, never to grant access.
 *
 * "full"     – allowed
 * "draft"    – may create a draft that a CDD Admin completes (register system)
 * "propose"  – may propose; a CDD Admin approves (catalogue)
 * "own"      – limited to systems the user supervises
 */
export type Grant = "full" | "draft" | "propose" | "own";

export const CAPABILITIES = [
  "system.register",
  "system.params",
  "catalogue.edit",
  "users.manage",
  "handover.record",
  "placards.print",
  "tasks.perform",
  "system.walkthrough",
  "tasks.review",
  "alerts.resolve_technical",
  "overrides",
  "reports.upload",
  "audit.view",
  /** Global defaults, WhatsApp templates, languages: the Admin's own responsibility (not in the doc's matrix). */
  "settings.manage",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export const PERMISSIONS: Record<Capability, Partial<Record<Role, Grant>>> = {
  "system.register": { cdd_admin: "full", cdd_engineer: "draft" },
  "system.params": { cdd_admin: "full", cdd_engineer: "full" },
  "catalogue.edit": { cdd_admin: "full", cdd_engineer: "propose" },
  "users.manage": { cdd_admin: "full" },
  "handover.record": { cdd_admin: "full" },
  "placards.print": { cdd_admin: "full", cdd_engineer: "full", supervisor: "full" },
  "tasks.perform": { operator: "full" },
  "system.walkthrough": { cdd_admin: "full", cdd_engineer: "full", supervisor: "full" },
  "tasks.review": { supervisor: "full" },
  "alerts.resolve_technical": { cdd_engineer: "full", supervisor: "full" },
  overrides: { cdd_admin: "full", supervisor: "full", district_admin: "full", state_admin: "full" },
  "reports.upload": {
    cdd_admin: "full", cdd_engineer: "full", supervisor: "full", block_ulb: "full", district_admin: "full", state_admin: "full",
  },
  "audit.view": { cdd_admin: "full", cdd_engineer: "full", supervisor: "own", state_admin: "full" },
  "settings.manage": { cdd_admin: "full" },
};

/** Which systems each role can see. */
export type ViewScope = "all" | "assigned" | "supervised" | "jurisdiction";
export const VIEW_SCOPE: Record<Role, ViewScope> = {
  cdd_admin: "all",
  cdd_engineer: "all",
  operator: "assigned",
  supervisor: "supervised",
  block_ulb: "jurisdiction",
  district_admin: "jurisdiction",
  state_admin: "jurisdiction",
};

/**
 * After a system's CDD support period ends, CDD roles become view-only on it,
 * except these capabilities, which the CDD Admin keeps.
 */
export const CDD_ROLES: readonly Role[] = ["cdd_admin", "cdd_engineer"];
export const CDD_RETAINED_AFTER_SUPPORT: readonly Capability[] = ["users.manage", "handover.record", "settings.manage"];

/** Escalation ladder: the working day (0 = due date 18:00) on which each role joins. Additive. */
export const ESCALATION_TIER: Partial<Record<Role, number>> = {
  operator: 0,
  supervisor: 0,
  block_ulb: 2,
  district_admin: 2,
  state_admin: 3,
};

export interface AccessContext {
  role: Role;
  /** True when the system is past its CDD support period end date. */
  systemPastSupport?: boolean;
}

/** Pure check used by the API middleware (scope checks are done separately against assignments). */
export function grantFor(capability: Capability, ctx: AccessContext): Grant | null {
  const grant = PERMISSIONS[capability][ctx.role] ?? null;
  if (!grant) return null;
  if (ctx.systemPastSupport && CDD_ROLES.includes(ctx.role) && !CDD_RETAINED_AFTER_SUPPORT.includes(capability)) {
    return null;
  }
  return grant;
}
