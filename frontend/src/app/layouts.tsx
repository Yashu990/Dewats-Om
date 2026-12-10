import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation } from "react-router";
import { Badge, Icon, type IconName } from "../ui";
import { useSession } from "../features/auth/session";
import { navFor } from "../features/staff/access";
import { useOutbox } from "../offline/outbox";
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

/**
 * Operator's outbox: how much work is on the phone and not yet with the server.
 * If the phone refused to save, say so plainly: closing the app would lose that work.
 */
function SyncBadge() {
  const online = useOnline();
  const { pending, saveFailed } = useOutbox();
  if (saveFailed) return <Badge tone="error"><Icon name="alert" size={14} />Phone storage full: keep the app open until your work is sent</Badge>;
  if (!pending) return null;
  const what = pending === 1 ? "1 item" : `${pending} items`;
  return <Badge tone="warning"><Icon name="history" size={14} />{online ? `Sending ${what}…` : `${what} waiting to send`}</Badge>;
}

/** Pages that use the full width on a computer; task screens stay a narrow, phone-sized column. */
const OP_WIDE = ["/today", "/work"];

/**
 * Operator: one site, big targets. Phone: top bar and bottom tabs (design doc: Today, Modules, Task,
 * Flag a problem, Me). Computer (1024px and up): the same sidebar as staff, so Today and My work use the width.
 */
export function OperatorLayout() {
  const { t } = useTranslation();
  const { user, signOut } = useSession();
  const { pathname } = useLocation();
  const wide = OP_WIDE.includes(pathname);
  const tabs: { to: string; icon: IconName; label: string; long: string }[] = [
    { to: "/today", icon: "today", label: t("nav.today"), long: t("nav.today") },
    { to: "/work", icon: "history", label: t("nav.myWork"), long: t("nav.myWork") },
    { to: "/modules", icon: "modules", label: t("nav.modules"), long: t("nav.modules") },
    { to: "/flag", icon: "flag", label: t("nav.flagShort"), long: t("nav.flag") },
    { to: "/me", icon: "me", label: t("nav.me"), long: t("nav.me") },
  ];
  return (
    <div className="op">
      <aside className="staff__side op__side">
        <div className="staff__brand">
          <span className="staff__logo"><img src="/brand/dewats-om-logo.png" alt={t("app.name")} width={104} height={42} /></span>
          <span className="caption">{t("app.tagline")}</span>
        </div>
        <nav className="staff__nav" aria-label="Main">
          {tabs.map((tab) => (
            <NavLink key={tab.to} to={tab.to} className={({ isActive }) => `staff__item${isActive ? " staff__item--active" : ""}`}>
              <Icon name={tab.icon} />{tab.long}
            </NavLink>
          ))}
          <NavLink to="/help" className={({ isActive }) => `staff__item${isActive ? " staff__item--active" : ""}`}><Icon name="help" />{t("nav.help")}</NavLink>
        </nav>
        <div className="staff__user">
          <div className="small"><strong>{user?.name}</strong></div>
          <div className="caption">{user && t(`roles.${user.role}`)}</div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={signOut}><Icon name="logout" size={16} />{t("nav.signOut")}</button>
        </div>
      </aside>
      <header className="op__bar">
        <span className="op__brand"><img src="/brand/dewats-om-logo.png" alt={t("app.name")} width={84} height={34} /></span>
        <span className="op__badges" role="status"><OfflineBadge /><SyncBadge /></span>
      </header>
      <main className={`op__main${wide ? " op__main--wide" : ""}`}>
        <div className="op__offline" role="status"><OfflineBadge /><SyncBadge /></div>
        <Outlet />
      </main>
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
          <span className="staff__logo"><img src="/brand/dewats-om-logo.png" alt={t("app.name")} width={104} height={42} /></span>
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
