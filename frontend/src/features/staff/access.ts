import { grantFor, type Role } from "@dewats/contracts";
import type { IconName } from "../../ui";
import { TIER_FROM } from "../../demo/data";

/**
 * Each role's menu, derived from the design doc's permission table (contracts/permissions.ts),
 * so a role only sees screens for what it is allowed to do.
 */
export interface NavItem { to: string; icon: IconName; label: string }

export function navFor(role: Role): NavItem[] {
  const can = (c: Parameters<typeof grantFor>[0]) => grantFor(c, { role }) !== null;
  const items: NavItem[] = [{ to: "/dashboard", icon: "dashboard", label: "Dashboard" }];
  items.push({ to: "/systems", icon: "modules", label: "Systems" });
  if (can("system.register")) items.push({ to: "/onboarding", icon: "plus", label: role === "cdd_engineer" ? "Draft a system" : "Register system" });
  if (can("placards.print")) items.push({ to: "/placards", icon: "qr", label: "QR placards" });
  if (role in TIER_FROM) items.push({ to: "/escalations", icon: "alert", label: "Escalations" });
  if (can("tasks.review")) {
    items.push({ to: "/inbox", icon: "inbox", label: "Inbox" });
    items.push({ to: "/review", icon: "check", label: "Review" });
  }
  if (can("alerts.resolve_technical")) items.push({ to: "/alerts", icon: "bell", label: role === "cdd_engineer" ? "Technical alerts" : "Alerts" });
  if (role === "cdd_engineer") items.push({ to: "/maintenance", icon: "wrench", label: "Maintenance planning" });
  if (can("catalogue.edit")) items.push({ to: "/catalogue", icon: "book", label: role === "cdd_engineer" ? "Catalogue (propose)" : "Catalogue" });
  if (can("users.manage")) items.push({ to: "/users", icon: "users", label: "Users" });
  if (can("reports.upload")) items.push({ to: "/reports", icon: "file", label: "Lab reports" });
  if (can("overrides")) items.push({ to: "/overrides", icon: "shield", label: "Overrides" });
  if (can("audit.view")) items.push({ to: "/audit", icon: "list", label: role === "supervisor" ? "Audit (own systems)" : "Audit trail" });
  if (role === "cdd_admin") items.push({ to: "/export", icon: "file", label: "Data export" });
  if (can("settings.manage")) items.push({ to: "/settings", icon: "settings", label: "Settings" });
  items.push({ to: "/help/pictures", icon: "picture", label: "Reference pictures" });
  return items;
}
