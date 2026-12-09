import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router";
import { Badge, Icon, type IconName } from "../ui";
import { useSession } from "../features/auth/session";
import { navFor } from "../features/staff/access";
import "./layouts.css";

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

function OfflineBadge() {
  const { t } = useTranslation();
  return useOnline() ? null : <Badge tone="warning"><Icon name="wifiOff" size={14} />{t("common.offline")}</Badge>;
}

/** Operator: one site, big targets, bottom tabs (design doc: Today, Modules, Task, Flag a problem, Me). */
export function OperatorLayout() {
  const { t } = useTranslation();
  const tabs: { to: string; icon: IconName; label: string }[] = [
    { to: "/today", icon: "today", label: t("nav.today") },
    { to: "/modules", icon: "modules", label: t("nav.modules") },
    { to: "/flag", icon: "flag", label: t("nav.flagShort") },
    { to: "/me", icon: "me", label: t("nav.me") },
  ];
  return (
    <div className="op">
      <header className="op__bar">
        <span className="op__brand">{t("app.name")}</span>
        <OfflineBadge />
      </header>
      <main className="op__main"><Outlet /></main>
      <nav className="op__tabs" aria-label="Main">
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} className={({ isActive }) => `op__tab${isActive ? " op__tab--active" : ""}`}>
            <Icon name={tab.icon} size={24} />
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/** Supervisor, CDD and officials: 256px sidebar (DESIGN.md "Navigation"). */
export function StaffLayout() {
  const { t } = useTranslation();
  const { user, signOut } = useSession();
  // Menu differs per role: built from the design doc's permission table.
  const items = [
    ...(user ? navFor(user.role) : []),
    { to: "/modules", icon: "book" as IconName, label: t("nav.modules") },
    { to: "/tasks", icon: "list" as IconName, label: "Task catalogue" },
    { to: "/help", icon: "help" as IconName, label: t("nav.help") },
    { to: "/about", icon: "book" as IconName, label: "About this app" },
  ];
  return (
    <div className="staff">
      <aside className="staff__side">
        <div className="staff__brand">
          <span className="staff__logo">{t("app.name")}</span>
          <span className="caption">{t("app.tagline")}</span>
        </div>
        <nav className="staff__nav" aria-label="Main">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === "/help"} className={({ isActive }) => `staff__item${isActive ? " staff__item--active" : ""}`}>
              <Icon name={i.icon} />
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="staff__user">
          <div className="small"><strong>{user?.name}</strong></div>
          <div className="caption">{user && t(`roles.${user.role}`)}</div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={signOut}><Icon name="logout" size={16} />{t("nav.signOut")}</button>
        </div>
      </aside>
      <main className="staff__main">
        <div className="staff__top"><OfflineBadge /></div>
        <Outlet />
      </main>
    </div>
  );
}
