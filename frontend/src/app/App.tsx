import type React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { SetPin, SignIn, Unlock } from "../features/auth/AuthScreens";
import { useSession } from "../features/auth/session";
import { HomePage } from "../features/home/HomePage";
import { TaskCataloguePage, TaskDetailPage } from "../features/catalogue/pages";
import { HelpPage, ModuleDetail, ModulesPage, PictureDetail, PicturesPage } from "../features/help/pages";
import { FlagPage, MePage, TodayPage } from "../features/operator/pages";
import { DashboardPage } from "../features/staff/dashboards";
import {
  AlertsPage, AuditPage, CataloguePage, EscalationsPage, InboxPage, MaintenancePage, OnboardingPage,
  ReportsPage, ReviewPage, SettingsPage, SystemDetailPage, SystemsPage, UsersPage,
} from "../features/staff/pages";
import { navFor } from "../features/staff/access";
import { OperatorLayout, StaffLayout } from "./layouts";

/** Pages every role can open (reference content works offline). */
const shared = (
  <>
    <Route path="/modules" element={<ModulesPage />} />
    <Route path="/modules/:code" element={<ModuleDetail />} />
    <Route path="/tasks" element={<TaskCataloguePage />} />
    <Route path="/tasks/:code" element={<TaskDetailPage />} />
    <Route path="/help" element={<HelpPage />} />
    <Route path="/help/pictures" element={<PicturesPage />} />
    <Route path="/help/pictures/:key" element={<PictureDetail />} />
  </>
);

const STAFF_PAGES: Record<string, React.ReactNode> = {
  "/systems": <SystemsPage />, "/onboarding": <OnboardingPage />, "/escalations": <EscalationsPage />,
  "/inbox": <InboxPage />, "/review": <ReviewPage />, "/alerts": <AlertsPage />, "/maintenance": <MaintenancePage />,
  "/catalogue": <CataloguePage />, "/users": <UsersPage />, "/reports": <ReportsPage />, "/audit": <AuditPage />,
  "/settings": <SettingsPage />,
};

export function App() {
  const { status, user } = useSession();
  // Signed out: public home page explaining the app, and sign-in.
  if (status === "signed_out") return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
  if (status === "needs_pin") return <SetPin />;
  if (status === "locked") return <Unlock />;

  const operator = user?.role === "operator";
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/about" element={<HomePage />} />
        {operator ? (
          <Route element={<OperatorLayout />}>
            <Route path="/today" element={<TodayPage />} />
            <Route path="/flag" element={<FlagPage />} />
            <Route path="/me" element={<MePage />} />
            {shared}
            <Route path="*" element={<Navigate to="/today" replace />} />
          </Route>
        ) : (
          <Route element={<StaffLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/systems/:id" element={<SystemDetailPage />} />
            {/* Only the screens in this role's menu are routed; anything else goes to the dashboard. */}
            {navFor(user!.role).filter((n) => n.to in STAFF_PAGES).map((n) => <Route key={n.to} path={n.to} element={STAFF_PAGES[n.to]} />)}
            {shared}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        )}
      </Routes>
    </BrowserRouter>
  );
}
