import { useRef, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { CATALOGUE_TASKS, MODULE_LIST } from "../../catalogue/catalogue";
import { ModuleTaxonomy, TaskTable } from "../catalogue/components";
import { PortalLayout } from "./PortalLayout";

/** Public page for module types and the task catalogue, as two tabs (?tab=tasks opens the second). */

const TABS = [
  { id: "modules", label: `Module types (${MODULE_LIST.length})` },
  { id: "tasks", label: `Task catalogue (${CATALOGUE_TASKS.length})` },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function PublicCataloguePage() {
  const [params, setParams] = useSearchParams();
  const tab: TabId = params.get("tab") === "tasks" ? "tasks" : "modules";
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const choose = (id: TabId) => setParams(id === "modules" ? {} : { tab: id }, { replace: true });

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length]!.id;
    choose(next);
    refs.current[next]?.focus();
  };

  return (
    <PortalLayout>
      <main className="policy">
        <div className="portal__wrap">
          <nav className="policy__crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link> › Modules and tasks</nav>
          <h1 className="cat-page__title">Modules and tasks</h1>
          <p className="gov-section__intro">
            Every treatment system is an ordered chain of module types, from inlet to outlet. Each module type brings its own
            operation and maintenance tasks and reference pictures. The catalogue is maintained by the CDD Admin.
          </p>
          <div className="cat-tabs" role="tablist" aria-label="Modules and tasks" onKeyDown={onKey}>
            {TABS.map((t) => (
              <button key={t.id} ref={(el) => { refs.current[t.id] = el; }} type="button" role="tab" id={`tab-${t.id}`}
                aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => choose(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <section id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="cat-panel">
            {tab === "modules" ? (
              <>
                <p className="muted">Grouped by stage of treatment. Each module type's tasks are on the Task catalogue tab.</p>
                <ModuleTaxonomy />
              </>
            ) : (
              <>
                <p className="muted">What to do, how often, what is recorded as evidence and what raises the task early.</p>
                <TaskTable compact />
              </>
            )}
          </section>
        </div>
      </main>
    </PortalLayout>
  );
}
